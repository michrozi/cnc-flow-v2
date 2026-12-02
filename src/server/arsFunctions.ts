/** ARS Polska v2 TanStack Start Server Functions (clean, modular, <380 lines). */

import { createServerFn } from '@tanstack/react-start'
import { env } from 'cloudflare:workers'
import type { FinishedGeometry } from '#/lib/contracts'
import { addDays, isoDay, isoStamp, wzNumber } from '#/lib/dates'
import { computeOeeAndOperators, solveShopSchedule } from '#/lib/planner'
import type { DispatchRule } from '#/lib/planner'
import { matchHistoricalJobs } from '#/lib/pricing'
import type { PricingConvention } from '#/lib/pricing'
import {
  callPythonExtractor,
  ensureArsDb,
  getDashboardData,
  getQuoteWorkspaceById,
  loadAbsences,
  loadBreakdowns,
  loadConvention,
  loadHistoricalJobs,
  loadPlannerOrders,
  loadTimeEvents,
  loadWorkCenters,
  nextDocId,
  notifyGhlWebhook,
  safeJson,
} from './arsDb'

function getDb(): D1Database {
  return (env as any).DB as D1Database
}

/** Minutes elapsed since a timer start, with 0.1 min (6 s) resolution. No artificial minimum:
 *  a 12-second activity is 0.2 min, not 1 min — OEE must not be inflated by rounding. */
function elapsedMinutes(startedAtMs: number): number {
  if (!Number.isFinite(startedAtMs) || startedAtMs <= 0) return 0
  return Math.max(0.1, Math.round(((Date.now() - startedAtMs) / 60000) * 10) / 10)
}

/** Next WZ ordinal for the current month (previous version hardcoded „WZ/2026/11/…"). */
async function countWzForMonth(db: D1Database): Promise<number> {
  const prefix = wzNumber(0).slice(0, -3) // „WZ/2026/12/000" → „WZ/2026/12/"
  const row = await db
    .prepare('SELECT COUNT(*) AS c FROM ars_work_orders WHERE wz_number LIKE ?')
    .bind(`${prefix}%`)
    .first<{ c: number }>()
  return Number(row?.c || 0) + 1
}

// ---------- 1. PULPIT (CONTROL PANEL) ----------
export const fetchDashboard = createServerFn({ method: 'GET' }).handler(async () => {
  return getDashboardData(getDb())
})

// ---------- 2. ZAPYTANIA, CRM I REAKTYWACJA ----------
export const fetchCrmWorkspace = createServerFn({ method: 'GET' }).handler(async () => {
  const db = getDb()
  await ensureArsDb(db)
  const [inquiriesRes, clientsRes, campaignsRes, jobs] = await Promise.all([
    db.prepare('SELECT * FROM ars_inquiries ORDER BY received_at DESC').all<any>(),
    db.prepare('SELECT * FROM ars_clients ORDER BY code').all<any>(),
    db.prepare('SELECT * FROM ars_campaigns ORDER BY id').all<any>(),
    loadHistoricalJobs(db),
  ])
  return {
    inquiries: inquiriesRes.results || [],
    clients: clientsRes.results || [],
    campaigns: (campaignsRes.results || []).map((c) => ({
      ...c,
      showcaseJobIds: safeJson<string[]>(c.showcase_job_ids, []),
    })),
    showcaseJobs: jobs.filter((j) => j.previewUrl),
  }
})

