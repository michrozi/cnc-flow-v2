import { env } from 'cloudflare:workers'
import {
  buildComarchExportPayload,
  edgeSolveSchedule,
  ensureDbReady,
  getShopRatesConfig,
  listIntakeDocuments,
  notifyCrmWebhook,
  parseCadOrPdfUniversal,
  queryD1SimilarParts,
  readMobileSnapshot,
  readPdfBytesFromD1,
  type DispatchRule,
  type MachineRow,
  type MaintenanceAlertRow,
  type ScheduleParams,
  type WorkOrderRow,
} from './engine'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, MCP-Protocol-Version',
}

function jsonResp(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  })
}

const MCP_TOOLS = [
  {
    name: 'list_documents',
    description: 'List all CAD drawings (PDF, STEP, DXF) and RFQ specifications stored in D1.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'delete_document',
    description: 'Delete a specific CAD document by id, or "*" to clear all documents.',
    inputSchema: {
      type: 'object',
      properties: { docId: { type: 'string', description: 'Document ID or "*"' } },
      required: ['docId'],
    },
  },
  {
    name: 'list_catalog_parts',
    description: 'List historical parts with quoted vs. post-production actual times.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'delete_catalog_part',
    description: 'Delete a historical catalog part by id, or "*" to clear the catalog.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
  },
  {
    name: 'calculate_quote',
    description: 'Calculate batch tier pricing and DHL shipping cost using ARS Polska shop rates.',
    inputSchema: {
      type: 'object',
      properties: {
        setupMin: { type: 'number' },
        progMin: { type: 'number' },
        latheMin: { type: 'number' },
        millMin: { type: 'number' },
        materialPln: { type: 'number' },
        coopPln: { type: 'number' },
        massKg: { type: 'number' },
        dhlEnabled: { type: 'boolean' },
        marginPct: { type: 'number' },
        tiers: { type: 'array', items: { type: 'number' } },
      },
      required: ['setupMin', 'progMin', 'latheMin', 'millMin'],
    },
  },
  {
    name: 'get_production_schedule',
    description: 'Run the MPS/MRP finite-capacity solver across CNC lathes, mills, fabrication bays, shifts, and tending rules.',
    inputSchema: {
      type: 'object',
      properties: {
        lathes: { type: 'number' },
        mills: { type: 'number' },
        shifts: { type: 'number' },
        operators_per_shift: { type: 'number' },
        absent_ops: { type: 'number' },
        dispatch_rule: { type: 'string', enum: ['manual', 'edd', 'bottleneck', 'spt'] },
      },
    },
  },
  {
    name: 'get_oee_and_operator_report',
    description: 'Return per-machine OEE (Availability x Performance x Quality), Six Big Losses Pareto, and monthly operator productivity.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'export_comarch_wz',
    description: 'Generate Comarch ERP XML export of verified WZ delivery notes and production cost cards.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'manage_work_order',
    description: 'Create, update, toggle_po, toggle_dhl, toggle_frozen, or delete a work order.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['create', 'update', 'toggle_po', 'toggle_dhl', 'toggle_frozen', 'delete'] },
        woId: { type: 'string' },
        partNumber: { type: 'string' },
        customer: { type: 'string' },
        material: { type: 'string' },
        machineType: { type: 'string', enum: ['lathe', 'mill', 'laser', 'press_brake', 'welding'] },
        qty: { type: 'number' },
        setupMin: { type: 'number' },
        cycleMin: { type: 'number' },
      },
      required: ['action'],
    },
  },
  {
    name: 'set_machine_status',
    description: 'Set a machine online or into maintenance mode.',
    inputSchema: {
      type: 'object',
      properties: {
        machineId: { type: 'string' },
        online: { type: 'boolean' },
      },
      required: ['machineId', 'online'],
    },
  },
  {
    name: 'configure_crm_webhook',
    description: 'Configure shop hourly rates, DHL brackets, FX, VAT, or outbound GoHighLevel webhook URL.',
    inputSchema: {
      type: 'object',
      properties: {
        crmWebhookUrl: { type: 'string' },
        setupRate: { type: 'number' },
        camRate: { type: 'number' },
        latheRate: { type: 'number' },
        millRate: { type: 'number' },
        marginPct: { type: 'number' },
      },
    },
  },
]

