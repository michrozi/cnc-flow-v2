/** ARS Polska v2 D1 Database Layer, Extractor Bridge (Cloudflare Container / local Python daemon),
 *  and Comarch ERP WZ XML/CSV Builder. */

import type {
  BlankSpec,
  BomLine,
  ClientOption,
  ConflictEntry,
  CoopServiceOption,
  FinishedGeometry,
  InquiryPayload,
  KartaValues,
  MaterialOption,
  PartFeatures,
  QuoteOption,
  SourceFlags,
} from '#/lib/contracts'
import { isoDay, isDue } from '#/lib/dates'
import { computeOeeAndOperators, solveShopSchedule } from '#/lib/planner'
import type { AbsenceRecord, BreakdownRecord, PlannerOrder, TimeEventRecord } from '#/lib/planner'
import { matchHistoricalJobs } from '#/lib/pricing'
import type { HistoricalJobRecord, PricingConvention, RoutingOp, WorkCenter } from '#/lib/pricing'
import {
  DEFAULT_CLIENTS,
  DEFAULT_CONVENTION,
  DEFAULT_COOP_SERVICES,
  DEFAULT_MATERIALS,
  DEFAULT_WORK_CENTERS,
  SEED_ABSENCES,
  SEED_BREAKDOWNS,
  SEED_CAMPAIGNS,
  SEED_INQUIRIES,
  SEED_JOBS,
  SEED_PARTS,
  SEED_QUOTES,
  SEED_TIME_EVENTS,
  SEED_WORK_ORDERS,
} from './seedData'

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS ars_settings (key TEXT PRIMARY KEY, val_json TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ars_work_centers (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, shifts INTEGER NOT NULL DEFAULT 2, hours_per_shift REAL NOT NULL DEFAULT 7.5, rate_pln_h REAL NOT NULL DEFAULT 220, active INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS ars_materials (code TEXT PRIMARY KEY, family TEXT NOT NULL, density REAL NOT NULL, pln_kg REAL NOT NULL, supplier TEXT NOT NULL, stock_note TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS ars_coop_services (id TEXT PRIMARY KEY, name TEXT NOT NULL, unit TEXT NOT NULL, price_pln REAL NOT NULL, lead_days INTEGER NOT NULL DEFAULT 5, supplier_code TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ars_clients (code TEXT PRIMARY KEY, segment TEXT NOT NULL, dhl_default INTEGER NOT NULL DEFAULT 1, payment_terms TEXT NOT NULL DEFAULT '30 dni', last_order_at TEXT, reactivation_status TEXT NOT NULL DEFAULT 'aktywny', notes TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS ars_inquiries (id TEXT PRIMARY KEY, client_code TEXT NOT NULL, subject TEXT NOT NULL, body_summary TEXT NOT NULL DEFAULT '', received_at TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'zapytanie', stage TEXT NOT NULL DEFAULT 'nowe', due_quote_at TEXT, followup_at TEXT, outcome TEXT NOT NULL DEFAULT 'w_toku', outcome_note TEXT NOT NULL DEFAULT '', part_id TEXT, quote_id TEXT, ghl_opportunity_id TEXT)`,
  `CREATE TABLE IF NOT EXISTS ars_parts (id TEXT PRIMARY KEY, article TEXT NOT NULL, title TEXT NOT NULL, client_code TEXT NOT NULL, part_class TEXT NOT NULL, material TEXT, material_family TEXT NOT NULL DEFAULT 'konstrukcyjna', finished_json TEXT NOT NULL, blank_json TEXT NOT NULL, features_json TEXT NOT NULL, bom_json TEXT NOT NULL DEFAULT '[]', conflicts_json TEXT NOT NULL DEFAULT '[]', source_flags_json TEXT NOT NULL DEFAULT '{}', net_kg REAL, gross_kg REAL, preview_url TEXT, files_json TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ars_quotes (id TEXT PRIMARY KEY, inquiry_id TEXT, part_id TEXT NOT NULL, programming_min REAL NOT NULL DEFAULT 45, repeat_order INTEGER NOT NULL DEFAULT 0, routing_json TEXT NOT NULL, karta_json TEXT NOT NULL, tiers_json TEXT NOT NULL, selected_qty INTEGER NOT NULL DEFAULT 10, convention_json TEXT NOT NULL, lead_days INTEGER NOT NULL DEFAULT 14, warranty_terms TEXT NOT NULL DEFAULT '12 mies. gwarancji jakości wykonania', payment_terms TEXT NOT NULL DEFAULT '30 dni', status TEXT NOT NULL DEFAULT 'robocza', approved_by TEXT, sent_at TEXT, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ars_jobs (id TEXT PRIMARY KEY, part_id TEXT, article TEXT NOT NULL, title TEXT NOT NULL, client_code TEXT NOT NULL, part_class TEXT NOT NULL, material TEXT NOT NULL, material_family TEXT NOT NULL, dimensions_summary TEXT NOT NULL, main_dim_mm REAL NOT NULL DEFAULT 100, second_dim_mm REAL NOT NULL DEFAULT 50, thickness_or_wall_mm REAL NOT NULL DEFAULT 5, net_mass_kg REAL NOT NULL DEFAULT 0.5, holes_count INTEGER NOT NULL DEFAULT 0, bends_count INTEGER NOT NULL DEFAULT 0, qty INTEGER NOT NULL DEFAULT 1, quoted_price_pln REAL, quoted_cnc_min REAL, quoted_prog_min REAL, real_cnc_min REAL, real_prog_min REAL, real_setup_min REAL, times_source TEXT NOT NULL DEFAULT 'zalozenie', preview_url TEXT, notes TEXT NOT NULL DEFAULT '', finished_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ars_campaigns (id TEXT PRIMARY KEY, name TEXT NOT NULL, target_segment TEXT NOT NULL, showcase_job_ids TEXT NOT NULL DEFAULT '[]', subject_template TEXT NOT NULL, body_template TEXT NOT NULL, sent_count INTEGER NOT NULL DEFAULT 0, reply_count INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'gotowa', last_sent_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS ars_work_orders (id TEXT PRIMARY KEY, quote_id TEXT, part_id TEXT, article TEXT NOT NULL, title TEXT NOT NULL, client_code TEXT NOT NULL, material TEXT NOT NULL, work_center_type TEXT NOT NULL, machine_code TEXT NOT NULL, priority INTEGER NOT NULL DEFAULT 50, qty INTEGER NOT NULL, qty_ok INTEGER NOT NULL DEFAULT 0, qty_nok INTEGER NOT NULL DEFAULT 0, setup_min REAL NOT NULL, prog_min REAL NOT NULL DEFAULT 45, cycle_min REAL NOT NULL, actual_cnc_min REAL NOT NULL DEFAULT 0, actual_prog_min REAL NOT NULL DEFAULT 0, actual_setup_min REAL NOT NULL DEFAULT 0, start_in_days INTEGER NOT NULL DEFAULT 2, due_days INTEGER NOT NULL DEFAULT 10, steel_lead_days INTEGER NOT NULL DEFAULT 7, coop_days INTEGER NOT NULL DEFAULT 0, frozen INTEGER NOT NULL DEFAULT 0, steel_ordered INTEGER NOT NULL DEFAULT 0, dhl_booked INTEGER NOT NULL DEFAULT 0, qc_verified INTEGER NOT NULL DEFAULT 0, wz_number TEXT, unit_price_pln REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'w_kolejce', created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ars_absences (id TEXT PRIMARY KEY, operator_code TEXT NOT NULL, kind TEXT NOT NULL, days_count INTEGER NOT NULL DEFAULT 1, note TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS ars_breakdowns (id TEXT PRIMARY KEY, machine_code TEXT NOT NULL, operator_code TEXT NOT NULL, severity TEXT NOT NULL DEFAULT 'moze_pracowac', symptom TEXT NOT NULL, pf_window_hours INTEGER NOT NULL DEFAULT 48, status TEXT NOT NULL DEFAULT 'otwarta', created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ars_time_events (id INTEGER PRIMARY KEY AUTOINCREMENT, wo_id TEXT NOT NULL, operator_code TEXT NOT NULL, machine_code TEXT NOT NULL, operation_num INTEGER NOT NULL DEFAULT 1, activity TEXT NOT NULL, duration_min REAL NOT NULL, qty_done INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT 'apk', created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ars_active_timers (terminal_id TEXT PRIMARY KEY, wo_id TEXT NOT NULL, operator_code TEXT NOT NULL, machine_code TEXT NOT NULL, operation_num INTEGER NOT NULL DEFAULT 1, activity TEXT NOT NULL, started_at_ms INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ars_uploaded_previews (id TEXT PRIMARY KEY, mime TEXT NOT NULL DEFAULT 'image/png', b64_data TEXT NOT NULL, created_at TEXT NOT NULL)`,
]

let dbInitialized = false

export async function ensureArsDb(db: D1Database, forceReseed = false) {
  if (!dbInitialized || forceReseed) {
    await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)))
    dbInitialized = true
  }

  const seeded = await db
    .prepare("SELECT val_json FROM ars_settings WHERE key = 'ars_v2_seeded'")
    .first<{ val_json: string }>()

  if (seeded && !forceReseed) return

  const now = new Date().toISOString()
  const stmts: D1PreparedStatement[] = [
    db.prepare('DELETE FROM ars_work_centers'),
    db.prepare('DELETE FROM ars_materials'),
    db.prepare('DELETE FROM ars_coop_services'),
    db.prepare('DELETE FROM ars_clients'),
    db.prepare('DELETE FROM ars_inquiries'),
    db.prepare('DELETE FROM ars_parts'),
    db.prepare('DELETE FROM ars_quotes'),
    db.prepare('DELETE FROM ars_jobs'),
    db.prepare('DELETE FROM ars_campaigns'),
    db.prepare('DELETE FROM ars_work_orders'),
    db.prepare('DELETE FROM ars_absences'),
    db.prepare('DELETE FROM ars_breakdowns'),
    db.prepare('DELETE FROM ars_time_events'),
    db.prepare('DELETE FROM ars_active_timers'),
    db.prepare("INSERT OR REPLACE INTO ars_settings (key, val_json, updated_at) VALUES ('ars_v2_seeded', '\"1\"', ?)").bind(now),
    db.prepare("INSERT OR REPLACE INTO ars_settings (key, val_json, updated_at) VALUES ('convention', ?, ?)").bind(JSON.stringify(DEFAULT_CONVENTION), now),
    db.prepare("INSERT OR REPLACE INTO ars_settings (key, val_json, updated_at) VALUES ('ghl_webhook_url', '\"\"', ?)").bind(now),
  ]

  for (const wc of DEFAULT_WORK_CENTERS) {
    stmts.push(
      db.prepare('INSERT INTO ars_work_centers (id, name, type, count, shifts, hours_per_shift, rate_pln_h, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(wc.id, wc.name, wc.type, wc.count, wc.shifts, wc.hoursPerShift, wc.ratePlnH, wc.active ? 1 : 0),
    )
  }
  for (const m of DEFAULT_MATERIALS) {
    stmts.push(
      db.prepare('INSERT INTO ars_materials (code, family, density, pln_kg, supplier, stock_note) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(m.code, m.family, m.density, m.pln_kg, m.supplier, m.stock_note),
    )
  }
  for (const cs of DEFAULT_COOP_SERVICES) {
    stmts.push(
      db.prepare('INSERT INTO ars_coop_services (id, name, unit, price_pln, lead_days, supplier_code) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(cs.id, cs.name, cs.unit, cs.price_pln, cs.lead_days, cs.supplier_code),
    )
  }
  for (const cl of DEFAULT_CLIENTS) {
    stmts.push(
      db.prepare('INSERT INTO ars_clients (code, segment, dhl_default, payment_terms, last_order_at, reactivation_status, notes) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(cl.code, cl.segment, cl.dhl_default, cl.payment_terms, cl.last_order_at, cl.reactivation_status, cl.notes),
    )
  }
  for (const p of SEED_PARTS) {
    stmts.push(
      db.prepare(`INSERT INTO ars_parts (id, article, title, client_code, part_class, material, material_family, finished_json, blank_json, features_json, bom_json, conflicts_json, source_flags_json, net_kg, gross_kg, preview_url, files_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(p.id, p.article, p.title, p.client_code, p.part_class, p.material, p.material_family, p.finished_json, p.blank_json, p.features_json, p.bom_json, p.conflicts_json, p.source_flags_json, p.net_kg, p.gross_kg, p.preview_url, p.files_json, p.created_at),
    )
  }
  for (const q of SEED_QUOTES) {
    stmts.push(
      db.prepare(`INSERT INTO ars_quotes (id, inquiry_id, part_id, programming_min, repeat_order, routing_json, karta_json, tiers_json, selected_qty, convention_json, lead_days, warranty_terms, payment_terms, status, approved_by, sent_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(q.id, q.inquiry_id, q.part_id, q.programming_min, q.repeat_order, q.routing_json, q.karta_json, q.tiers_json, q.selected_qty, q.convention_json, q.lead_days, q.warranty_terms, q.payment_terms, q.status, q.approved_by, q.sent_at, q.updated_at),
    )
  }
  for (const inq of SEED_INQUIRIES) {
    stmts.push(
      db.prepare(`INSERT INTO ars_inquiries (id, client_code, subject, body_summary, received_at, category, stage, due_quote_at, followup_at, outcome, outcome_note, part_id, quote_id, ghl_opportunity_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(inq.id, inq.client_code, inq.subject, inq.body_summary, inq.received_at, inq.category, inq.stage, inq.due_quote_at, inq.followup_at, inq.outcome, inq.outcome_note, inq.part_id, inq.quote_id, inq.ghl_opportunity_id),
    )
  }
  for (const j of SEED_JOBS) {
    stmts.push(
      db.prepare(`INSERT INTO ars_jobs (id, part_id, article, title, client_code, part_class, material, material_family, dimensions_summary, main_dim_mm, second_dim_mm, thickness_or_wall_mm, net_mass_kg, holes_count, bends_count, qty, quoted_price_pln, quoted_cnc_min, quoted_prog_min, real_cnc_min, real_prog_min, real_setup_min, times_source, preview_url, notes, finished_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(j.id, j.part_id, j.article, j.title, j.client_code, j.part_class, j.material, j.material_family, j.dimensions_summary, j.main_dim_mm, j.second_dim_mm, j.thickness_or_wall_mm, j.net_mass_kg, j.holes_count, j.bends_count, j.qty, j.quoted_price_pln, j.quoted_cnc_min, j.quoted_prog_min, j.real_cnc_min, j.real_prog_min, j.real_setup_min, j.times_source, j.preview_url, j.notes, j.finished_at),
    )
  }
  for (const c of SEED_CAMPAIGNS) {
    stmts.push(
      db.prepare(`INSERT INTO ars_campaigns (id, name, target_segment, showcase_job_ids, subject_template, body_template, sent_count, reply_count, status, last_sent_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(c.id, c.name, c.target_segment, c.showcase_job_ids, c.subject_template, c.body_template, c.sent_count, c.reply_count, c.status, c.last_sent_at),
    )
  }
  for (const wo of SEED_WORK_ORDERS) {
    stmts.push(
      db.prepare(`INSERT INTO ars_work_orders (id, quote_id, part_id, article, title, client_code, material, work_center_type, machine_code, priority, qty, qty_ok, qty_nok, setup_min, prog_min, cycle_min, actual_cnc_min, actual_prog_min, actual_setup_min, start_in_days, due_days, steel_lead_days, coop_days, frozen, steel_ordered, dhl_booked, qc_verified, wz_number, unit_price_pln, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(wo.id, wo.quote_id, wo.part_id, wo.article, wo.title, wo.client_code, wo.material, wo.work_center_type, wo.machine_code, wo.priority, wo.qty, wo.qty_ok, wo.qty_nok, wo.setup_min, wo.prog_min, wo.cycle_min, wo.actual_cnc_min, wo.actual_prog_min, wo.actual_setup_min, wo.start_in_days, wo.due_days, wo.steel_lead_days, wo.coop_days, wo.frozen, wo.steel_ordered, wo.dhl_booked, wo.qc_verified, wo.wz_number, wo.unit_price_pln, wo.status, wo.created_at),
    )
  }
  for (const a of SEED_ABSENCES) {
    stmts.push(
      db.prepare('INSERT INTO ars_absences (id, operator_code, kind, days_count, note, active) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(a.id, a.operator_code, a.kind, a.days_count, a.note, a.active),
    )
  }
  for (const b of SEED_BREAKDOWNS) {
    stmts.push(
      db.prepare('INSERT INTO ars_breakdowns (id, machine_code, operator_code, severity, symptom, pf_window_hours, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(b.id, b.machine_code, b.operator_code, b.severity, b.symptom, b.pf_window_hours, b.status, b.created_at),
    )
  }
  for (const ev of SEED_TIME_EVENTS) {
    stmts.push(
      db.prepare('INSERT INTO ars_time_events (wo_id, operator_code, machine_code, operation_num, activity, duration_min, qty_done, note, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(ev.wo_id, ev.operator_code, ev.machine_code, ev.operation_num, ev.activity, ev.duration_min, ev.qty_done, ev.note, ev.source, ev.created_at),
    )
  }

  await db.batch(stmts)
}

export async function loadWorkCenters(db: D1Database): Promise<WorkCenter[]> {
  const { results } = await db.prepare('SELECT * FROM ars_work_centers ORDER BY id').all<any>()
  return (results || []).map((r) => ({
    id: r.id,
    name: r.name,
    type: r.type,
    count: Number(r.count),
    shifts: Number(r.shifts),
    hoursPerShift: Number(r.hours_per_shift),
    ratePlnH: Number(r.rate_pln_h),
    active: Boolean(r.active),
  }))
}

export async function loadConvention(db: D1Database): Promise<PricingConvention> {
  const row = await db.prepare("SELECT val_json FROM ars_settings WHERE key = 'convention'").first<{ val_json: string }>()
  if (!row) return DEFAULT_CONVENTION
  try {
    return { ...DEFAULT_CONVENTION, ...JSON.parse(row.val_json) }
  } catch {
    return DEFAULT_CONVENTION
  }
}

export async function loadHistoricalJobs(db: D1Database): Promise<HistoricalJobRecord[]> {
  const { results } = await db.prepare('SELECT * FROM ars_jobs ORDER BY finished_at DESC, id').all<any>()
  return (results || []).map((r) => ({
    id: r.id,
    article: r.article,
    title: r.title,
    clientCode: r.client_code,
    partClass: r.part_class,
    material: r.material,
    materialFamily: r.material_family,
    dimensionsSummary: r.dimensions_summary,
    mainDimMm: Number(r.main_dim_mm),
    secondDimMm: Number(r.second_dim_mm),
    thicknessOrWallMm: Number(r.thickness_or_wall_mm),
    netMassKg: Number(r.net_mass_kg),
    holesCount: Number(r.holes_count),
    bendsCount: Number(r.bends_count),
    qty: Number(r.qty),
    quotedPricePln: r.quoted_price_pln !== null ? Number(r.quoted_price_pln) : null,
    quotedCncMin: r.quoted_cnc_min !== null ? Number(r.quoted_cnc_min) : null,
    quotedProgMin: r.quoted_prog_min !== null ? Number(r.quoted_prog_min) : null,
    realCncMin: r.real_cnc_min !== null ? Number(r.real_cnc_min) : null,
    realProgMin: r.real_prog_min !== null ? Number(r.real_prog_min) : null,
    realSetupMin: r.real_setup_min !== null ? Number(r.real_setup_min) : null,
    timesSource: r.times_source === 'rzeczywiste' ? 'rzeczywiste' : 'zalozenie',
    previewUrl: r.preview_url || null,
    notes: r.notes || '',
  }))
}

export async function loadPlannerOrders(db: D1Database): Promise<PlannerOrder[]> {
  const { results } = await db.prepare('SELECT * FROM ars_work_orders ORDER BY priority ASC, due_days ASC').all<any>()
  return (results || []).map((r) => ({
    id: r.id,
    article: r.article,
    title: r.title,
    clientCode: r.client_code,
    material: r.material,
    workCenterType: r.work_center_type,
    machineCode: r.machine_code,
    priority: Number(r.priority),
    qty: Number(r.qty),
    qtyOk: Number(r.qty_ok),
    qtyNok: Number(r.qty_nok),
    setupMin: Number(r.setup_min),
    progMin: Number(r.prog_min),
    cycleMin: Number(r.cycle_min),
    actualCncMin: Number(r.actual_cnc_min),
    actualProgMin: Number(r.actual_prog_min),
    actualSetupMin: Number(r.actual_setup_min),
    startInDays: Number(r.start_in_days),
    dueDays: Number(r.due_days),
    steelLeadDays: Number(r.steel_lead_days),
    coopDays: Number(r.coop_days),
    frozen: Boolean(r.frozen),
    steelOrdered: Boolean(r.steel_ordered),
    dhlBooked: Boolean(r.dhl_booked),
    qcVerified: Boolean(r.qc_verified),
    wzNumber: r.wz_number || null,
    unitPricePln: Number(r.unit_price_pln),
    status: r.status,
  }))
}

export async function loadAbsences(db: D1Database): Promise<AbsenceRecord[]> {
  const { results } = await db.prepare('SELECT * FROM ars_absences ORDER BY id').all<any>()
  return (results || []).map((r) => ({
    id: r.id,
    operatorCode: r.operator_code,
    kind: r.kind,
    daysCount: Number(r.days_count),
    note: r.note || '',
    active: Boolean(r.active),
  }))
}

export async function loadBreakdowns(db: D1Database): Promise<BreakdownRecord[]> {
  const { results } = await db.prepare('SELECT * FROM ars_breakdowns ORDER BY id DESC').all<any>()
  return (results || []).map((r) => ({
    id: r.id,
    machineCode: r.machine_code,
    operatorCode: r.operator_code,
    severity: r.severity === 'zatrzymac_maszyne' ? 'zatrzymac_maszyne' : 'moze_pracowac',
    symptom: r.symptom,
    pfWindowHours: Number(r.pf_window_hours),
    status: r.status === 'zamknieta' ? 'zamknieta' : 'otwarta',
    createdAt: r.created_at,
  }))
}

export async function loadTimeEvents(db: D1Database): Promise<TimeEventRecord[]> {
  const { results } = await db.prepare('SELECT * FROM ars_time_events ORDER BY id DESC LIMIT 120').all<any>()
  return (results || []).map((r) => ({
    id: Number(r.id),
    woId: r.wo_id,
    operatorCode: r.operator_code,
    machineCode: r.machine_code,
    operationNum: Number(r.operation_num),
    activity: r.activity,
    durationMin: Number(r.duration_min),
    qtyDone: Number(r.qty_done),
    note: r.note || '',
    source: r.source,
    createdAt: r.created_at,
  }))
}

export async function getQuoteWorkspaceById(db: D1Database, quoteOrPartId?: string) {
  await ensureArsDb(db)
  const quotes = (await db.prepare('SELECT * FROM ars_quotes ORDER BY updated_at DESC').all<any>()).results || []
  const requestedId = (quoteOrPartId || '').trim()
  // Never silently fall back to a *different* quote when an explicit id was requested —
  // that used to show OF-2026-001 for any unknown id.
  const matched = requestedId
    ? quotes.find((q) => q.id === requestedId || q.part_id === requestedId || q.inquiry_id === requestedId)
    : quotes[0]
  const selected = matched
  const notFound = Boolean(requestedId) && !matched

  const part = selected
    ? await db.prepare('SELECT * FROM ars_parts WHERE id = ?').bind(selected.part_id).first<any>()
    : null
  const inquiry = selected?.inquiry_id
    ? await db.prepare('SELECT * FROM ars_inquiries WHERE id = ?').bind(selected.inquiry_id).first<any>()
    : null

  const [workCenters, materialsRes, coopRes, clientsRes, jobs, orders, absences, breakdowns] = await Promise.all([
    loadWorkCenters(db),
    db.prepare('SELECT * FROM ars_materials ORDER BY code').all<any>(),
    db.prepare('SELECT * FROM ars_coop_services ORDER BY id').all<any>(),
    db.prepare('SELECT code, segment FROM ars_clients ORDER BY code').all<any>(),
    loadHistoricalJobs(db),
    loadPlannerOrders(db),
    loadAbsences(db),
    loadBreakdowns(db),
  ])

  const { rccpLeadDays, capacity } = solveShopSchedule(orders, workCenters, absences, breakdowns, 'EDD')

  let matchResult = { matches: [] as any[], suggestion: null as any }
  if (part && part.part_class) {
    const fin = safeJson<FinishedGeometry>(part.finished_json, {})
    const mainDim = Number(fin.developed_length_mm || fin.length_mm || fin.outer_dia_mm || 100)
    const secondDim = Number(fin.width_mm || fin.outer_dia_mm || fin.section_b_mm || 50)
    const thick = Number(fin.thickness_mm || fin.wall_mm || fin.height_mm || 5)
    matchResult = matchHistoricalJobs(
      {
        partClass: part.part_class,
        material: part.material || '',
        materialFamily: part.material_family || 'konstrukcyjna',
        mainDimMm: mainDim,
        secondDimMm: secondDim,
        thicknessOrWallMm: thick,
        netMassKg: part.net_kg !== null ? Number(part.net_kg) : 0,
        holesCount: Number(fin.holes_count || 0),
        bendsCount: Number(fin.bends_count || 0),
      },
      jobs,
      part.article,
    )
  }

  return {
    requestedId: requestedId || null,
    notFound,
    quotesList: quotes.map(
      (q): QuoteOption => ({
        id: q.id,
        inquiryId: q.inquiry_id,
        partId: q.part_id,
        status: q.status,
        updatedAt: q.updated_at,
      }),
    ),
    quote: selected
      ? {
          id: selected.id,
          inquiryId: selected.inquiry_id,
          partId: selected.part_id,
          programmingMin: Number(selected.programming_min),
          repeatOrder: Boolean(selected.repeat_order),
          routing: safeJson<RoutingOp[]>(selected.routing_json, []),
          karta: safeJson<KartaValues>(selected.karta_json, {}),
          tiers: safeJson<number[]>(selected.tiers_json, [1, 5, 10, 20, 50]),
          selectedQty: Number(selected.selected_qty),
          convention: { ...DEFAULT_CONVENTION, ...safeJson<Partial<PricingConvention>>(selected.convention_json, {}) },
          leadDays: Number(selected.lead_days),
          warrantyTerms: selected.warranty_terms,
          paymentTerms: selected.payment_terms,
          status: selected.status,
          approvedBy: selected.approved_by,
          sentAt: selected.sent_at,
        }
      : null,
    part: part
      ? {
          id: part.id,
          article: part.article,
          title: part.title,
          clientCode: part.client_code || '',
          partClass: part.part_class || '',
          material: part.material,
          materialFamily: part.material_family,
          finished: safeJson<FinishedGeometry>(part.finished_json, {}),
          blank: safeJson<BlankSpec>(part.blank_json, {}),
          features: safeJson<PartFeatures>(part.features_json, {}),
          bom: safeJson<BomLine[]>(part.bom_json, []),
          conflicts: safeJson<ConflictEntry[]>(part.conflicts_json, []),
          sourceFlags: safeJson<SourceFlags>(part.source_flags_json, {}),
          netKg: part.net_kg !== null ? Number(part.net_kg) : null,
          grossKg: part.gross_kg !== null ? Number(part.gross_kg) : null,
          previewUrl: part.preview_url,
          files: safeJson<string[]>(part.files_json, []),
        }
      : null,
    inquiry: (inquiry || null) as InquiryPayload | null,
    workCenters,
    clients: (clientsRes.results || []) as ClientOption[],
    materials: (materialsRes.results || []) as MaterialOption[],
    coopServices: (coopRes.results || []) as CoopServiceOption[],
    matches: matchResult.matches,
    suggestion: matchResult.suggestion,
    rccpLeadDays,
    capacity,
  }
}

export async function getDashboardData(db: D1Database) {
  await ensureArsDb(db)
  const [inquiriesRes, quotesRes, workCenters, orders, absences, breakdowns, events, jobs] = await Promise.all([
    db.prepare('SELECT * FROM ars_inquiries ORDER BY received_at DESC').all<any>(),
    db.prepare('SELECT q.*, p.article, p.title, p.client_code FROM ars_quotes q JOIN ars_parts p ON p.id = q.part_id ORDER BY q.updated_at DESC').all<any>(),
    loadWorkCenters(db),
    loadPlannerOrders(db),
    loadAbsences(db),
    loadBreakdowns(db),
    loadTimeEvents(db),
    loadHistoricalJobs(db),
  ])

  const { capacity, rows, rccpLeadDays } = solveShopSchedule(orders, workCenters, absences, breakdowns, 'EDD')
  const { machines } = computeOeeAndOperators(orders, events)
  const realJobs = jobs.filter((j) => j.timesSource === 'rzeczywiste' && j.quotedCncMin && j.realCncMin)
  const today = isoDay()

  return {
    today,
    pendingApprovals: (quotesRes.results || []).filter((q) => q.status === 'do_akceptacji'),
    // Follow-up is due when the promised date has arrived (was: hardcoded '2026-11-27')
    followupsDue: (inquiriesRes.results || []).filter(
      (i) => i.stage === 'wyslane' && (isDue(i.followup_at, today) || isDue(i.due_quote_at, today)),
    ),
    inquiriesUnquoted: (inquiriesRes.results || []).filter((i) => i.category !== 'administracja' && (i.stage === 'nowe' || i.stage === 'wycena')),
    steelAlerts: rows.filter((r) => r.steelAlert),
    openBreakdowns: breakdowns.filter((b) => b.status === 'otwarta'),
    capacity,
    rccpLeadDays,
    machinesOee: machines,
    realVarianceSummary: realJobs.map((j) => ({
      article: j.article,
      title: j.title,
      quotedCncMin: j.quotedCncMin,
      realCncMin: j.realCncMin,
      quotedProgMin: j.quotedProgMin,
      realProgMin: j.realProgMin,
      deltaPct: j.quotedCncMin ? Math.round(((Number(j.realCncMin) - j.quotedCncMin) / j.quotedCncMin) * 100) : 0,
    })),
    counts: {
      inquiriesOpen: (inquiriesRes.results || []).filter((i) => !['wygrane', 'przegrane'].includes(i.stage) && i.category !== 'administracja').length,
      quotesPending: (quotesRes.results || []).filter((q) => q.status === 'do_akceptacji').length,
      ordersActive: orders.filter((o) => o.status !== 'zakonczone').length,
      jobsInKb: jobs.length,
    },
  }
}

export async function callPythonExtractor(
  cfEnv: Record<string, any>,
  files: Array<{ name: string; b64: string }>,
  clientCode = '',
) {
  const payload = JSON.stringify({ files, redact: true, client_code: clientCode || 'ZAMAWIAJACY' })
  const extractorUrl = (cfEnv.EXTRACTOR_URL as string) || 'http://127.0.0.1:8799'
  const isExternalHttps = extractorUrl.startsWith('https://')
  // Shared secret for public hosts (Render). Empty = open endpoint (local daemon / Cloudflare Container).
  const token = String(cfEnv.EXTRACTOR_TOKEN || '').trim()
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers['X-Extractor-Token'] = token

  // Production: Cloudflare Container Durable Object binding (EXTRACTOR) when no external HTTPS extractor is configured
  if (!isExternalHttps && cfEnv.EXTRACTOR && typeof cfEnv.EXTRACTOR.idFromName === 'function') {
    try {
      const stub = cfEnv.EXTRACTOR.get(cfEnv.EXTRACTOR.idFromName('ars-extractor-pool'))
      const resp = await stub.fetch('http://container/extract', { method: 'POST', headers, body: payload })
      if (resp.ok) return resp.json() as Promise<any>
    } catch {
      // Fall through to EXTRACTOR_URL
    }
  }
  // Local dev / external free container URL fallback
  const endpoint = `${extractorUrl.replace(/\/$/, '')}/extract`
  let resp: Response
  try {
    resp = await fetch(endpoint, { method: 'POST', headers, body: payload })
  } catch (err) {
    // Actionable message: a sleeping/cold Render service or a wrong EXTRACTOR_URL lands here.
    throw new Error(
      `Usługa odczytu dokumentacji jest nieosiągalna (${extractorUrl}). ` +
        `Sprawdź EXTRACTOR_URL albo obudź usługę (Render usypia po 15 min): ${(err as Error).message}`,
    )
  }
  if (resp.status === 401) {
    throw new Error('Usługa odczytu odrzuciła żądanie (401) — EXTRACTOR_TOKEN w Workerze nie zgadza się z Renderem.')
  }
  if (!resp.ok) {
    const txt = await resp.text()
    throw new Error(`Usługa odczytu dokumentacji (${resp.status}): ${txt.slice(0, 200)}`)
  }
  return resp.json() as Promise<any>
}

export async function notifyGhlWebhook(db: D1Database, event: string, payload: Record<string, unknown>) {
  const row = await db
    .prepare("SELECT val_json FROM ars_settings WHERE key = 'ghl_webhook_url'")
    .first<{ val_json: string }>()
  const url = safeJson<string>(row?.val_json, '').trim()
  if (!url || !url.startsWith('http')) return { delivered: false }
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, source: 'ars-polska-v2', timestamp: new Date().toISOString(), ...payload }),
    })
    return { delivered: resp.ok, status: resp.status }
  } catch {
    return { delivered: false }
  }
}

export function buildComarchWzXml(orders: PlannerOrder[]): string {
  const wzRows = orders.filter((o) => o.qcVerified || o.wzNumber)
  const items = wzRows
    .map(
      (o) => `    <DOKUMENT_WZ>
      <NUMER_WZ>${escapeXml(o.wzNumber || `WZ/${new Date().getUTCFullYear()}/${o.id}`)}</NUMER_WZ>
      <ZLECENIE>${escapeXml(o.id)}</ZLECENIE>
      <KONTRAHENT>${escapeXml(o.clientCode)}</KONTRAHENT>
      <INDEKS>${escapeXml(o.article)}</INDEKS>
      <NAZWA>${escapeXml(o.title)}</NAZWA>
      <ILOSC_ZAMOWIONA>${o.qty}</ILOSC_ZAMOWIONA>
      <ILOSC_OK>${o.qtyOk}</ILOSC_OK>
      <ILOSC_NOK>${o.qtyNok}</ILOSC_NOK>
      <CENA_NETTO_PLN>${o.unitPricePln.toFixed(2)}</CENA_NETTO_PLN>
      <KURIER_DHL>${o.dhlBooked ? 'TAK' : 'NIE'}</KURIER_DHL>
    </DOKUMENT_WZ>`,
    )
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<ARS_POLSKA_COMARCH_EXPORT wersja="2.0" zakres="WZ_przed_KSeF">
  <WYSTAWCA>ARS Polska Sp. z o.o., ul. Wiśniowa 16, 59-222 Rzeszotary</WYSTAWCA>
  <DOKUMENTY>
${items}
  </DOKUMENTY>
</ARS_POLSKA_COMARCH_EXPORT>`
}

function escapeXml(s: string): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

/** Collision-safe human-readable document number: `OF-2026-104`.
 *  Replaces the old `Math.floor(100 + Math.random() * 899)` scheme, which hit
 *  `UNIQUE constraint failed` roughly once every 900 inserts (birthday paradox). */
export async function nextDocId(
  db: D1Database,
  table: 'ars_inquiries' | 'ars_quotes' | 'ars_work_orders',
  prefix: string,
  start = 101,
): Promise<string> {
  const year = new Date().getUTCFullYear()
  const row = await db
    .prepare(`SELECT id FROM ${table} WHERE id LIKE ? ORDER BY id DESC LIMIT 1`)
    .bind(`${prefix}-${year}-%`)
    .first<{ id: string }>()
  const lastSeq = row?.id ? Number(String(row.id).split('-').pop()) : NaN
  const nextSeq = Number.isFinite(lastSeq) ? lastSeq + 1 : start
  return `${prefix}-${year}-${nextSeq}`
}