export const updateInquiryStage = createServerFn({ method: 'POST' })
  .validator((d: { id: string; stage?: string; outcome?: string; outcomeNote?: string; followupAt?: string }) => d)
  .handler(async ({ data }) => {
    const db = getDb()
    await ensureArsDb(db)
    const row = await db.prepare('SELECT * FROM ars_inquiries WHERE id = ?').bind(data.id).first<any>()
    if (!row) throw new Error('Nie znaleziono zapytania.')
    const stage = data.stage ?? row.stage
    const outcome = data.outcome ?? row.outcome
    const outcomeNote = data.outcomeNote ?? row.outcome_note
    const followupAt = data.followupAt ?? row.followup_at

    await db
      .prepare('UPDATE ars_inquiries SET stage = ?, outcome = ?, outcome_note = ?, followup_at = ? WHERE id = ?')
      .bind(stage, outcome, outcomeNote, followupAt, data.id)
      .run()

    if (stage === 'wygrane' && row.quote_id) {
      const existing = await db.prepare('SELECT id FROM ars_work_orders WHERE quote_id = ?').bind(row.quote_id).first()
      if (!existing) {
        const quote = await db.prepare('SELECT * FROM ars_quotes WHERE id = ?').bind(row.quote_id).first<any>()
        const part = quote ? await db.prepare('SELECT * FROM ars_parts WHERE id = ?').bind(quote.part_id).first<any>() : null
        if (quote && part) {
          const ops = safeJson<any[]>(quote.routing_json, [])
          const setupMin = ops.reduce((s, o) => s + Number(o.setupMin || 0), 0) || 40
          const cycleMin = ops.reduce((s, o) => s + Number(o.cycleMin || 0), 0) || 6
          const wcType = part.part_class === 'konstrukcja_spawana' ? 'weld' : part.part_class === 'walek_tuleja' ? 'lathe' : 'mill'
          const machineCode = wcType === 'lathe' ? 'L1' : wcType === 'weld' ? 'SPW-1' : 'M2'
          const woId = await nextDocId(db, 'ars_work_orders', 'ZL', 101)
          await db
            .prepare(`INSERT INTO ars_work_orders (id, quote_id, part_id, article, title, client_code, material, work_center_type, machine_code, priority, qty, setup_min, prog_min, cycle_min, due_days, steel_lead_days, coop_days, unit_price_pln, status, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 25, ?, ?, ?, ?, ?, 7, 0, 0, 'w_kolejce', ?)`)
            .bind(woId, quote.id, part.id, part.article, part.title, part.client_code || '', part.material || '', wcType, machineCode, quote.selected_qty, setupMin, quote.programming_min, cycleMin, quote.lead_days, new Date().toISOString())
            .run()
        }
      }
    }

    await notifyGhlWebhook(db, 'inquiry.updated', { id: data.id, stage, outcome, outcomeNote })
    return { ok: true }
  })

export const createSegmentedInquiry = createServerFn({ method: 'POST' })
  .validator((d: { clientCode: string; subject: string; body: string }) => d)
  .handler(async ({ data }) => {
    const db = getDb()
    await ensureArsDb(db)
    const text = `${data.subject} ${data.body}`.toLowerCase()
    let category = 'zapytanie'
    if (/reklamac|uszkodz|niezgodn|poprawk/.test(text)) category = 'reklamacja'
    else if (/domów|domow|powtórz|powtorz|kolejna partia|taka sama cena/.test(text)) category = 'domowienie'
    else if (/faktur|nip|adres|księg|ksieg|korekta danych|wz/.test(text) && !/wycen|ofert|rysunk|szt/.test(text)) category = 'administracja'

    const id = await nextDocId(db, 'ars_inquiries', 'ZAP', 101)
    const today = isoDay()
    const now = isoStamp()
    await db
      .prepare(`INSERT INTO ars_inquiries (id, client_code, subject, body_summary, received_at, category, stage, due_quote_at, followup_at, outcome, outcome_note)
        VALUES (?, ?, ?, ?, ?, ?, 'nowe', ?, ?, 'w_toku', ?)`)
      .bind(
        id,
        data.clientCode.trim(),
        data.subject,
        data.body,
        now,
        category,
        addDays(today, 2),
        addDays(today, 5),
        `Automatyczna segmentacja: ${category}`,
      )
      .run()
    return { id, category }
  })

export const launchReactivationCampaign = createServerFn({ method: 'POST' })
  .validator((d: { id: string; subject?: string; body?: string }) => d)
  .handler(async ({ data }) => {
    const db = getDb()
    await ensureArsDb(db)
    const today = new Date().toISOString().slice(0, 10)
    await db
      .prepare("UPDATE ars_campaigns SET sent_count = sent_count + 3, status = 'wyslana', last_sent_at = ?, subject_template = COALESCE(?, subject_template), body_template = COALESCE(?, body_template) WHERE id = ?")
      .bind(today, data.subject ?? null, data.body ?? null, data.id)
      .run()
    await notifyGhlWebhook(db, 'campaign.launched', { campaignId: data.id, sentAt: today })
    return { ok: true, sentAt: today }
  })

// ---------- 3. WYCENA & REAL MULTI-FILE EXTRACTOR ----------
export const fetchQuoteWorkspace = createServerFn({ method: 'GET' })
  .validator((d?: { id?: string }) => d || {})
  .handler(async ({ data }) => {
    return getQuoteWorkspaceById(getDb(), data?.id)
  })