async function executeMcpTool(db: D1Database, name: string, args: Record<string, unknown>) {
  await ensureDbReady(db)

  if (name === 'list_documents') {
    const docs = await listIntakeDocuments(db)
    return { count: docs.length, documents: docs }
  }

  if (name === 'delete_document') {
    const docId = String(args.docId || '')
    if (docId === '*') {
      await db.batch([db.prepare('DELETE FROM intake_documents'), db.prepare('DELETE FROM intake_pdf_chunks')])
    } else {
      await db.batch([
        db.prepare('DELETE FROM intake_documents WHERE id = ?').bind(docId),
        db.prepare('DELETE FROM intake_pdf_chunks WHERE doc_id = ?').bind(docId),
      ])
    }
    return { deleted: docId }
  }

  if (name === 'list_catalog_parts') {
    return queryD1SimilarParts(db)
  }

  if (name === 'delete_catalog_part') {
    const id = String(args.id || '')
    if (id === '*') {
      await db.prepare('DELETE FROM historical_parts').run()
    } else {
      await db.prepare('DELETE FROM historical_parts WHERE id = ?').bind(id).run()
    }
    return { deleted: id }
  }

  if (name === 'calculate_quote') {
    const cfg = await getShopRatesConfig(db)
    const setupMin = Number(args.setupMin ?? 45)
    const progMin = Number(args.progMin ?? 60)
    const latheMin = Number(args.latheMin ?? 0)
    const millMin = Number(args.millMin ?? 8)
    const matPln = Number(args.materialPln ?? 15)
    const coopPln = Number(args.coopPln ?? 0)
    const massKg = Number(args.massKg ?? 0.5)
    const dhlEnabled = Boolean(args.dhlEnabled)
    const marginPct = Number(args.marginPct ?? cfg.marginPct)
    const tiers = Array.isArray(args.tiers) ? (args.tiers as number[]) : [1, 5, 10, 20, 50, 100]

    const oneTime = (setupMin / 60) * cfg.setupRate + (progMin / 60) * cfg.camRate
    const mach = (latheMin / 60) * cfg.latheRate + (millMin / 60) * cfg.millRate
    const divisor = Math.max(0.15, 1 - marginPct / 100)

    const rows = tiers.map((qty) => {
      const q = Math.max(1, Number(qty))
      const totalKg = q * massKg
      const dhlBatch = !dhlEnabled
        ? 0
        : totalKg <= 5
          ? cfg.dhlUpTo5Kg
          : totalKg <= 15
            ? cfg.dhlUpTo15Kg
            : totalKg <= 31.5
              ? cfg.dhlUpTo31Kg
              : cfg.dhlPalletPln
      const base = (oneTime / q + mach + matPln + coopPln) * (1 + cfg.scrapPct / 100)
      const unitNet = Number((base / divisor + dhlBatch / q).toFixed(2))
      return { qty: q, unitNetPln: unitNet, dhlPln: dhlBatch, totalNetPln: Number((unitNet * q).toFixed(2)) }
    })
    return { shopRates: cfg, pricing: rows }
  }

  if (name === 'get_production_schedule') {
    const params: ScheduleParams = {
      lathes: Number(args.lathes ?? 2),
      mills: Number(args.mills ?? 7),
      shifts: Number(args.shifts ?? 2),
      shift_min: 450,
      operators_per_shift: Number(args.operators_per_shift ?? 5),
      absent_ops: Number(args.absent_ops ?? 0),
      t_1to1: 5.0,
      t_1to2: 10.0,
      frozen_days: 2,
      dispatch_rule: ((args.dispatch_rule as DispatchRule) || 'manual'),
      lead_buffer_days: 0,
      coop_buffer_days: 0,
    }
    const [machRes, woRes, alertRes] = await Promise.all([
      db.prepare('SELECT id, machine_type, label, axes, online, run_hours, pm_interval_hours FROM machines ORDER BY id ASC').all<MachineRow>(),
      db.prepare('SELECT * FROM work_orders ORDER BY priority ASC').all<WorkOrderRow>(),
      db.prepare("SELECT * FROM maintenance_alerts WHERE status = 'open'").all<MaintenanceAlertRow>(),
    ])
    return edgeSolveSchedule(params, machRes.results || [], woRes.results || [], alertRes.results || [])
  }

  if (name === 'get_oee_and_operator_report') {
    const snap = await readMobileSnapshot(db)
    return snap.oee
  }

  if (name === 'export_comarch_wz') {
    const { results } = await db.prepare('SELECT * FROM work_orders ORDER BY priority ASC').all<WorkOrderRow>()
    return { format: 'Comarch Optima XML', xml: buildComarchExportPayload(results || []) }
  }

  if (name === 'manage_work_order') {
    const action = String(args.action)
    if (action === 'create') {
      const woId = `ZL-${Math.floor(1000 + Math.random() * 9000)}`
      const mType = String(args.machineType || 'mill')
      await db
        .prepare(
          `INSERT INTO work_orders (id, part_number, customer, material, machine_type, machine_code, priority, qty, qty_ok, qty_nok, setup_min, cycle_min, actual_min, steel_lead_days, coop_days, due_days, frozen, steel_ordered, dhl_booked, qc_verified, wz_issued, unit_price_pln, ghl_stage, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 90, ?, 0, 0, ?, ?, 0, 7, 0, 10, 0, 0, 0, 0, 0, 0, 'W kolejce CNC', 'queued', ?)`,
        )
        .bind(
          woId,
          String(args.partNumber ?? 'RYS-GHL'),
          String(args.customer ?? 'KTR-GHL'),
          String(args.material ?? 'S355'),
          mType,
          mType === 'lathe' ? 'L1' : 'M1',
          Number(args.qty ?? 25),
          Number(args.setupMin ?? 40),
          Number(args.cycleMin ?? 6.5),
          new Date().toISOString(),
        )
        .run()
      return { ok: true, woId }
    }
    if (action === 'update' && args.woId) {
      await db
        .prepare('UPDATE work_orders SET qty = COALESCE(?, qty), cycle_min = COALESCE(?, cycle_min) WHERE id = ?')
        .bind(args.qty ?? null, args.cycleMin ?? null, String(args.woId))
        .run()
      return { ok: true, updated: args.woId }
    }
    if (action === 'toggle_po' && args.woId) {
      await db
        .prepare('UPDATE work_orders SET steel_ordered = CASE WHEN steel_ordered = 1 THEN 0 ELSE 1 END WHERE id = ?')
        .bind(String(args.woId))
        .run()
      return { ok: true, toggled: args.woId }
    }
    if (action === 'toggle_dhl' && args.woId) {
      await db
        .prepare('UPDATE work_orders SET dhl_booked = CASE WHEN dhl_booked = 1 THEN 0 ELSE 1 END WHERE id = ?')
        .bind(String(args.woId))
        .run()
      return { ok: true, toggled: args.woId }
    }
    if (action === 'toggle_frozen' && args.woId) {
      await db
        .prepare('UPDATE work_orders SET frozen = CASE WHEN frozen = 1 THEN 0 ELSE 1 END WHERE id = ?')
        .bind(String(args.woId))
        .run()
      return { ok: true, toggled: args.woId }
    }
    if (action === 'delete' && args.woId) {
      if (args.woId === '*') {
        await db.prepare('DELETE FROM work_orders').run()
      } else {
        await db.prepare('DELETE FROM work_orders WHERE id = ?').bind(String(args.woId)).run()
      }
      return { ok: true, deleted: args.woId }
    }
  }

  if (name === 'set_machine_status') {
    await db
      .prepare('UPDATE machines SET online = ? WHERE id = ?')
      .bind(args.online ? 1 : 0, String(args.machineId))
      .run()
    return { ok: true, machineId: args.machineId, online: Boolean(args.online) }
  }

  if (name === 'configure_crm_webhook') {
    const current = await getShopRatesConfig(db)
    const next = { ...current }
    if (typeof args.crmWebhookUrl === 'string') next.crmWebhookUrl = args.crmWebhookUrl
    if (typeof args.setupRate === 'number') next.setupRate = args.setupRate
    if (typeof args.camRate === 'number') next.camRate = args.camRate
    if (typeof args.latheRate === 'number') next.latheRate = args.latheRate
    if (typeof args.millRate === 'number') next.millRate = args.millRate
    if (typeof args.marginPct === 'number') next.marginPct = args.marginPct
    await db
      .prepare("INSERT OR REPLACE INTO system_meta (key, val) VALUES ('shop_config', ?)")
      .bind(JSON.stringify(next))
      .run()
    return { ok: true, shopConfig: next }
  }

  throw new Error(`Unknown MCP tool: ${name}`)
}

export async function handleMcpAndApiRequest(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }

  const url = new URL(request.url)
  const db = env.DB

  // 1. Stream stored uploaded PDF binary for inline visual preview
  if (url.pathname === '/api/doc-pdf' && request.method === 'GET') {
    const id = url.searchParams.get('id') || ''
    const found = await readPdfBytesFromD1(db, id)
    if (!found) {
      return new Response('PDF not found', { status: 404, headers: CORS_HEADERS })
    }
    return new Response(new Uint8Array(found.bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${found.filename.replace(/"/g, '')}"`,
        'Cache-Control': 'private, max-age=3600',
        ...CORS_HEADERS,
      },
    })
  }

  // 2. Comarch Optima / ERP XML Export Endpoint
  if (url.pathname === '/api/comarch/export.xml' && request.method === 'GET') {
    await ensureDbReady(db)
    const { results } = await db.prepare('SELECT * FROM work_orders ORDER BY priority ASC').all<WorkOrderRow>()
    const xml = buildComarchExportPayload(results || [])
    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Content-Disposition': 'attachment; filename="ARS_Polska_Comarch_WZ.xml"',
        ...CORS_HEADERS,
      },
    })
  }

  // 3. Inbound GoHighLevel Email / Deal Webhook -> Parses PDF/STEP/DXF, Matches Past Jobs & Returns Quote + Lead Days
  if (url.pathname === '/api/crm/intake' && request.method === 'POST') {
    await ensureDbReady(db)
    const body = (await request.json()) as {
      dealId?: string
      customerCode?: string
      partNumber?: string
      material?: string
      qty?: number
      pdfBase64?: string
      fileName?: string
      createWorkOrder?: boolean
    }
    const cfg = await getShopRatesConfig(db)
    let setupMin = 45
    let progMin = 55
    let cycleMin = 8.5
    let matPln = 18.0
    let partNo = body.partNumber || 'RYS-GHL'
    let matCode = body.material || 'S355'
    let vec: number[] | undefined

    if (body.pdfBase64) {
      const parsed = await parseCadOrPdfUniversal(body.pdfBase64, body.fileName || `${partNo}.pdf`)
      setupMin = parsed.defaults.setup_min
      progMin = parsed.defaults.prog_min
      cycleMin = Number((parsed.defaults.lathe_min + parsed.defaults.mill_min).toFixed(1))
      matPln = parsed.defaults.material_pln
      partNo = parsed.part_number
      matCode = parsed.material
      vec = parsed.vec
    }

    const { matches } = await queryD1SimilarParts(db, vec)
    const bestMatch = matches[0] ?? null

    const qty = Math.max(1, Number(body.qty ?? 20))
    const oneTime = (setupMin / 60) * cfg.setupRate + (progMin / 60) * cfg.camRate
    const mach = (cycleMin / 60) * cfg.millRate
    const unitNetPln = Number((((oneTime / qty + mach + matPln) * (1 + cfg.scrapPct / 100)) / (1 - cfg.marginPct / 100)).toFixed(2))
    const totalNetPln = Number((unitNetPln * qty).toFixed(2))

    let woId: string | null = null
    if (body.createWorkOrder) {
      woId = `ZL-${Math.floor(1000 + Math.random() * 9000)}`
      await db
        .prepare(
          `INSERT INTO work_orders (id, part_number, customer, material, machine_type, machine_code, priority, qty, qty_ok, qty_nok, setup_min, cycle_min, actual_min, steel_lead_days, coop_days, due_days, frozen, steel_ordered, dhl_booked, qc_verified, wz_issued, unit_price_pln, ghl_stage, status, created_at)
           VALUES (?, ?, ?, ?, 'mill', 'M2', 85, ?, 0, 0, ?, ?, 0, 7, 0, 10, 0, 0, 0, 0, 0, ?, 'Przekazano z GHL', 'queued', ?)`,
        )
        .bind(
          woId,
          partNo,
          body.customerCode || body.dealId || 'KTR-GHL',
          matCode,
          qty,
          setupMin,
          cycleMin,
          unitNetPln,
          new Date().toISOString(),
        )
        .run()
    }

    const result = {
      ok: true,
      dealId: body.dealId ?? null,
      partNumber: partNo,
      material: matCode,
      qty,
      unitNetPln,
      totalNetPln,
      historicalReference: bestMatch
        ? {
            partNumber: bestMatch.part_number,
            similarityPct: bestMatch.similarity_pct,
            quotedCncMin: bestMatch.quoted_cnc_min,
            actualCncMin: bestMatch.actual_cnc_min,
          }
        : null,
      ghlPipelineStage: 'Do akceptacji technologa',
      woId,
    }
    await notifyCrmWebhook(db, 'ghl.quote_calculated', result)
    return jsonResp(result)
  }

  // 4. Full Model Context Protocol (MCP) Server Endpoint (/mcp)
  if (url.pathname === '/mcp') {
    if (request.method === 'GET') {
      const snap = await readMobileSnapshot(db)
      return jsonResp({
        protocol: 'Model Context Protocol (Streamable HTTP JSON-RPC 2.0)',
        server: 'ars-polska-mcp',
        version: '2.0.0',
        toolsCount: MCP_TOOLS.length,
        tools: MCP_TOOLS.map((t) => t.name),
        activeOrdersCount: snap.work_orders.length,
        plantOeePct: snap.oee.plant_oee_pct,
      })
    }

    const rpc = (await request.json()) as {
      jsonrpc?: string
      id?: string | number | null
      method: string
      params?: Record<string, unknown>
    }

    if (rpc.method === 'initialize') {
      return jsonResp({
        jsonrpc: '2.0',
        id: rpc.id ?? 1,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'ars-polska-mcp', version: '2.0.0' },
        },
      })
    }

    if (rpc.method === 'notifications/initialized' || rpc.method === 'ping') {
      return jsonResp({ jsonrpc: '2.0', id: rpc.id ?? null, result: {} })
    }

    if (rpc.method === 'tools/list') {
      return jsonResp({
        jsonrpc: '2.0',
        id: rpc.id ?? 1,
        result: { tools: MCP_TOOLS },
      })
    }

    if (rpc.method === 'tools/call') {
      try {
        const toolName = String(rpc.params?.name || '')
        const toolArgs = (rpc.params?.arguments as Record<string, unknown>) || {}
        const output = await executeMcpTool(db, toolName, toolArgs)
        return jsonResp({
          jsonrpc: '2.0',
          id: rpc.id ?? 1,
          result: {
            content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
          },
        })
      } catch (err) {
        return jsonResp({
          jsonrpc: '2.0',
          id: rpc.id ?? 1,
          error: { code: -32000, message: err instanceof Error ? err.message : 'Tool execution error' },
        })
      }
    }

    return jsonResp({
      jsonrpc: '2.0',
      id: rpc.id ?? null,
      error: { code: -32601, message: `Method not found: ${rpc.method}` },
    })
  }

  return jsonResp({ error: 'Not found' }, 404)
}