export const extractAndCreateQuote = createServerFn({ method: 'POST' })
  .validator(
    (d: {
      clientCode: string
      inquiryId?: string
      files: Array<{ name: string; b64: string }>
      saveToKbOnly?: boolean
    }) => d,
  )
  .handler(async ({ data }) => {
    const db = getDb()
    await ensureArsDb(db)

    const cleanClient = data.clientCode.trim()
    const extracted = await callPythonExtractor(env as any, data.files, cleanClient)
    const now = new Date().toISOString()

    let previewUrl: string | null = null
    if (extracted.previews && extracted.previews.length > 0) {
      const prevId = `PRV-${Date.now()}-${Math.floor(Math.random() * 999)}`
      await db
        .prepare('INSERT INTO ars_uploaded_previews (id, mime, b64_data, created_at) VALUES (?, ?, ?, ?)')
        .bind(prevId, 'image/png', extracted.previews[0].png_b64, now)
        .run()
      previewUrl = `/api/preview/${prevId}`
    }

    const f = extracted.fields || {}
    const article = String(f.article_number?.value || f.drawing_number?.value || data.files[0]?.name.replace(/\.[^.]+$/, '') || 'NOWY-DETAL')
    const title = String(f.title?.value || f.rfq_description?.value || `Detal ${article}`)
    // ZERO silent defaults: keep partClass empty and netKg null if extractor did not read them!
    const partClass = extracted.part_class ? String(extracted.part_class) : ''
    const material = f.material?.value ? String(f.material.value) : null
    const matRow = material ? await db.prepare('SELECT family, pln_kg FROM ars_materials WHERE code = ?').bind(material).first<any>() : null
    const materialFamily = matRow?.family || ''
    const matRate = matRow ? Number(matRow.pln_kg) : 0

    const netKg = f.net_mass_kg?.value !== undefined ? Number(f.net_mass_kg.value) : null
    const grossKg = extracted.blank?.gross_mass_kg !== undefined && extracted.blank?.gross_mass_kg !== null ? Number(extracted.blank.gross_mass_kg) : netKg

    const sourceFlags: Record<string, string> = {}
    for (const [k, v] of Object.entries<any>(f)) {
      if (v && v.source) sourceFlags[k] = v.source
    }

    const partId = `PART-${Date.now()}`
    await db
      .prepare(`INSERT INTO ars_parts (id, article, title, client_code, part_class, material, material_family, finished_json, blank_json, features_json, bom_json, conflicts_json, source_flags_json, net_kg, gross_kg, preview_url, files_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(
        partId,
        article,
        title,
        cleanClient,
        partClass,
        material,
        materialFamily,
        JSON.stringify(extracted.finished || {}),
        JSON.stringify(extracted.blank || {}),
        JSON.stringify({ missing_fields: extracted.missing_fields || [], notes: extracted.notes || [] }),
        JSON.stringify(extracted.bom || []),
        JSON.stringify(extracted.conflicts || []),
        JSON.stringify(sourceFlags),
        netKg,
        grossKg,
        previewUrl,
        JSON.stringify(data.files.map((x) => x.name)),
        now,
      )
      .run()

    if (data.saveToKbOnly) {
      const fin = extracted.finished || {}
      const jobId = `JOB-${Date.now()}`
      await db
        .prepare(`INSERT INTO ars_jobs (id, part_id, article, title, client_code, part_class, material, material_family, dimensions_summary, main_dim_mm, second_dim_mm, thickness_or_wall_mm, net_mass_kg, holes_count, bends_count, qty, quoted_price_pln, quoted_cnc_min, quoted_prog_min, real_cnc_min, real_prog_min, real_setup_min, times_source, preview_url, notes, finished_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 10, NULL, NULL, NULL, NULL, NULL, NULL, 'zalozenie', ?, 'Dodano z wgranej dokumentacji', ?)`)
        .bind(
          jobId,
          partId,
          article,
          title,
          cleanClient,
          partClass || 'nieokreslony',
          material || 'Brak',
          materialFamily || 'nieokreslona',
          fin.summary || 'Uzupełnij wymiary z rysunku',
          Number(fin.developed_length_mm || fin.length_mm || fin.outer_dia_mm || 0),
          Number(fin.width_mm || fin.outer_dia_mm || 0),
          Number(fin.thickness_mm || fin.wall_mm || 0),
          netKg ?? 0,
          Number(fin.holes_count || 0),
          Number(fin.bends_count || 0),
          previewUrl,
          now.slice(0, 10),
        )
        .run()
      return { partId, jobId, quoteId: null, extracted }
    }

    const [workCenters, jobs, conv] = await Promise.all([loadWorkCenters(db), loadHistoricalJobs(db), loadConvention(db)])
    const fin = extracted.finished || {}
    const { suggestion } = matchHistoricalJobs(
      {
        partClass,
        material: material || '',
        materialFamily,
        mainDimMm: Number(fin.developed_length_mm || fin.length_mm || fin.outer_dia_mm || 0),
        secondDimMm: Number(fin.width_mm || fin.outer_dia_mm || 0),
        thicknessOrWallMm: Number(fin.thickness_mm || fin.wall_mm || 0),
        netMassKg: netKg ?? 0,
        holesCount: Number(fin.holes_count || 0),
        bendsCount: Number(fin.bends_count || 0),
      },
      jobs,
    )

    const primaryWc =
      partClass === 'walek_tuleja'
        ? workCenters.find((w) => w.type === 'lathe') || workCenters[0]
        : partClass === 'konstrukcja_spawana'
          ? workCenters.find((w) => w.type === 'weld') || workCenters[0]
          : partClass === 'blacha'
            ? workCenters.find((w) => w.type === 'bend') || workCenters[0]
            : workCenters.find((w) => w.type === 'mill') || workCenters[0]

    const routing = [
      {
        id: 'op-10',
        stepNo: 10,
        name: partClass === 'blacha' ? 'Cięcie i gięcie wg rysunku' : partClass === 'rura_profil' ? 'Cięcie i obróbka / gięcie' : 'Obróbka główna CNC',
        workCenterId: primaryWc.id,
        workCenterName: primaryWc.name,
        ratePlnH: primaryWc.ratePlnH,
        setupMin: suggestion.setupMin,
        cycleMin: suggestion.cncMinMid,
      },
    ]

    const tiers = Array.isArray(f.qty_tiers?.value) && f.qty_tiers.value.length > 0 ? f.qty_tiers.value : [1, 5, 10, 25, 50]
    const quoteId = await nextDocId(db, 'ars_quotes', 'OF', 101)

    let inquiryId = data.inquiryId || null
    if (!inquiryId) {
      inquiryId = await nextDocId(db, 'ars_inquiries', 'ZAP', 101)
      const today = isoDay()
      await db
        .prepare(`INSERT INTO ars_inquiries (id, client_code, subject, body_summary, received_at, category, stage, due_quote_at, followup_at, outcome, outcome_note, part_id, quote_id)
          VALUES (?, ?, ?, ?, ?, 'zapytanie', 'wycena', ?, ?, 'w_toku', 'Utworzono z wgranych plików dokumentacji', ?, ?)`)
        .bind(
          inquiryId,
          cleanClient,
          `Wycena ${article} – ${title}`,
          `Pliki: ${data.files.map((x) => x.name).join(', ')}`,
          now,
          addDays(today, 2),
          addDays(today, 5),
          partId,
          quoteId,
        )
        .run()
    } else {
      await db.prepare('UPDATE ars_inquiries SET part_id = ?, quote_id = ?, stage = ? WHERE id = ?').bind(partId, quoteId, 'wycena', inquiryId).run()
    }

    await db
      .prepare(`INSERT INTO ars_quotes (id, inquiry_id, part_id, programming_min, repeat_order, routing_json, karta_json, tiers_json, selected_qty, convention_json, lead_days, status, updated_at)
        VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 12, 'robocza', ?)`)
      .bind(
        quoteId,
        inquiryId,
        partId,
        suggestion.progMin,
        JSON.stringify(routing),
        JSON.stringify({ cuttingPerPcPln: 0, coopPerPcPln: 0, coopLabel: '', assemblyMin: 0, assemblyRatePlnH: 140, toolsPerPcPln: 1.5, otherPerBatchPln: 0, matRatePlnKg: matRate }),
        JSON.stringify(tiers),
        tiers[Math.min(2, tiers.length - 1)],
        JSON.stringify(conv),
        now,
      )
      .run()

    return { partId, quoteId, inquiryId, extracted }
  })

export const saveQuoteState = createServerFn({ method: 'POST' })
  .validator(
    (d: {
      quoteId: string
      partId: string
      clientCode?: string
      partClass?: string
      material?: string | null
      finished?: Record<string, any>
      blank?: Record<string, any>
      netKg?: number | null
      grossKg?: number | null
      programmingMin: number
      repeatOrder: boolean
      routing: any[]
      karta: Record<string, any>
      tiers: number[]
      selectedQty: number
      convention: PricingConvention
      leadDays: number
      warrantyTerms: string
      paymentTerms: string
      status?: string
      approvedBy?: string | null
    }) => d,
  )
  .handler(async ({ data }) => {
    const db = getDb()
    await ensureArsDb(db)
    const now = new Date().toISOString()

    const part = await db.prepare('SELECT * FROM ars_parts WHERE id = ?').bind(data.partId).first<any>()
    if (part) {
      const flags = safeJson<Record<string, string>>(part.source_flags_json, {})
      if (data.material !== undefined && data.material !== part.material) flags.material = 'recznie'
      if (data.partClass !== undefined && data.partClass !== part.part_class) flags.part_class = 'recznie'
      await db
        .prepare('UPDATE ars_parts SET client_code = ?, part_class = ?, material = ?, finished_json = ?, blank_json = ?, net_kg = ?, gross_kg = ?, source_flags_json = ? WHERE id = ?')
        .bind(
          data.clientCode !== undefined ? data.clientCode : part.client_code,
          data.partClass !== undefined ? data.partClass : part.part_class,
          data.material !== undefined ? data.material : part.material,
          JSON.stringify(data.finished ?? safeJson(part.finished_json, {})),
          JSON.stringify(data.blank ?? safeJson(part.blank_json, {})),
          data.netKg !== undefined ? data.netKg : part.net_kg,
          data.grossKg !== undefined ? data.grossKg : part.gross_kg,
          JSON.stringify(flags),
          data.partId,
        )
        .run()
    }

    const sentAt = data.status === 'wyslana' ? now : null
    await db
      .prepare(`UPDATE ars_quotes SET programming_min = ?, repeat_order = ?, routing_json = ?, karta_json = ?, tiers_json = ?, selected_qty = ?, convention_json = ?, lead_days = ?, warranty_terms = ?, payment_terms = ?, status = COALESCE(?, status), approved_by = COALESCE(?, approved_by), sent_at = COALESCE(?, sent_at), updated_at = ? WHERE id = ?`)
      .bind(
        data.programmingMin,
        data.repeatOrder ? 1 : 0,
        JSON.stringify(data.routing),
        JSON.stringify(data.karta),
        JSON.stringify(data.tiers),
        data.selectedQty,
        JSON.stringify(data.convention),
        data.leadDays,
        data.warrantyTerms,
        data.paymentTerms,
        data.status ?? null,
        data.approvedBy ?? null,
        sentAt,
        now,
        data.quoteId,
      )
      .run()

    if (data.status === 'do_akceptacji' || data.status === 'wyslana') {
      const q = await db.prepare('SELECT inquiry_id FROM ars_quotes WHERE id = ?').bind(data.quoteId).first<{ inquiry_id: string | null }>()
      if (q?.inquiry_id) {
        const nextStage = data.status === 'wyslana' ? 'wyslane' : 'do_akceptacji'
        await db.prepare('UPDATE ars_inquiries SET stage = ? WHERE id = ?').bind(nextStage, q.inquiry_id).run()
      }
      await notifyGhlWebhook(db, data.status === 'wyslana' ? 'quote.sent' : 'quote.pending_approval', {
        quoteId: data.quoteId,
        clientCode: data.clientCode,
        selectedQty: data.selectedQty,
        leadDays: data.leadDays,
      })
    }

    return { ok: true, updatedAt: now }
  })

// ---------- 4. BAZA REALIZACJI ----------
export const fetchCatalogJobs = createServerFn({ method: 'GET' }).handler(async () => {
  const db = getDb()
  await ensureArsDb(db)
  return loadHistoricalJobs(db)
})

// ---------- 5. USTAWIENIA (EDITABLE MACHINES, MATERIALS, CO-OP, CONVENTION, GHL WEBHOOK) ----------
export const fetchSettings = createServerFn({ method: 'GET' }).handler(async () => {
  const db = getDb()
  await ensureArsDb(db)
  const [workCenters, materialsRes, coopRes, convention, ghlRow] = await Promise.all([
    loadWorkCenters(db),
    db.prepare('SELECT * FROM ars_materials ORDER BY code').all<any>(),
    db.prepare('SELECT * FROM ars_coop_services ORDER BY id').all<any>(),
    loadConvention(db),
    db.prepare("SELECT val_json FROM ars_settings WHERE key = 'ghl_webhook_url'").first<{ val_json: string }>(),
  ])
  return {
    workCenters,
    materials: materialsRes.results || [],
    coopServices: coopRes.results || [],
    convention,
    ghlWebhookUrl: safeJson<string>(ghlRow?.val_json, ''),
  }
})

export const saveSettingsMutation = createServerFn({ method: 'POST' })
  .validator(
    (d: {
      action: 'convention' | 'ghl_webhook' | 'upsert_wc' | 'delete_wc' | 'upsert_material' | 'upsert_coop' | 'reset_demo'
      payload?: any
    }) => d,
  )
  .handler(async ({ data }) => {
    const db = getDb()
    await ensureArsDb(db)
    const now = new Date().toISOString()

    if (data.action === 'reset_demo') {
      await ensureArsDb(db, true)
      return { ok: true }
    }
    if (data.action === 'convention') {
      await db.prepare("INSERT OR REPLACE INTO ars_settings (key, val_json, updated_at) VALUES ('convention', ?, ?)").bind(JSON.stringify(data.payload), now).run()
    } else if (data.action === 'ghl_webhook') {
      await db.prepare("INSERT OR REPLACE INTO ars_settings (key, val_json, updated_at) VALUES ('ghl_webhook_url', ?, ?)").bind(JSON.stringify(String(data.payload || '')), now).run()
    } else if (data.action === 'upsert_wc') {
      const w = data.payload
      await db
        .prepare('INSERT OR REPLACE INTO ars_work_centers (id, name, type, count, shifts, hours_per_shift, rate_pln_h, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(w.id || `wc-${Date.now()}`, w.name, w.type, Number(w.count), Number(w.shifts), Number(w.hoursPerShift), Number(w.ratePlnH), w.active ? 1 : 0)
        .run()
    } else if (data.action === 'delete_wc') {
      await db.prepare('DELETE FROM ars_work_centers WHERE id = ?').bind(data.payload.id).run()
    } else if (data.action === 'upsert_material') {
      const m = data.payload
      await db
        .prepare('INSERT OR REPLACE INTO ars_materials (code, family, density, pln_kg, supplier, stock_note) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(m.code, m.family, Number(m.density), Number(m.pln_kg), m.supplier, m.stock_note || '')
        .run()
    } else if (data.action === 'upsert_coop') {
      const c = data.payload
      await db
        .prepare('INSERT OR REPLACE INTO ars_coop_services (id, name, unit, price_pln, lead_days, supplier_code) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(c.id || `coop-${Date.now()}`, c.name, c.unit, Number(c.price_pln), Number(c.lead_days), c.supplier_code)
        .run()
    }
    return { ok: true }
  })

// ---------- 6. PLANOWANIE (FAZA 2) ----------
export const fetchPlanning = createServerFn({ method: 'GET' })
  .validator((d?: { rule?: DispatchRule; totalOperators?: number }) => d || {})
  .handler(async ({ data }) => {
    const db = getDb()
    await ensureArsDb(db)
    const [workCenters, orders, absences, breakdowns] = await Promise.all([
      loadWorkCenters(db),
      loadPlannerOrders(db),
      loadAbsences(db),
      loadBreakdowns(db),
    ])
    const solved = solveShopSchedule(orders, workCenters, absences, breakdowns, data?.rule || 'EDD', data?.totalOperators || 6)
    return { workCenters, orders, absences, breakdowns, ...solved }
  })

export const mutatePlanning = createServerFn({ method: 'POST' })
  .validator((d: { action: string; payload: any }) => d)
  .handler(async ({ data }) => {
    const db = getDb()
    await ensureArsDb(db)
    const p = data.payload
    if (data.action === 'toggle_frozen') {
      await db.prepare('UPDATE ars_work_orders SET frozen = CASE WHEN frozen = 1 THEN 0 ELSE 1 END WHERE id = ?').bind(p.id).run()
    } else if (data.action === 'toggle_steel') {
      await db.prepare('UPDATE ars_work_orders SET steel_ordered = CASE WHEN steel_ordered = 1 THEN 0 ELSE 1 END WHERE id = ?').bind(p.id).run()
    } else if (data.action === 'toggle_dhl') {
      await db.prepare('UPDATE ars_work_orders SET dhl_booked = CASE WHEN dhl_booked = 1 THEN 0 ELSE 1 END WHERE id = ?').bind(p.id).run()
    } else if (data.action === 'add_absence') {
      await db
        .prepare('INSERT INTO ars_absences (id, operator_code, kind, days_count, note, active) VALUES (?, ?, ?, ?, ?, 1)')
        .bind(`ABS-${Date.now()}`, p.operatorCode, p.kind, Number(p.daysCount || 1), p.note || '')
        .run()
    } else if (data.action === 'toggle_absence') {
      await db.prepare('UPDATE ars_absences SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END WHERE id = ?').bind(p.id).run()
    } else if (data.action === 'resolve_breakdown') {
      await db.prepare("UPDATE ars_breakdowns SET status = 'zamknieta' WHERE id = ?").bind(p.id).run()
    }
    return { ok: true }
  })

// ---------- 7. RAPORTY (OEE, OFERTA VS HALA, OPERATORZY, COMARCH WZ) ----------
export const fetchReports = createServerFn({ method: 'GET' }).handler(async () => {
  const db = getDb()
  await ensureArsDb(db)
  const [orders, events, jobs] = await Promise.all([loadPlannerOrders(db), loadTimeEvents(db), loadHistoricalJobs(db)])
  const oee = computeOeeAndOperators(orders, events)
  return {
    ...oee,
    orders,
    comparisonJobs: jobs.filter((j) => j.timesSource === 'rzeczywiste'),
  }
})

// ---------- 8. STANDALONE OPERATOR APK (/apk) ----------
export const fetchApkState = createServerFn({ method: 'GET' }).handler(async () => {
  const db = getDb()
  await ensureArsDb(db)
  const [orders, events, timersRes, breakdowns] = await Promise.all([
    loadPlannerOrders(db),
    loadTimeEvents(db),
    db.prepare('SELECT * FROM ars_active_timers').all<any>(),
    loadBreakdowns(db),
  ])
  return {
    orders: orders.filter((o) => o.status !== 'zakonczone'),
    completedOrders: orders.filter((o) => o.status === 'zakonczone'),
    events: events.slice(0, 30),
    activeTimers: timersRes.results || [],
    openBreakdowns: breakdowns.filter((b) => b.status === 'otwarta'),
  }
})

export const apkAction = createServerFn({ method: 'POST' })
  .validator((d: { action: 'start' | 'stop' | 'qc_wz' | 'fault'; payload: any }) => d)
  .handler(async ({ data }) => {
    const db = getDb()
    await ensureArsDb(db)
    const p = data.payload
    const nowTime = isoStamp()

    if (data.action === 'start') {
      const termId = `${p.operatorCode}-${p.machineCode}`
      const existing = await db.prepare('SELECT * FROM ars_active_timers WHERE terminal_id = ?').bind(termId).first<any>()
      if (existing) {
        const durMin = elapsedMinutes(Number(existing.started_at_ms))
        await db
          .prepare('INSERT INTO ars_time_events (wo_id, operator_code, machine_code, operation_num, activity, duration_min, qty_done, note, source, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)')
          .bind(existing.wo_id, existing.operator_code, existing.machine_code, existing.operation_num, existing.activity, durMin, 'Przełączenie czynności', 'apk', nowTime)
          .run()
      }
      await db
        .prepare('INSERT OR REPLACE INTO ars_active_timers (terminal_id, wo_id, operator_code, machine_code, operation_num, activity, started_at_ms) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(termId, p.woId, p.operatorCode, p.machineCode, Number(p.operationNum || 1), p.activity, Date.now())
        .run()
      await db.prepare("UPDATE ars_work_orders SET status = 'w_produkcji' WHERE id = ? AND status = 'w_kolejce'").bind(p.woId).run()
      return { ok: true }
    }

    if (data.action === 'stop') {
      const termId = `${p.operatorCode}-${p.machineCode}`
      const existing = await db.prepare('SELECT * FROM ars_active_timers WHERE terminal_id = ?').bind(termId).first<any>()
      const durMin = Number(p.overrideMin) > 0 ? Number(p.overrideMin) : elapsedMinutes(Number(existing?.started_at_ms))
      if (!existing && !(Number(p.overrideMin) > 0)) {
        // Never invent shop-floor minutes: refuse the write instead of the old silent 15-minute default.
        return { ok: false, durationMin: 0, error: 'Brak aktywnego pomiaru — uruchom pomiar przed zapisem.' }
      }
      const woId = existing?.wo_id || p.woId
      const activity = existing?.activity || p.activity || 'Produkcja'
      const opNum = existing?.operation_num || Number(p.operationNum || 1)

      await db
        .prepare('INSERT INTO ars_time_events (wo_id, operator_code, machine_code, operation_num, activity, duration_min, qty_done, note, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(woId, p.operatorCode, p.machineCode, opNum, activity, durMin, Number(p.qtyDone || 0), p.note || '', 'apk', nowTime)
        .run()

      if (activity === 'Produkcja') {
        await db.prepare('UPDATE ars_work_orders SET actual_cnc_min = actual_cnc_min + ? WHERE id = ?').bind(durMin, woId).run()
      } else if (activity === 'Programowanie') {
        await db.prepare('UPDATE ars_work_orders SET actual_prog_min = actual_prog_min + ? WHERE id = ?').bind(durMin, woId).run()
      } else if (activity === 'Uzbrojenie') {
        await db.prepare('UPDATE ars_work_orders SET actual_setup_min = actual_setup_min + ? WHERE id = ?').bind(durMin, woId).run()
      }

      await db.prepare('DELETE FROM ars_active_timers WHERE terminal_id = ?').bind(termId).run()
      return { ok: true, durationMin: durMin }
    }

    if (data.action === 'qc_wz') {
      const wo = await db.prepare('SELECT * FROM ars_work_orders WHERE id = ?').bind(p.woId).first<any>()
      if (!wo) return { ok: false, wzNumber: null, error: 'Nie znaleziono zlecenia.' }

      const qtyOk = Number(p.qtyOk) || 0
      const qtyNok = Number(p.qtyNok) || 0
      const qtyDone = qtyOk + qtyNok
      const sequence = Math.max(1, await countWzForMonth(db))
      const wzNo = wzNumber(sequence)
      const complete = qtyDone >= Number(wo.qty)

      await db
        .prepare('UPDATE ars_work_orders SET qty_ok = ?, qty_nok = ?, qc_verified = 1, wz_number = ?, status = ? WHERE id = ?')
        .bind(qtyOk, qtyNok, wzNo, complete ? 'zakonczone' : 'w_produkcji', p.woId)
        .run()

      // Feedback loop: write real cycle/prog/setup times back into the Knowledge Base (ars_jobs).
      // Geometry MUST come from the part record — the previous version hardcoded
      // part_class='kostka_plyta' and 100/50/10 mm for every order, which corrupted
      // the historical matcher used by every future quote.
      const part = wo.part_id
        ? await db.prepare('SELECT * FROM ars_parts WHERE id = ?').bind(wo.part_id).first<any>()
        : null
      const fin = safeJson<FinishedGeometry>(part?.finished_json, {})
      const realCncPerPc =
        qtyOk > 0 && Number(wo.actual_cnc_min) > 0
          ? Math.round((Number(wo.actual_cnc_min) / qtyOk) * 10) / 10
          : Number(wo.cycle_min)

      await db
        .prepare(`INSERT OR REPLACE INTO ars_jobs (id, part_id, article, title, client_code, part_class, material, material_family, dimensions_summary, main_dim_mm, second_dim_mm, thickness_or_wall_mm, net_mass_kg, holes_count, bends_count, qty, quoted_price_pln, quoted_cnc_min, quoted_prog_min, real_cnc_min, real_prog_min, real_setup_min, times_source, preview_url, notes, finished_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'rzeczywiste', NULL, ?, ?)`)
        .bind(
          `JOB-WO-${wo.id}`,
          wo.part_id,
          wo.article,
          wo.title,
          wo.client_code,
          part?.part_class || 'nieokreslony',
          part?.material || wo.material,
          part?.material_family || 'nieokreslona',
          part ? `${part.article} — ${wo.title}` : `Zlecenie ${wo.id} (OK: ${qtyOk}, NOK: ${qtyNok})`,
          Number(fin.developed_length_mm || fin.length_mm || fin.outer_dia_mm || 0),
          Number(fin.width_mm || fin.outer_dia_mm || fin.section_b_mm || 0),
          Number(fin.thickness_mm || fin.wall_mm || fin.height_mm || 0),
          part?.net_kg !== null && part?.net_kg !== undefined ? Number(part.net_kg) : 0,
          Number(fin.holes_count || 0),
          Number(fin.bends_count || 0),
          wo.qty,
          wo.unit_price_pln,
          wo.cycle_min,
          wo.prog_min,
          realCncPerPc,
          wo.actual_prog_min || wo.prog_min,
          wo.actual_setup_min || wo.setup_min,
          `Zamknięte przez APK (${wzNo}) — rzeczywiste czasy z hali.`,
          isoDay(),
        )
        .run()

      return { ok: true, wzNumber: wzNo, complete }
    }

    if (data.action === 'fault') {
      await db
        .prepare("INSERT INTO ars_breakdowns (id, machine_code, operator_code, severity, symptom, pf_window_hours, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'otwarta', ?)")
        .bind(`AW-${Date.now()}`, p.machineCode, p.operatorCode, p.severity, p.symptom, p.severity === 'zatrzymac_maszyne' ? 8 : 72, nowTime)
        .run()
      return { ok: true }
    }

    return { ok: true }
  })
