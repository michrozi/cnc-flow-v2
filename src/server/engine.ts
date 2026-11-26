import { createServerFn } from '@tanstack/react-start'
import { env } from 'cloudflare:workers'
import { extractText, getDocumentProxy } from 'unpdf'

// ---------------------------------------------------------------------------
// Shared Domain Interfaces
// ---------------------------------------------------------------------------
export interface SpecDiscrepancy {
  field: string
  pdf_value: string
  rfq_value: string
  delta: string
}

export interface ParsedDrawingResult {
  engine: string
  filename: string
  pages: number
  extracted_chars: number
  raw_excerpt: string
  part_number: string
  customer: string
  material: string
  material_family: string
  density_g_cm3: number
  machinability_k: number
  category: string
  dimensions: string
  mass_kg: number
  calc_mass_kg: number
  volume_cm3: number
  tolerance: string
  surface_ra: string
  features: {
    holes: number
    threads: number
    angles_miters: number
    bends_radii: number
    tight_tolerance: boolean
    fine_ra: boolean
    coating_or_heat: boolean
    missing_sub_dwg: boolean
  }
  defaults: {
    setup_min: number
    prog_min: number
    lathe_min: number
    mill_min: number
    material_pln: number
    free_issue: boolean
    tiers: number[]
    steel_lead_days: number
    coop_days: number
  }
  discrepancies: SpecDiscrepancy[]
  warnings: string[]
  vec: number[]
  latency_ms: number
}

export interface IntakeDocumentSummary {
  id: string
  label: string
  pdf_name: string
  sheet_name: string | null
  pdf_view_url: string
  is_sample: number
  parsed: ParsedDrawingResult
  created_at: string
}

export interface HistoricalMatch {
  id: string
  part_number: string
  customer: string
  material: string
  category: string
  dimensions: string
  mass_kg: number
  setup_min: number
  prog_min: number
  lathe_min: number
  mill_min: number
  quoted_cnc_min: number
  unit_price_pln: number
  similarity_pct: number
}

export interface ShopRatesConfig {
  setupRate: number
  camRate: number
  latheRate: number
  millRate: number
  cuttingRate: number
  bendingRate: number
  weldingRate: number
  fxRate: number
  vatPct: number
  scrapPct: number
  marginPct: number
  crmWebhookUrl: string
}

export interface QuoteWorkspaceResponse {
  documents: IntakeDocumentSummary[]
  activeDoc: IntakeDocumentSummary | null
  matches: HistoricalMatch[]
  catalog_count: number
  shopConfig: ShopRatesConfig
}

export interface MachineRow {
  id: string
  machine_type: string
  label: string
  axes: string
  online: number
}

export interface WorkOrderRow {
  id: string
  part_number: string
  customer: string
  material: string
  machine_type: string
  machine_code: string
  priority: number
  qty: number
  qty_ok: number
  qty_nok: number
  setup_min: number
  cycle_min: number
  actual_min: number
  steel_lead_days: number
  coop_days: number
  steel_ordered: number
  qc_verified: number
  wz_issued: number
  status: string
  created_at: string
}

export interface GanttBlock {
  wo_id: string
  part_number: string
  machine_code: string
  machine_type: string
  start_min: number
  end_min: number
  duration_min: number
  start_day: number
  end_day: number
  ratio_label: string
  status: string
}

export interface ScheduledWorkOrder extends WorkOrderRow {
  assigned_machine: string
  rem_qty: number
  spindle_min: number
  effective_min: number
  op_min: number
  op_ratio: number
  ratio_label: string
  start_day: number
  end_day: number
  ship_day: number
  po_deadline_day: number
  po_urgent: boolean
}

export interface MachineScheduleSummary {
  id: string
  type: string
  label: string
  online: boolean
  booked_min: number
  capacity_min: number
  util_pct: number
  blocks: GanttBlock[]
}

export interface ScheduleParams {
  lathes: number
  mills: number
  shifts: number
  shift_min: number
  oee_pct: number
  operators_per_shift: number
  absent_ops: number
  t_1to1: number
  t_1to2: number
  lead_buffer_days: number
  coop_buffer_days: number
}

export interface ScheduleResult {
  engine: string
  eff_day_min: number
  avail_ops: number
  daily_op_pool_min: number
  op_stretch: number
  op_load_pct: number
  horizon_days: number
  horizon_cap_min: number
  total_spindle_min: number
  total_op_min: number
  machines: MachineScheduleSummary[]
  work_orders: ScheduledWorkOrder[]
  gantt_blocks: GanttBlock[]
  db_machines: MachineRow[]
  latency_ms: number
}

export interface ActiveTimerRow {
  terminal_id: string
  wo_id: string
  operator_code: string
  machine_code: string
  operation_num: number
  activity: string
  started_at_ms: number
}

export interface TimeEventRow {
  id: number
  wo_id: string
  operator_code: string
  machine_code: string
  operation_num: number
  activity: string
  duration_min: number
  source: string
  created_at: string
}

// ---------------------------------------------------------------------------
// Metallurgical Table
// ---------------------------------------------------------------------------
const ALLOY_DB: Record<string, { family: string; rho: number; km: number; pln_kg: number; lead_d: number }> = {
  '1.4571': { family: 'stainless', rho: 7.98, km: 0.52, pln_kg: 27.5, lead_d: 5 },
  '316TI': { family: 'stainless', rho: 7.98, km: 0.52, pln_kg: 27.5, lead_d: 5 },
  '1.4541': { family: 'stainless', rho: 7.92, km: 0.54, pln_kg: 25.0, lead_d: 5 },
  '321': { family: 'stainless', rho: 7.92, km: 0.54, pln_kg: 25.0, lead_d: 5 },
  '1.4404': { family: 'stainless', rho: 7.98, km: 0.55, pln_kg: 26.5, lead_d: 5 },
  '1.4301': { family: 'stainless', rho: 7.90, km: 0.58, pln_kg: 21.5, lead_d: 4 },
  '304': { family: 'stainless', rho: 7.90, km: 0.58, pln_kg: 21.5, lead_d: 4 },
  '42CRMO4': { family: 'alloy_steel', rho: 7.85, km: 0.68, pln_kg: 13.8, lead_d: 6 },
  '1.7225': { family: 'alloy_steel', rho: 7.85, km: 0.68, pln_kg: 13.8, lead_d: 6 },
  '16MNCR5': { family: 'alloy_steel', rho: 7.85, km: 0.75, pln_kg: 12.4, lead_d: 6 },
  '1.2379': { family: 'tool_steel', rho: 7.70, km: 0.44, pln_kg: 34.0, lead_d: 7 },
  C45: { family: 'carbon_steel', rho: 7.85, km: 0.95, pln_kg: 8.4, lead_d: 3 },
  S355J2: { family: 'structural', rho: 7.85, km: 1.0, pln_kg: 6.8, lead_d: 4 },
  S355: { family: 'structural', rho: 7.85, km: 1.0, pln_kg: 6.8, lead_d: 4 },
  S235: { family: 'structural', rho: 7.85, km: 1.08, pln_kg: 6.2, lead_d: 3 },
  'AW-6082': { family: 'aluminum', rho: 2.7, km: 1.75, pln_kg: 26.5, lead_d: 3 },
  '6082': { family: 'aluminum', rho: 2.7, km: 1.75, pln_kg: 26.5, lead_d: 3 },
  '6061': { family: 'aluminum', rho: 2.7, km: 1.75, pln_kg: 26.0, lead_d: 3 },
  '7075': { family: 'aluminum', rho: 2.81, km: 1.6, pln_kg: 38.0, lead_d: 4 },
  CUZN39PB3: { family: 'brass', rho: 8.47, km: 2.1, pln_kg: 42.0, lead_d: 4 },
  'POM-C': { family: 'polymer', rho: 1.41, km: 2.4, pln_kg: 32.0, lead_d: 2 },
}

const DEFAULT_SHOP_CONFIG: ShopRatesConfig = {
  setupRate: 170,
  camRate: 190,
  latheRate: 195,
  millRate: 235,
  cuttingRate: 260,
  bendingRate: 195,
  weldingRate: 180,
  fxRate: 4.32,
  vatPct: 23,
  scrapPct: 3,
  marginPct: 28,
  crmWebhookUrl: '',
}

const INITIAL_SAMPLE_DOCS: {
  id: string
  label: string
  pdf_name: string
  sheet_name: string | null
  static_url: string
  parsed: ParsedDrawingResult
}[] = [
  {
    id: 'SMP-4410',
    label: '4410-TUBE + XLSX',
    pdf_name: 'DWG-4410-TUBE.pdf',
    sheet_name: 'RFQ-4410-SPEC.xlsx',
    static_url: '/samples/DWG-4410-TUBE.pdf',
    parsed: {
      engine: 'cnc-physics-parser',
      filename: 'DWG-4410-TUBE.pdf',
      pages: 1,
      extracted_chars: 403,
      raw_excerpt: 'DWG NO: DWG-4410-TUBE | Ro 12x1.5 | 1.4571 | L=1059.4 mm',
      part_number: 'DWG-4410-TUBE',
      customer: 'ACCT-104',
      material: '1.4571',
      material_family: 'stainless',
      density_g_cm3: 7.98,
      machinability_k: 0.52,
      category: 'tube_cnc',
      dimensions: 'Ro 12x1.5 L=1059.4 mm',
      mass_kg: 0.423,
      calc_mass_kg: 0.418,
      volume_cm3: 52.42,
      tolerance: 'ISO 2768-mk',
      surface_ra: 'Ra 12.5',
      features: {
        holes: 0,
        threads: 2,
        angles_miters: 1,
        bends_radii: 4,
        tight_tolerance: false,
        fine_ra: false,
        coating_or_heat: false,
        missing_sub_dwg: false,
      },
      defaults: {
        setup_min: 45,
        prog_min: 60,
        lathe_min: 3.7,
        mill_min: 7.0,
        material_pln: 13.73,
        free_issue: true,
        tiers: [1, 5, 10, 15, 20, 50, 100],
        steel_lead_days: 5,
        coop_days: 0,
      },
      discrepancies: [
        {
          field: 'Material Grade',
          pdf_value: '1.4571',
          rfq_value: '1.4541',
          delta: 'PDF specifies 1.4571 vs RFQ 1.4541',
        },
        {
          field: 'Cut Length (mm)',
          pdf_value: '1059.4 mm',
          rfq_value: '1070.5 mm',
          delta: '+11.1 mm (+1.05%)',
        },
      ],
      warnings: [],
      vec: [1.0, 0.0, 0.15, 0.2, 0.12, 0.756, 1.346, 0.77],
      latency_ms: 14,
    },
  },
  {
    id: 'SMP-7820',
    label: '7820-FRAME',
    pdf_name: 'DWG-7820-FRAME.pdf',
    sheet_name: null,
    static_url: '/samples/DWG-7820-FRAME.pdf',
    parsed: {
      engine: 'cnc-physics-parser',
      filename: 'DWG-7820-FRAME.pdf',
      pages: 1,
      extracted_chars: 660,
      raw_excerpt: 'DWG NO: DWG-7820-FRAME | S355 | 87.3 kg | RAL 5018',
      part_number: 'DWG-7820-FRAME',
      customer: 'ACCT-208',
      material: 'S355',
      material_family: 'structural',
      density_g_cm3: 7.85,
      machinability_k: 1.0,
      category: 'welded_frame',
      dimensions: 'BOM 8 profiles (21.75 m) + 1 plates',
      mass_kg: 87.3,
      calc_mass_kg: 119.1,
      volume_cm3: 15176.3,
      tolerance: 'ISO 2768-m',
      surface_ra: 'Ra 6.3',
      features: {
        holes: 8,
        threads: 4,
        angles_miters: 2,
        bends_radii: 0,
        tight_tolerance: false,
        fine_ra: false,
        coating_or_heat: true,
        missing_sub_dwg: true,
      },
      defaults: {
        setup_min: 107,
        prog_min: 120,
        lathe_min: 0,
        mill_min: 87.4,
        material_pln: 700.5,
        free_issue: false,
        tiers: [1, 5, 10, 25, 50, 100],
        steel_lead_days: 7,
        coop_days: 5,
      },
      discrepancies: [],
      warnings: ['BOM references child item marked [SUB-DWG REQUIRED] — verify sub-component geometry.'],
      vec: [0.0, 1.0, 0.25, 0.0, 1.5, 1.084, 0.7, 1.2],
      latency_ms: 15,
    },
  },
  {
    id: 'SMP-3090',
    label: '3090-BLOCK',
    pdf_name: 'DWG-3090-BLOCK.pdf',
    sheet_name: null,
    static_url: '/samples/DWG-3090-BLOCK.pdf',
    parsed: {
      engine: 'cnc-physics-parser',
      filename: 'DWG-3090-BLOCK.pdf',
      pages: 1,
      extracted_chars: 400,
      raw_excerpt: 'DWG NO: DWG-3090-BLOCK | AW-6082-T6 | 50x50x44 mm | H7',
      part_number: 'DWG-3090-BLOCK',
      customer: 'ACCT-312',
      material: '6082',
      material_family: 'aluminum',
      density_g_cm3: 2.7,
      machinability_k: 1.75,
      category: 'milled_block',
      dimensions: '50x50x44 mm',
      mass_kg: 0.295,
      calc_mass_kg: 0.232,
      volume_cm3: 85.8,
      tolerance: 'ISO 2768-f',
      surface_ra: 'Ra 1.6',
      features: {
        holes: 2,
        threads: 4,
        angles_miters: 2,
        bends_radii: 6,
        tight_tolerance: true,
        fine_ra: true,
        coating_or_heat: true,
        missing_sub_dwg: false,
      },
      defaults: {
        setup_min: 55,
        prog_min: 74,
        lathe_min: 0,
        mill_min: 10.8,
        material_pln: 9.22,
        free_issue: false,
        tiers: [1, 5, 10, 25, 50, 100],
        steel_lead_days: 3,
        coop_days: 5,
      },
      discrepancies: [],
      warnings: [],
      vec: [0.0, 0.0, 1.0, 0.0, 0.5, 0.425, 0.4, 1.5],
      latency_ms: 12,
    },
  },
  {
    id: 'SMP-9150',
    label: '9150-SHAFT',
    pdf_name: 'DWG-9150-SHAFT.pdf',
    sheet_name: null,
    static_url: '/samples/DWG-9150-SHAFT.pdf',
    parsed: {
      engine: 'cnc-physics-parser',
      filename: 'DWG-9150-SHAFT.pdf',
      pages: 1,
      extracted_chars: 381,
      raw_excerpt: 'DWG NO: DWG-9150-SHAFT | 42CrMo4 | Ø38x265 mm | 54 HRC',
      part_number: 'DWG-9150-SHAFT',
      customer: 'ACCT-419',
      material: '42CRMO4',
      material_family: 'alloy_steel',
      density_g_cm3: 7.85,
      machinability_k: 0.68,
      category: 'turned_shaft',
      dimensions: 'Ø38x265 mm',
      mass_kg: 1.84,
      calc_mass_kg: 1.604,
      volume_cm3: 204.37,
      tolerance: 'ISO 2768-f',
      surface_ra: 'Ra 0.8',
      features: {
        holes: 3,
        threads: 1,
        angles_miters: 5,
        bends_radii: 0,
        tight_tolerance: true,
        fine_ra: true,
        coating_or_heat: true,
        missing_sub_dwg: false,
      },
      defaults: {
        setup_min: 45,
        prog_min: 55,
        lathe_min: 18.2,
        mill_min: 6.5,
        material_pln: 29.96,
        free_issue: false,
        tiers: [1, 5, 10, 25, 50, 100],
        steel_lead_days: 6,
        coop_days: 5,
      },
      discrepancies: [],
      warnings: [],
      vec: [0.0, 0.0, 0.15, 1.0, 0.38, 0.606, 1.029, 1.5],
      latency_ms: 11,
    },
  },
]

// ---------------------------------------------------------------------------
// D1 Schema & One-Time Seed Helper (Never Re-Seeds Deleted Items!)
// ---------------------------------------------------------------------------
export async function ensureDbReady(db: D1Database, forceReseed = false) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS system_meta (key TEXT PRIMARY KEY, val TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS intake_documents (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      pdf_name TEXT NOT NULL,
      sheet_name TEXT,
      static_url TEXT,
      is_sample INTEGER NOT NULL DEFAULT 0,
      parsed_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS intake_pdf_chunks (
      doc_id TEXT NOT NULL,
      chunk_idx INTEGER NOT NULL,
      b64_data TEXT NOT NULL,
      PRIMARY KEY (doc_id, chunk_idx)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS historical_parts (
      id TEXT PRIMARY KEY, part_number TEXT NOT NULL, customer TEXT NOT NULL, material TEXT NOT NULL,
      category TEXT NOT NULL, dimensions TEXT NOT NULL, mass_kg REAL NOT NULL DEFAULT 0.5,
      setup_min REAL NOT NULL, prog_min REAL NOT NULL, lathe_min REAL NOT NULL, mill_min REAL NOT NULL,
      quoted_cnc_min REAL, unit_price_pln REAL NOT NULL, vec_json TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS machines (
      id TEXT PRIMARY KEY, machine_type TEXT NOT NULL, label TEXT NOT NULL, axes TEXT NOT NULL, online INTEGER NOT NULL DEFAULT 1
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS work_orders (
      id TEXT PRIMARY KEY, part_number TEXT NOT NULL, customer TEXT NOT NULL, material TEXT NOT NULL,
      machine_type TEXT NOT NULL, machine_code TEXT NOT NULL, priority INTEGER NOT NULL DEFAULT 50,
      qty INTEGER NOT NULL, qty_ok INTEGER NOT NULL DEFAULT 0, qty_nok INTEGER NOT NULL DEFAULT 0,
      setup_min REAL NOT NULL, cycle_min REAL NOT NULL, actual_min REAL NOT NULL DEFAULT 0,
      steel_lead_days INTEGER NOT NULL DEFAULT 5, coop_days INTEGER NOT NULL DEFAULT 0,
      steel_ordered INTEGER NOT NULL DEFAULT 0, qc_verified INTEGER NOT NULL DEFAULT 0,
      wz_issued INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'queued', created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS active_timers (
      terminal_id TEXT PRIMARY KEY, wo_id TEXT NOT NULL, operator_code TEXT NOT NULL,
      machine_code TEXT NOT NULL, operation_num INTEGER NOT NULL, activity TEXT NOT NULL, started_at_ms INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS time_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, wo_id TEXT NOT NULL, operator_code TEXT NOT NULL,
      machine_code TEXT NOT NULL, operation_num INTEGER NOT NULL, activity TEXT NOT NULL,
      duration_min REAL NOT NULL, source TEXT NOT NULL DEFAULT 'online', created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS pipeline_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT, stream_topic TEXT NOT NULL, ref_code TEXT NOT NULL,
      payload_summary TEXT NOT NULL, latency_ms INTEGER NOT NULL, created_at TEXT NOT NULL
    )`),
  ])

  const seededRow = await db.prepare("SELECT val FROM system_meta WHERE key = 'seeded_v3'").first<{ val: string }>()
  if (!seededRow || forceReseed) {
    const stmts: D1PreparedStatement[] = [
      db.prepare("INSERT OR REPLACE INTO system_meta (key, val) VALUES ('seeded_v3', '1')"),
      db
        .prepare("INSERT OR IGNORE INTO system_meta (key, val) VALUES ('shop_config', ?)")
        .bind(JSON.stringify(DEFAULT_SHOP_CONFIG)),
    ]

    for (const s of INITIAL_SAMPLE_DOCS) {
      stmts.push(
        db
          .prepare(
            `INSERT OR REPLACE INTO intake_documents (id, label, pdf_name, sheet_name, static_url, is_sample, parsed_json, created_at)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
          )
          .bind(s.id, s.label, s.pdf_name, s.sheet_name, s.static_url, JSON.stringify(s.parsed), '2026-11-25T07:00:00Z'),
      )
    }

    const catCount = await db.prepare('SELECT COUNT(*) AS cnt FROM historical_parts').first<{ cnt: number }>()
    if (!catCount || Number(catCount.cnt) === 0 || forceReseed) {
      stmts.push(
        db.prepare(`INSERT OR REPLACE INTO historical_parts VALUES
          ('CAT-4102', 'TUBE-12x1.5-980', 'ACCT-104', '1.4571', 'tube_cnc', 'Ro 12x1.5 L=980mm', 0.391, 45, 55, 2.8, 3.6, 6.8, 56.20, '[1.0, 0.0, 0.15, 0.2, 0.12, 0.748, 1.346, 0.63]'),
          ('CAT-4188', 'TUBE-16x2.0-620', 'ACCT-104', '1.4541', 'tube_cnc', 'Ro 16x2.0 L=620mm', 0.435, 40, 60, 2.6, 3.4, 6.2, 48.90, '[1.0, 0.0, 0.15, 0.2, 0.16, 0.698, 1.346, 0.55]'),
          ('CAT-7510', 'FRAME-S355-18M', 'ACCT-208', 'S355', 'welded_frame', '50x50x3 L=18400mm + RAL', 81.400, 90, 120, 0.0, 82.0, 80.0, 1285.00, '[0.0, 1.0, 0.25, 0.0, 1.40, 1.066, 0.700, 1.18]'),
          ('CAT-3014', 'MANIFOLD-6082-60', 'ACCT-312', '6082', 'milled_block', '60x50x45mm 5-Axis', 0.335, 50, 75, 0.0, 11.4, 12.0, 74.50, '[0.0, 0.0, 1.0, 0.0, 0.60, 0.444, 0.400, 1.24]'),
          ('CAT-9022', 'SPINDLE-42CR-40', 'ACCT-419', '42CrMo4', 'turned_shaft', 'Ø40x240mm 54HRC', 2.120, 45, 50, 9.2, 3.5, 13.0, 96.40, '[0.0, 0.0, 0.15, 1.0, 0.40, 0.595, 1.029, 1.10]'),
          ('CAT-2205', 'BUSH-304-24x18', 'ACCT-312', '1.4301', 'turned_bush', 'Ø24x18mm H7', 0.052, 25, 35, 3.8, 0.0, 3.5, 18.40, '[0.0, 0.0, 0.0, 1.0, 0.24, 0.314, 1.207, 0.48]'),
          ('CAT-5510', 'PIN-C45-10x32', 'ACCT-502', 'C45', 'turned_pin', 'Ø10x32mm h8', 0.019, 20, 25, 0.8, 0.0, 1.0, 4.90, '[0.0, 0.0, 0.0, 1.0, 0.10, 0.376, 0.700, 0.32]'),
          ('CAT-6140', 'PLATE-S355-180', 'ACCT-208', 'S355', 'milled_block', '180x140x12mm M10', 2.210, 35, 40, 0.0, 6.8, 7.0, 38.60, '[0.0, 0.0, 1.0, 0.0, 1.50, 0.564, 0.700, 0.63]')`),
      )
    }

    const machCount = await db.prepare('SELECT COUNT(*) AS cnt FROM machines').first<{ cnt: number }>()
    if (!machCount || Number(machCount.cnt) === 0 || forceReseed) {
      stmts.push(
        db.prepare(`INSERT OR REPLACE INTO machines VALUES
          ('L1', 'lathe', 'CNC Turn-Mill L1', 'C/Y Ø320', 1),
          ('L2', 'lathe', 'CNC Lathe L2', '2-Ax Ø250', 1),
          ('M1', 'mill', 'VMC Mill M1', '3-Ax 1600x700', 1),
          ('M2', 'mill', '5-Axis Center M2', '5-Ax Ø650', 1),
          ('M3', 'mill', 'VMC Mill M3', '4-Ax 1000x550', 1),
          ('M4', 'mill', 'VMC Mill M4', '3-Ax 1000x550', 1),
          ('M5', 'mill', 'High-Speed Mill M5', '3-Ax 800x500', 1),
          ('M6', 'mill', 'Horizontal Mill M6', '4-Ax Pallet', 1),
          ('M7', 'mill', 'VMC Mill M7', '3-Ax 1200x600', 0)`),
      )
    }

    const woCount = await db.prepare('SELECT COUNT(*) AS cnt FROM work_orders').first<{ cnt: number }>()
    if (!woCount || Number(woCount.cnt) === 0 || forceReseed) {
      stmts.push(
        db.prepare(`INSERT OR REPLACE INTO work_orders VALUES
          ('WO-4410', 'DWG-4410-TUBE', 'ACCT-104', '1.4571', 'mill', 'M2', 10, 40, 19, 1, 45, 7.2, 91.0, 5, 0, 0, 0, 0, 'running', '2026-11-25T07:15:00Z'),
          ('WO-7820', 'DWG-7820-FRAME', 'ACCT-208', 'S355', 'mill', 'M1', 20, 6, 0, 0, 95, 86.0, 0.0, 8, 5, 0, 0, 0, 'queued', '2026-11-25T08:40:00Z'),
          ('WO-9150', 'DWG-9150-SHAFT', 'ACCT-419', '42CrMo4', 'lathe', 'L1', 30, 35, 0, 0, 45, 12.4, 0.0, 6, 4, 1, 0, 0, 'queued', '2026-11-25T09:10:00Z'),
          ('WO-3090', 'DWG-3090-BLOCK', 'ACCT-312', '6082', 'mill', 'M2', 40, 50, 0, 0, 55, 11.8, 0.0, 3, 3, 1, 0, 0, 'queued', '2026-11-25T10:05:00Z'),
          ('WO-6140', 'PLATE-S355-180', 'ACCT-208', 'S355', 'mill', 'M3', 50, 80, 0, 0, 35, 6.8, 0.0, 4, 0, 1, 0, 0, 'queued', '2026-11-25T11:20:00Z'),
          ('WO-2205', 'BUSH-304-24x18', 'ACCT-312', '1.4301', 'lathe', 'L2', 60, 120, 120, 0, 25, 3.8, 476.0, 4, 0, 1, 1, 1, 'completed', '2026-11-24T14:20:00Z')`),
      )
    }

    await db.batch(stmts)
  }
}

export async function getShopRatesConfig(db: D1Database): Promise<ShopRatesConfig> {
  const row = await db.prepare("SELECT val FROM system_meta WHERE key = 'shop_config'").first<{ val: string }>()
  if (!row) return DEFAULT_SHOP_CONFIG
  try {
    return { ...DEFAULT_SHOP_CONFIG, ...(JSON.parse(row.val) as Partial<ShopRatesConfig>) }
  } catch {
    return DEFAULT_SHOP_CONFIG
  }
}

export async function notifyCrmWebhook(db: D1Database, eventType: string, payload: Record<string, unknown>) {
  const cfg = await getShopRatesConfig(db)
  if (!cfg.crmWebhookUrl || !cfg.crmWebhookUrl.startsWith('http')) return { sent: false }
  try {
    const resp = await fetch(cfg.crmWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: eventType,
        timestamp: new Date().toISOString(),
        data: payload,
      }),
      signal: AbortSignal.timeout(4000),
    })
    return { sent: true, status: resp.status }
  } catch {
    return { sent: false, status: 0 }
  }
}

// ---------------------------------------------------------------------------
// PDF Binary Chunk Storage Helpers (Supports Multi-MB Uploaded PDFs in D1)
// ---------------------------------------------------------------------------
async function savePdfChunks(db: D1Database, docId: string, pdfBase64: string) {
  await db.prepare('DELETE FROM intake_pdf_chunks WHERE doc_id = ?').bind(docId).run()
  const chunkSize = 450_000
  const stmts: D1PreparedStatement[] = []
  let idx = 0
  for (let offset = 0; offset < pdfBase64.length; offset += chunkSize) {
    const slice = pdfBase64.slice(offset, offset + chunkSize)
    stmts.push(
      db
        .prepare('INSERT INTO intake_pdf_chunks (doc_id, chunk_idx, b64_data) VALUES (?, ?, ?)')
        .bind(docId, idx++, slice),
    )
  }
  if (stmts.length > 0) {
    await db.batch(stmts)
  }
}

export async function readPdfBytesFromD1(db: D1Database, docId: string): Promise<{ bytes: Uint8Array; filename: string } | null> {
  await ensureDbReady(db)
  const doc = await db
    .prepare('SELECT pdf_name FROM intake_documents WHERE id = ?')
    .bind(docId)
    .first<{ pdf_name: string }>()
  if (!doc) return null

  const { results } = await db
    .prepare('SELECT b64_data FROM intake_pdf_chunks WHERE doc_id = ? ORDER BY chunk_idx ASC')
    .bind(docId)
    .all<{ b64_data: string }>()
  if (!results || results.length === 0) return null

  const fullB64 = results.map((r) => r.b64_data).join('')
  return { bytes: base64ToUint8(fullB64), filename: doc.pdf_name }
}

// ---------------------------------------------------------------------------
// Universal Edge PDF & XLSX Parser (Fault-Tolerant on Any Scanned or Vector PDF)
// ---------------------------------------------------------------------------
export function base64ToUint8(b64: string): Uint8Array {
  const clean = b64.includes(',') ? b64.split(',')[1] : b64
  const bin = atob(clean)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function extractXlsxOrCsvText(bytes: Uint8Array, name: string): Promise<string> {
  if (!name.toLowerCase().endsWith('.xlsx')) {
    return new TextDecoder().decode(bytes)
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const chunks: string[] = []
  let offset = 0
  while (offset + 30 < bytes.length) {
    const sig = view.getUint32(offset, true)
    if (sig !== 0x04034b50) break
    const method = view.getUint16(offset + 8, true)
    const compSize = view.getUint32(offset + 18, true)
    const nameLen = view.getUint16(offset + 26, true)
    const extraLen = view.getUint16(offset + 28, true)
    const entryName = new TextDecoder().decode(bytes.subarray(offset + 30, offset + 30 + nameLen))
    const dataStart = offset + 30 + nameLen + extraLen
    const compSlice = bytes.subarray(dataStart, dataStart + compSize)
    if (entryName.includes('sharedStrings.xml') || entryName.includes('sheet1.xml')) {
      if (method === 0) {
        chunks.push(new TextDecoder().decode(compSlice))
      } else if (method === 8 && typeof DecompressionStream !== 'undefined') {
        try {
          const ds = new DecompressionStream('deflate-raw')
          const writer = ds.writable.getWriter()
          await writer.write(new Uint8Array(compSlice))
          await writer.close()
          const buf = await new Response(ds.readable).arrayBuffer()
          chunks.push(new TextDecoder().decode(buf))
        } catch {
          // ignore
        }
      }
    }
    offset = dataStart + compSize
  }
  return chunks.join(' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

function detectMaterialEdge(text: string) {
  const upper = text.toUpperCase()
  const expMatches = [...upper.matchAll(/(?:MATERIAL|MAT\.?|MATERIAŁ|GATUNEK)\s*[:=]\s*([A-Z0-9.-]+)/g)]
  for (const m of expMatches) {
    for (const [k, meta] of Object.entries(ALLOY_DB)) {
      if (m[1].includes(k)) return { code: k, meta }
    }
  }
  for (const [k, meta] of Object.entries(ALLOY_DB)) {
    const re = new RegExp(`(?<![A-Z0-9])${k.replace('.', '\\.')}(?![A-Z0-9])`)
    if (re.test(upper)) return { code: k, meta }
  }
  return { code: 'S355', meta: ALLOY_DB.S355 }
}

export async function parsePdfUniversal(
  pdfBase64: string,
  fileName: string,
  sheetBase64?: string,
  sheetName?: string,
): Promise<ParsedDrawingResult> {
  // Try local Python 3.12 engine first if running locally
  try {
    const resp = await fetch('http://127.0.0.1:8799/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName, pdfBase64, sheetName, sheetBase64 }),
      signal: AbortSignal.timeout(2500),
    })
    if (resp.ok) {
      return (await resp.json()) as ParsedDrawingResult
    }
  } catch {
    // Run native Cloudflare Edge parser
  }

  const t0 = Date.now()
  let totalPages = 1
  let rawText = ''
  try {
    const pdfBytes = base64ToUint8(pdfBase64)
    const pdf = await getDocumentProxy(pdfBytes)
    const extracted = await extractText(pdf, { mergePages: true })
    totalPages = extracted.totalPages || 1
    rawText = (typeof extracted.text === 'string' ? extracted.text : (extracted.text as string[]).join('\n')).trim()
  } catch {
    // Graceful fallback if encrypted or raster-only scan PDF
    rawText = ''
  }

  const charCount = rawText.length
  const cleanFileStem = fileName.replace(/\.pdf$/i, '').trim()

  const mPart = rawText.match(/(?:DWG\s*NO|PART\s*NO|NR\s*RYS\.?|RYSUNEK)\s*[:=]\s*([A-Z0-9\-_/]+)/i)
  const partNumber = mPart ? mPart[1].trim() : cleanFileStem

  const mAcct = rawText.match(/(?:ACCOUNT|CLIENT|KLIENT|BUYER)\s*[:=]\s*([A-Z0-9\-_]+)/i)
  let customer = mAcct ? mAcct[1].trim() : 'ACCT-NEW'

  const { code: matCode, meta: matMeta } = detectMaterialEdge(`${rawText} ${cleanFileStem}`)
  const { rho, km } = matMeta

  const mMass = rawText.match(/(?:Mass|Masa|Weight|Waga)\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*kg/i)
  const statedMass = mMass ? parseFloat(mMass[1].replace(',', '.')) : null

  const mTol = rawText.match(/(ISO\s*2768\s*-\s*[A-Za-z]+|±\s*0\.\d+\s*mm)/i)
  const tolerance = mTol ? mTol[1] : 'ISO 2768-m'
  const tightTol = /±\s*0\.0[1-5]|ISO\s*2768\s*-\s*f|[Hhkjs][67]\b/.test(rawText)

  const mRa = rawText.match(/Ra\s*(\d+(?:[.,]\d+)?)/i)
  const raVal = mRa ? parseFloat(mRa[1].replace(',', '.')) : 3.2
  const surfaceRa = `Ra ${raVal}`
  const fineRa = raVal <= 1.6

  const threadCount = [...rawText.matchAll(/(?:(\d+)\s*[x×]\s*)?M(\d+(?:\.\d+)?)/g)].reduce(
    (acc, m) => acc + (m[1] ? parseInt(m[1], 10) : 1),
    0,
  )
  const holeCount = [...rawText.matchAll(/(?:(\d+)\s*[x×]\s*)?[Ø⌀](\d+(?:\.\d+)?)/g)].reduce(
    (acc, m) => acc + (m[1] ? parseInt(m[1], 10) : 1),
    0,
  )
  const angleCount = [...rawText.matchAll(/(?:(\d+)\s*[x×]\s*)?(\d+)\s*°/g)].reduce((acc, m) => {
    const deg = parseInt(m[2], 10)
    if (deg === 90 || deg === 180) return acc
    return acc + (m[1] ? parseInt(m[1], 10) : 1)
  }, 0)
  const bendCount = [...rawText.matchAll(/(?:(\d+)\s*[x×]\s*)?R(\d+(?:\.\d+)?)/g)].reduce(
    (acc, m) => acc + (m[1] ? parseInt(m[1], 10) : 1),
    0,
  )

  const hasCoating = /RAL\s*\d{4}|anodiz|oxyda|cynk|powder\s*coat|malowan/i.test(rawText)
  const hasHardening = /\d{2}\s*HRC|hartowan|grind|szlif/i.test(rawText)
  const hasKeyway = /DIN\s*6885|keyway|rowek\s*wpust/i.test(rawText)
  const missingSubDwg = /SUB-DWG\s*REQUIRED|missing\s*drawing|brak\s*rysunku/i.test(rawText)

  const bomProfiles = [
    ...rawText.matchAll(
      /(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)(?:.*?(?:Qty|szt\.?|pcs)\s*[:=]?\s*(\d+)|\s+(\d{1,4})\b)/gi,
    ),
  ]
  const bomPlates = [
    ...rawText.matchAll(
      /Plate\s*(\d+(?:[.,]\d+)?)\s*mm.*?(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?).*?(?:Qty|szt\.?|pcs)\s*[:=]?\s*(\d+)/gi,
    ),
  ]
  const tubeMatch = rawText.match(/(?:Ro|Rura|Tube|PIPE)\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/i)
  const turnedMatch = rawText.match(/(?:Turned\s*envelope\s*[:=]?\s*)?[Ø⌀]\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?/i)
  const blockMatch = rawText.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?/i)
  const sheetThickMatch = rawText.match(/Grubo[śs][ćc]\s*(?:blachy)?\s*[-:=]?\s*(\d+(?:[.,]\d+)?)\s*mm/i)

  // Isolate 2D CAD view callouts (strip titleblock address/postal/RAL/scale/date noise)
  const calloutZone = rawText
    .split(/\bA\s+A[\s\n]+B\s+B\b/)[0]
    .replace(/\b\d{2}-\d{3}\b/g, ' ')
    .replace(/RAL\s*\d{4}/gi, ' ')
    .replace(/\b\d{2}\.\d{2}\.\d{4}\b/g, ' ')
    .replace(/\b\d+\s*:\s*\d+\b/g, ' ')
    .replace(/ul\.\s*\S+\s+\d+/gi, ' ')

  const bendUpMatches = [...calloutZone.matchAll(/W\s+g[óo]r[ęe]\s+(\d+(?:[.,]\d+)?)/gi)].map((m) =>
    parseFloat(m[1].replace(',', '.')),
  )
  const holePairMatches = [...calloutZone.matchAll(/(\d+)\s*[x×]\s*[Ø⌀]?(\d+(?:[.,]\d+)?)/g)]
  const extraHoles = holePairMatches.reduce((acc, m) => acc + parseInt(m[1], 10), 0)
  const holeDias = holePairMatches.map((m) => parseFloat(m[2].replace(',', '.')))
  const totalHoles = Math.max(holeCount, extraHoles)
  const totalBends = Math.max(bendCount, bendUpMatches.length)

  const rawCalloutNums = [
    ...calloutZone.matchAll(/(?<![A-Za-z0-9.,-])(\d{1,4}(?:[.,]\d+)?)(?!\s*°)(?![A-Za-z0-9.,])/g),
  ]
    .map((m) => parseFloat(m[1].replace(',', '.')))
    .filter((n) => n > 0 && n < 4500)

  const warnings: string[] = []
  if (missingSubDwg) {
    warnings.push('BOM references child item marked [SUB-DWG REQUIRED] — verify sub-component geometry.')
  }

  let category = 'milled_general'
  let totalLenMm = 120
  let maxCross = 45
  let volCm3 = 65
  let dimensions = 'Wpisz wymiary (brak w warstwie tekstu PDF)'
  let setupMin = 35
  let progMin = 40
  let latheMin = 0
  let millMin = Number(((3.5 + 0.8 * (totalHoles + threadCount)) / km).toFixed(1))
  let vType = [0, 0, 0.8, 0.2]

  if (bomProfiles.length >= 2) {
    category = 'welded_frame'
    totalLenMm = 0
    volCm3 = 0
    maxCross = 50
    for (const m of bomProfiles) {
      const b = parseFloat(m[1].replace(',', '.'))
      const h = parseFloat(m[2].replace(',', '.'))
      const t = parseFloat(m[3].replace(',', '.'))
      const l = parseFloat(m[4].replace(',', '.'))
      const q = parseInt(m[5] || m[6] || '1', 10)
      maxCross = Math.max(maxCross, b, h)
      const area = b * h - Math.max(0, b - 2 * t) * Math.max(0, h - 2 * t)
      totalLenMm += l * q
      volCm3 += (area * l * q) / 1000
    }
    for (const p of bomPlates) {
      volCm3 +=
        (parseFloat(p[1].replace(',', '.')) *
          parseFloat(p[2].replace(',', '.')) *
          parseFloat(p[3].replace(',', '.')) *
          parseInt(p[4], 10)) /
        1000
    }
    dimensions = `BOM ${bomProfiles.length} profili (${(totalLenMm / 1000).toFixed(2)} m)`
    setupMin = Number((65 + 4 * bomProfiles.length + (hasCoating ? 10 : 0)).toFixed(1))
    progMin = Number((75 + 5 * (bomProfiles.length + bomPlates.length)).toFixed(1))
    latheMin = 0
    millMin = Number(((totalLenMm / 320 + 1.8 * threadCount + 0.9 * totalHoles + 2.5 * angleCount) / km).toFixed(1))
    vType = [0, 1, 0.25, 0]
  } else if (tubeMatch) {
    category = 'tube_cnc'
    const od = parseFloat(tubeMatch[1].replace(',', '.'))
    const wall = parseFloat(tubeMatch[2].replace(',', '.'))
    const mLen = rawText.match(/L\s*=\s*(\d+(?:[.,]\d+)?)/i)
    totalLenMm = mLen ? parseFloat(mLen[1].replace(',', '.')) : 1000
    maxCross = od
    const idMm = Math.max(0, od - 2 * wall)
    const area = (Math.PI / 4) * (od * od - idMm * idMm)
    volCm3 = (area * totalLenMm) / 1000
    dimensions = `Ro ${od}x${wall} L=${totalLenMm} mm`
    setupMin = Number((35 + 2.5 * Math.min(6, totalBends)).toFixed(1))
    progMin = Number((45 + 3 * Math.min(6, totalBends + angleCount)).toFixed(1))
    latheMin = Number(((1.2 + 0.35 * Math.max(1, threadCount)) / km).toFixed(1))
    millMin = Number(((1.4 + 0.35 * totalBends + 0.25 * angleCount + totalLenMm / 1800) / km).toFixed(1))
    vType = [1, 0, 0.15, 0.2]
  } else if (turnedMatch) {
    category = 'turned_shaft'
    const dia = parseFloat(turnedMatch[1].replace(',', '.'))
    totalLenMm = parseFloat(turnedMatch[2].replace(',', '.'))
    maxCross = dia
    const barCm3 = ((Math.PI / 4) * dia * dia * totalLenMm) / 1000
    volCm3 = barCm3 * 0.68
    dimensions = `Ø${dia}x${totalLenMm} mm`
    setupMin = Number((30 + (tightTol ? 10 : 0) + (hasKeyway ? 5 : 0)).toFixed(1))
    progMin = Number((35 + (hasKeyway ? 12 : 0) + (hasHardening ? 8 : 0)).toFixed(1))
    const remCm3 = barCm3 * 0.32
    latheMin = Number(((1.5 + remCm3 / 18 + 0.8 * threadCount + (tightTol ? 2.2 : 0) + (hasHardening ? 2.5 : 0)) / km).toFixed(1))
    millMin = Number((((hasKeyway ? 2.4 : 0) + 0.4 * angleCount) / km).toFixed(1))
    vType = [0, 0, millMin > 0 ? 0.15 : 0, 1]
  } else if (blockMatch) {
    category = 'milled_block'
    const ax = parseFloat(blockMatch[1].replace(',', '.'))
    const bx = parseFloat(blockMatch[2].replace(',', '.'))
    const cx = parseFloat(blockMatch[3].replace(',', '.'))
    const sorted = [ax, bx, cx].sort((a, b) => b - a)
    totalLenMm = sorted[0]
    maxCross = sorted[1]
    const billetCm3 = (ax * bx * cx) / 1000
    volCm3 = billetCm3 * 0.78
    dimensions = `${ax}x${bx}x${cx} mm`
    setupMin = Number((35 + (angleCount > 0 ? 15 : 0) + (tightTol ? 5 : 0)).toFixed(1))
    progMin = Number((40 + 6 * angleCount + 3 * threadCount + (tightTol ? 10 : 0)).toFixed(1))
    latheMin = 0
    millMin = Number(
      ((2.5 + (billetCm3 * 0.35) / 14 + 1.4 * totalHoles + 1.1 * threadCount + 2.2 * angleCount + (tightTol ? 2 : 0)) / km).toFixed(1),
    )
    vType = [0, 0, 1, 0]
  } else if (sheetThickMatch) {
    // SolidWorks 2D Sheet Metal drawing (e.g. "Grubość blachy - 5 mm", scattered X/Y callouts, bends "W górę 110")
    category = 'sheet_metal_cnc'
    const th = parseFloat(sheetThickMatch[1].replace(',', '.'))
    const cands = Array.from(
      new Set(rawCalloutNums.filter((n) => n > th + 5 && !bendUpMatches.includes(n) && !holeDias.includes(n))),
    ).sort((a, b) => b - a)
    const lenMm = cands[0] ?? 120
    const widMm = cands[1] ?? Math.round(lenMm * 0.65)
    totalLenMm = lenMm
    maxCross = widMm
    volCm3 = (lenMm * widMm * th * 0.82) / 1000
    const featNotes: string[] = []
    if (bendUpMatches.length > 0) featNotes.push(`${bendUpMatches.length}× gięcie`)
    if (totalHoles > 0) featNotes.push(`${totalHoles}× otw.`)
    dimensions = `Blacha #${th} · ${lenMm}×${widMm} mm${featNotes.length ? ` (${featNotes.join(', ')})` : ''}`
    setupMin = Number((25 + 5 * bendUpMatches.length).toFixed(1))
    progMin = Number((25 + 4 * bendUpMatches.length + 2 * totalHoles).toFixed(1))
    latheMin = 0
    millMin = Number(((1.8 + (lenMm + widMm) / 140 + 0.6 * totalHoles + 0.9 * bendUpMatches.length) / km).toFixed(1))
    vType = [0, 0, 1, 0]
  } else {
    // SolidWorks / Inventor 2D scattered callout dimensions (profiles, plates, brackets)
    const profFn = cleanFileStem.match(/(\d{2,3})\s*[x×]\s*(\d{2,3})/)
    const walls = rawCalloutNums.filter((n) => [2, 2.5, 3, 4, 5, 6, 8, 10].includes(n))
    const bigs = Array.from(new Set(rawCalloutNums.filter((n) => n >= 15))).sort((a, b) => b - a)

    if (profFn && bigs.length > 0) {
      category = 'profile_cnc'
      const b = parseFloat(profFn[1])
      const h = parseFloat(profFn[2])
      const t = walls.length > 0 ? Math.min(...walls) : 3
      const l = bigs[0]
      totalLenMm = l
      maxCross = Math.max(b, h)
      const area = b * h - Math.max(0, b - 2 * t) * Math.max(0, h - 2 * t)
      volCm3 = (area * l) / 1000
      dimensions = `Profil ${b}×${h}×${t} L=${l} mm`
      setupMin = 30
      progMin = 35
      latheMin = 0
      millMin = Number(((2.0 + l / 220 + 1.2 * angleCount + 0.7 * totalHoles) / km).toFixed(1))
      vType = [0.4, 0.4, 0.4, 0]
    } else if (bigs.length >= 2) {
      category = 'milled_plate'
      const l = bigs[0]
      const w = bigs[1]
      const th = walls.length > 0 ? Math.min(...walls) : bigs[2] ? Math.min(30, bigs[2]) : 5
      totalLenMm = l
      maxCross = w
      volCm3 = (l * w * th * 0.8) / 1000
      dimensions = `${l}×${w}×${th} mm`
      setupMin = 30
      progMin = 35
      latheMin = 0
      millMin = Number(((2.2 + (l * w) / 4500 + 0.8 * totalHoles + 1.0 * angleCount) / km).toFixed(1))
      vType = [0, 0, 1, 0]
    } else {
      warnings.push('Rysunek nie zawiera wymiarów tekstowych (skan lub sam rzut) — wpisz wymiary ręcznie poniżej.')
    }
  }

  const calcMassKg = Number(Math.max(0.02, (volCm3 * rho) / 1000).toFixed(3))
  const massKg = statedMass ?? calcMassKg
  const materialPln = Number(Math.max(1.5, massKg * 1.18 * matMeta.pln_kg).toFixed(2))
  const coopDays = hasCoating || hasHardening ? 5 : 0
  const steelLeadDays = matMeta.lead_d + (category === 'welded_frame' ? 3 : 0)

  const discrepancies: SpecDiscrepancy[] = []
  let tiers = [1, 5, 10, 25, 50, 100]
  let freeIssue = false

  if (sheetBase64 && sheetName) {
    const flatSheet = await extractXlsxOrCsvText(base64ToUint8(sheetBase64), sheetName)
    if (/free[\s-]?issue|powierzony|customer[\s-]?supplied/i.test(flatSheet)) freeIssue = true
    const acctM = flatSheet.toUpperCase().match(/(ACCT-\d{3,5})/)
    if (acctM && customer === 'ACCT-NEW') customer = acctM[1]

    const hasSheetMat = Object.keys(ALLOY_DB).some((k) => flatSheet.toUpperCase().includes(k))
    if (hasSheetMat) {
      const { code: rfqMat } = detectMaterialEdge(flatSheet)
      if (rfqMat !== matCode) {
        discrepancies.push({
          field: 'Material Grade',
          pdf_value: matCode,
          rfq_value: rfqMat,
          delta: `PDF specifies ${matCode} vs RFQ ${rfqMat}`,
        })
      }
    }
    const mTubeL = flatSheet.match(/(?:RO|RURA|TUBE)\s*\d+(?:\.\d+)?\s*[x×]\s*\d+(?:\.\d+)?\s*[x×]\s*(\d+(?:\.\d+)?)/i)
    const mGenL = flatSheet.match(/L\s*=\s*(\d+(?:\.\d+)?)/i)
    const rfqLen = mTubeL ? parseFloat(mTubeL[1]) : mGenL ? parseFloat(mGenL[1]) : null
    if (rfqLen !== null && Math.abs(rfqLen - totalLenMm) >= 0.5) {
      const diff = rfqLen - totalLenMm
      discrepancies.push({
        field: 'Cut Length (mm)',
        pdf_value: `${totalLenMm} mm`,
        rfq_value: `${rfqLen} mm`,
        delta: `${diff >= 0 ? '+' : ''}${diff.toFixed(1)} mm`,
      })
    }
    const standaloneNums = [...flatSheet.matchAll(/(?<![.\d-])(\d{1,4})(?![.\d-])/g)]
      .map((m) => parseInt(m[1], 10))
      .filter((n) => [1, 2, 5, 10, 15, 20, 25, 30, 50, 100, 200, 250, 500, 1000].includes(n))
    const uniq = Array.from(new Set(standaloneNums)).sort((a, b) => a - b)
    if (uniq.length >= 4) tiers = uniq
  }

  const normCross = Number(Math.min(1.5, maxCross / 100).toFixed(3))
  const normLen = Number(Math.min(1.5, Math.log10(Math.max(10, totalLenMm)) / 4).toFixed(3))
  const machDiff = Number(Math.min(1.5, 0.7 / km).toFixed(3))
  const featComp = Number(
    Math.min(
      1.5,
      0.15 +
        0.06 * Math.min(10, holeCount + threadCount) +
        0.1 * Math.min(6, angleCount + bendCount) +
        (tightTol ? 0.25 : 0) +
        (fineRa ? 0.2 : 0) +
        (hasCoating || hasHardening ? 0.25 : 0),
    ).toFixed(3),
  )

  return {
    engine: 'cloudflare-edge-unpdf-physics',
    filename: fileName,
    pages: totalPages,
    extracted_chars: charCount,
    raw_excerpt: rawText.slice(0, 650),
    part_number: partNumber,
    customer,
    material: matCode,
    material_family: matMeta.family,
    density_g_cm3: rho,
    machinability_k: km,
    category,
    dimensions,
    mass_kg: massKg,
    calc_mass_kg: calcMassKg,
    volume_cm3: Number(volCm3.toFixed(2)),
    tolerance,
    surface_ra: surfaceRa,
    features: {
      holes: holeCount,
      threads: threadCount,
      angles_miters: angleCount,
      bends_radii: bendCount,
      tight_tolerance: tightTol,
      fine_ra: fineRa,
      coating_or_heat: hasCoating || hasHardening,
      missing_sub_dwg: missingSubDwg,
    },
    defaults: {
      setup_min: setupMin,
      prog_min: progMin,
      lathe_min: latheMin,
      mill_min: millMin,
      material_pln: materialPln,
      free_issue: freeIssue,
      tiers,
      steel_lead_days: steelLeadDays,
      coop_days: coopDays,
    },
    discrepancies,
    warnings,
    vec: [vType[0], vType[1], vType[2], vType[3], normCross, normLen, machDiff, featComp],
    latency_ms: Math.max(1, Date.now() - t0),
  }
}

export function edgeSolveSchedule(
  params: ScheduleParams,
  dbMachines: MachineRow[],
  orders: WorkOrderRow[],
): Omit<ScheduleResult, 'db_machines'> {
  const t0 = Date.now()
  const effDayMin = Number((params.shifts * params.shift_min * (params.oee_pct / 100)).toFixed(1))
  const availOps = Math.max(1, params.operators_per_shift - params.absent_ops)
  const dailyOpPoolMin = Number((availOps * params.shifts * params.shift_min).toFixed(1))

  const lathePool: { id: string; type: string; label: string; online: boolean; cursor_min: number }[] = []
  const dbLathes = dbMachines.filter((m) => m.machine_type === 'lathe').slice(0, params.lathes)
  for (const m of dbLathes) {
    lathePool.push({ id: m.id, type: 'lathe', label: m.label, online: Boolean(m.online), cursor_min: 0 })
  }
  for (let i = dbLathes.length + 1; i <= params.lathes; i++) {
    lathePool.push({ id: `L${i}`, type: 'lathe', label: `CNC Lathe L${i}`, online: true, cursor_min: 0 })
  }

  const millPool: { id: string; type: string; label: string; online: boolean; cursor_min: number }[] = []
  const dbMills = dbMachines.filter((m) => m.machine_type === 'mill').slice(0, params.mills)
  for (const m of dbMills) {
    millPool.push({ id: m.id, type: 'mill', label: m.label, online: Boolean(m.online), cursor_min: 0 })
  }
  for (let i = dbMills.length + 1; i <= params.mills; i++) {
    millPool.push({ id: `M${i}`, type: 'mill', label: `VMC Mill M${i}`, online: true, cursor_min: 0 })
  }

  const extraPool = dbMachines
    .filter((m) => m.machine_type !== 'lathe' && m.machine_type !== 'mill')
    .map((m) => ({
      id: m.id,
      type: m.machine_type,
      label: m.label,
      online: Boolean(m.online),
      cursor_min: 0,
    }))

  const allMachines = [...lathePool, ...millPool, ...extraPool]
  const sortedOrders = [...orders].sort((a, b) => {
    const ra = a.status === 'running' ? 0 : 1
    const rb = b.status === 'running' ? 0 : 1
    if (ra !== rb) return ra - rb
    return a.priority - b.priority
  })

  let rawOpMin = 0
  let rawSpindleMin = 0
  for (const wo of sortedOrders) {
    if (wo.status === 'completed') continue
    const remQty = Math.max(0, wo.qty - wo.qty_ok)
    const setupRem = wo.qty_ok > 0 ? 0 : wo.setup_min
    const runM = setupRem + remQty * wo.cycle_min
    const ratio = wo.cycle_min <= params.t_1to1 ? 1.0 : wo.cycle_min < params.t_1to2 ? 0.5 : 0.33
    rawSpindleMin += runM
    rawOpMin += runM * ratio
  }

  const onlineCount = Math.max(1, allMachines.filter((m) => m.online).length)
  const minSpindleDays = Math.max(1, rawSpindleMin / Math.max(1, onlineCount * effDayMin))
  const minOpDays = rawOpMin / Math.max(1, dailyOpPoolMin)
  const opStretch = Number(Math.max(1, minOpDays / minSpindleDays).toFixed(3))

  const ganttBlocks: GanttBlock[] = []
  const scheduledOrders: ScheduledWorkOrder[] = []

  for (const wo of sortedOrders) {
    const typeMatches = allMachines.filter((m) => m.type === wo.machine_type)
    const basePool = typeMatches.length > 0 ? typeMatches : millPool
    const onlinePool = basePool.filter((m) => m.online)
    const pool = onlinePool.length > 0 ? onlinePool : basePool

    const opRatio = wo.cycle_min <= params.t_1to1 ? 1.0 : wo.cycle_min < params.t_1to2 ? 0.5 : 0.33
    const ratioLabel = wo.cycle_min <= params.t_1to1 ? '1:1' : wo.cycle_min < params.t_1to2 ? '1:2' : '1:3'

    if (wo.status === 'completed') {
      scheduledOrders.push({
        ...wo,
        assigned_machine: wo.machine_code,
        rem_qty: 0,
        spindle_min: 0,
        effective_min: 0,
        op_min: 0,
        op_ratio: opRatio,
        ratio_label: ratioLabel,
        start_day: 0,
        end_day: 0,
        ship_day: 0,
        po_deadline_day: 0,
        po_urgent: false,
      })
      continue
    }

    const remQty = Math.max(0, wo.qty - wo.qty_ok)
    const setupRem = wo.qty_ok > 0 ? 0 : wo.setup_min
    const spindleMin = Number((setupRem + remQty * wo.cycle_min).toFixed(1))
    const effectiveMin = Number((spindleMin * (1 + (opStretch - 1) * opRatio)).toFixed(1))
    const opMin = Number((spindleMin * opRatio).toFixed(1))

    const sortedPool = [...pool].sort((a, b) => {
      if (a.cursor_min !== b.cursor_min) return a.cursor_min - b.cursor_min
      const pa = a.id === wo.machine_code ? 0 : 1
      const pb = b.id === wo.machine_code ? 0 : 1
      return pa - pb
    })
    const bestM = sortedPool[0]
    const startMin = Number(bestM.cursor_min.toFixed(1))
    const endMin = Number((startMin + effectiveMin).toFixed(1))
    bestM.cursor_min = endMin

    const startDay = Number((startMin / effDayMin).toFixed(2))
    const endDay = Number((endMin / effDayMin).toFixed(2))
    const coopTotal = wo.coop_days > 0 ? wo.coop_days + params.coop_buffer_days : 0
    const shipDay = Math.max(1, Math.ceil(endDay) + coopTotal)
    const poDeadlineDay = Math.floor(startDay) - (wo.steel_lead_days + params.lead_buffer_days)
    const poUrgent = !wo.steel_ordered && poDeadlineDay <= 1

    ganttBlocks.push({
      wo_id: wo.id,
      part_number: wo.part_number,
      machine_code: bestM.id,
      machine_type: wo.machine_type,
      start_min: startMin,
      end_min: endMin,
      duration_min: effectiveMin,
      start_day: startDay,
      end_day: endDay,
      ratio_label: ratioLabel,
      status: wo.status,
    })

    scheduledOrders.push({
      ...wo,
      assigned_machine: bestM.id,
      rem_qty: remQty,
      spindle_min: spindleMin,
      effective_min: effectiveMin,
      op_min: opMin,
      op_ratio: opRatio,
      ratio_label: ratioLabel,
      start_day: startDay,
      end_day: endDay,
      ship_day: shipDay,
      po_deadline_day: poDeadlineDay,
      po_urgent: poUrgent,
    })
  }

  const maxCursorMin = Math.max(...allMachines.map((m) => m.cursor_min), effDayMin)
  const horizonDays = Math.max(1, Math.ceil(maxCursorMin / effDayMin))
  const horizonCapMin = Number((horizonDays * effDayMin).toFixed(1))

  const machines: MachineScheduleSummary[] = allMachines.map((m) => {
    const utilPct = m.online && horizonCapMin > 0 ? Number(((m.cursor_min / horizonCapMin) * 100).toFixed(1)) : 0
    return {
      id: m.id,
      type: m.type,
      label: m.label,
      online: m.online,
      booked_min: Number(m.cursor_min.toFixed(1)),
      capacity_min: m.online ? horizonCapMin : 0,
      util_pct: Math.min(100, utilPct),
      blocks: ganttBlocks.filter((b) => b.machine_code === m.id),
    }
  })

  const opLoadPct = Number(((rawOpMin / Math.max(1, horizonDays * dailyOpPoolMin)) * 100).toFixed(1))

  return {
    engine: 'cloudflare-edge-discrete-solver',
    eff_day_min: effDayMin,
    avail_ops: availOps,
    daily_op_pool_min: dailyOpPoolMin,
    op_stretch: opStretch,
    op_load_pct: opLoadPct,
    horizon_days: horizonDays,
    horizon_cap_min: horizonCapMin,
    total_spindle_min: Number(rawSpindleMin.toFixed(1)),
    total_op_min: Number(rawOpMin.toFixed(1)),
    machines,
    work_orders: scheduledOrders,
    gantt_blocks: ganttBlocks,
    latency_ms: Math.max(1, Date.now() - t0),
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length)
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  if (na === 0 || nb === 0) return 0
  return dot / (Math.sqrt(na) * Math.sqrt(nb))
}

export async function queryD1SimilarParts(db: D1Database, vec?: number[]) {
  const { results } = await db
    .prepare(
      'SELECT id, part_number, customer, material, category, dimensions, mass_kg, setup_min, prog_min, lathe_min, mill_min, quoted_cnc_min, unit_price_pln, vec_json FROM historical_parts',
    )
    .all<{
      id: string
      part_number: string
      customer: string
      material: string
      category: string
      dimensions: string
      mass_kg: number
      setup_min: number
      prog_min: number
      lathe_min: number
      mill_min: number
      quoted_cnc_min: number
      unit_price_pln: number
      vec_json: string
    }>()

  const targetVec = vec && vec.length > 0 ? vec : [0, 0, 1, 0, 0.5, 0.5, 0.7, 0.5]
  const scored: HistoricalMatch[] = (results || []).map((row) => {
    let rowVec: number[] = []
    try {
      rowVec = JSON.parse(row.vec_json)
    } catch {
      rowVec = [0, 0, 1, 0, 0.5, 0.5, 0.7, 0.5]
    }
    const sim = cosineSimilarity(targetVec, rowVec)
    return {
      id: row.id,
      part_number: row.part_number,
      customer: row.customer,
      material: row.material,
      category: row.category,
      dimensions: row.dimensions,
      mass_kg: row.mass_kg,
      setup_min: row.setup_min,
      prog_min: row.prog_min,
      lathe_min: row.lathe_min,
      mill_min: row.mill_min,
      quoted_cnc_min: row.quoted_cnc_min ?? Number((row.lathe_min + row.mill_min).toFixed(1)),
      unit_price_pln: row.unit_price_pln,
      similarity_pct: Number((Math.max(0, Math.min(1, sim)) * 100).toFixed(1)),
    }
  })

  scored.sort((a, b) => b.similarity_pct - a.similarity_pct)
  return {
    matches: scored.slice(0, 8),
    catalog_count: scored.length,
  }
}

export async function listIntakeDocuments(db: D1Database): Promise<IntakeDocumentSummary[]> {
  await ensureDbReady(db)
  const { results } = await db
    .prepare('SELECT id, label, pdf_name, sheet_name, static_url, is_sample, parsed_json, created_at FROM intake_documents ORDER BY created_at DESC')
    .all<{
      id: string
      label: string
      pdf_name: string
      sheet_name: string | null
      static_url: string | null
      is_sample: number
      parsed_json: string
      created_at: string
    }>()

  return (results || []).map((r) => ({
    id: r.id,
    label: r.label,
    pdf_name: r.pdf_name,
    sheet_name: r.sheet_name,
    pdf_view_url: r.static_url || `/api/doc-pdf?id=${encodeURIComponent(r.id)}`,
    is_sample: r.is_sample,
    parsed: JSON.parse(r.parsed_json) as ParsedDrawingResult,
    created_at: r.created_at,
  }))
}

async function buildQuoteWorkspace(db: D1Database, activeId?: string): Promise<QuoteWorkspaceResponse> {
  const docs = await listIntakeDocuments(db)
  const activeDoc = (activeId ? docs.find((d) => d.id === activeId) : docs[0]) ?? docs[0] ?? null
  const { matches, catalog_count } = await queryD1SimilarParts(db, activeDoc?.parsed.vec)
  const shopConfig = await getShopRatesConfig(db)
  return {
    documents: docs,
    activeDoc,
    matches,
    catalog_count,
    shopConfig,
  }
}

// ---------------------------------------------------------------------------
// Server Functions — Page 1: Quote Workspace & Full CRUD
// ---------------------------------------------------------------------------
export const getQuoteWorkspace = createServerFn({ method: 'GET' }).handler(async (): Promise<QuoteWorkspaceResponse> => {
  const db = env.DB
  await ensureDbReady(db)
  return buildQuoteWorkspace(db)
})

export const selectIntakeDocument = createServerFn({ method: 'POST' })
  .validator((input: { docId: string }) => input)
  .handler(async ({ data }): Promise<QuoteWorkspaceResponse> => {
    const db = env.DB
    await ensureDbReady(db)
    return buildQuoteWorkspace(db, data.docId)
  })

export const analyzeIntakeFiles = createServerFn({ method: 'POST' })
  .validator(
    (input: { fileName: string; pdfBase64: string; sheetName?: string; sheetBase64?: string }) => input,
  )
  .handler(async ({ data }): Promise<QuoteWorkspaceResponse> => {
    const db = env.DB
    await ensureDbReady(db)

    const parsed = await parsePdfUniversal(data.pdfBase64, data.fileName, data.sheetBase64, data.sheetName)
    const docId = `DOC-${Date.now().toString(36).toUpperCase()}`
    const shortLabel = data.sheetName
      ? `${parsed.part_number.slice(0, 18)} + XLSX`
      : parsed.part_number.slice(0, 22)

    await db
      .prepare(
        `INSERT INTO intake_documents (id, label, pdf_name, sheet_name, static_url, is_sample, parsed_json, created_at)
         VALUES (?, ?, ?, ?, NULL, 0, ?, ?)`,
      )
      .bind(docId, shortLabel, data.fileName, data.sheetName ?? null, JSON.stringify(parsed), new Date().toISOString())
      .run()

    await savePdfChunks(db, docId, data.pdfBase64)
    await notifyCrmWebhook(db, 'quote.document_uploaded', {
      docId,
      fileName: data.fileName,
      partNumber: parsed.part_number,
      material: parsed.material,
      massKg: parsed.mass_kg,
    })

    return buildQuoteWorkspace(db, docId)
  })

export const updateDocumentSpec = createServerFn({ method: 'POST' })
  .validator(
    (input: {
      docId: string
      partNumber: string
      customer: string
      material: string
      dimensions: string
      massKg: number
      surfaceRa: string
    }) => input,
  )
  .handler(async ({ data }): Promise<QuoteWorkspaceResponse> => {
    const db = env.DB
    await ensureDbReady(db)
    const row = await db
      .prepare('SELECT parsed_json FROM intake_documents WHERE id = ?')
      .bind(data.docId)
      .first<{ parsed_json: string }>()
    if (row) {
      const parsed = JSON.parse(row.parsed_json) as ParsedDrawingResult
      parsed.part_number = data.partNumber.trim() || parsed.part_number
      parsed.customer = data.customer.trim() || parsed.customer
      parsed.material = data.material.trim().toUpperCase() || parsed.material
      parsed.dimensions = data.dimensions.trim() || parsed.dimensions
      parsed.mass_kg = Math.max(0.001, Number(data.massKg) || parsed.mass_kg)
      parsed.surface_ra = data.surfaceRa.trim() || parsed.surface_ra

      await db
        .prepare('UPDATE intake_documents SET label = ?, parsed_json = ? WHERE id = ?')
        .bind(parsed.part_number.slice(0, 22), JSON.stringify(parsed), data.docId)
        .run()
    }
    return buildQuoteWorkspace(db, data.docId)
  })

export const deleteIntakeDocument = createServerFn({ method: 'POST' })
  .validator((input: { docId: string }) => input)
  .handler(async ({ data }): Promise<QuoteWorkspaceResponse> => {
    const db = env.DB
    await ensureDbReady(db)

    if (data.docId === '*') {
      await db.batch([
        db.prepare('DELETE FROM intake_documents'),
        db.prepare('DELETE FROM intake_pdf_chunks'),
      ])
    } else if (data.docId === 'SAMPLES') {
      await db.prepare('DELETE FROM intake_documents WHERE is_sample = 1').run()
    } else {
      await db.batch([
        db.prepare('DELETE FROM intake_documents WHERE id = ?').bind(data.docId),
        db.prepare('DELETE FROM intake_pdf_chunks WHERE doc_id = ?').bind(data.docId),
      ])
    }
    return buildQuoteWorkspace(db)
  })

export const saveShopConfig = createServerFn({ method: 'POST' })
  .validator((input: Partial<ShopRatesConfig>) => input)
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)
    const current = await getShopRatesConfig(db)
    const merged: ShopRatesConfig = { ...current, ...data }
    await db
      .prepare("INSERT OR REPLACE INTO system_meta (key, val) VALUES ('shop_config', ?)")
      .bind(JSON.stringify(merged))
      .run()
    return { ok: true, shopConfig: merged }
  })

export const testCrmWebhookPing = createServerFn({ method: 'POST' })
  .validator((input: { webhookUrl: string }) => input)
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)
    const current = await getShopRatesConfig(db)
    const merged = { ...current, crmWebhookUrl: data.webhookUrl.trim() }
    await db
      .prepare("INSERT OR REPLACE INTO system_meta (key, val) VALUES ('shop_config', ?)")
      .bind(JSON.stringify(merged))
      .run()
    const res = await notifyCrmWebhook(db, 'crm.connection_test', {
      source: 'CNC Flow Engine',
      sampleDealStage: 'Quote Sent',
      sampleQuoteTotalPln: 1582.67,
    })
    return { ok: true, ...res }
  })

export const resetDemoDatabase = createServerFn({ method: 'POST' })
  .validator((input: { mode: 'restore_demo' | 'wipe_all' }) => input)
  .handler(async ({ data }) => {
    const db = env.DB
    if (data.mode === 'wipe_all') {
      await ensureDbReady(db)
      await db.batch([
        db.prepare('DELETE FROM intake_documents'),
        db.prepare('DELETE FROM intake_pdf_chunks'),
        db.prepare('DELETE FROM historical_parts'),
        db.prepare('DELETE FROM work_orders'),
        db.prepare('DELETE FROM time_events'),
      ])
      return { ok: true }
    }
    await ensureDbReady(db, true)
    return { ok: true }
  })

export const savePartToCatalog = createServerFn({ method: 'POST' })
  .validator(
    (input: {
      partNumber: string
      customer: string
      material: string
      category: string
      dimensions: string
      massKg: number
      setupMin: number
      progMin: number
      latheMin: number
      millMin: number
      unitPricePln: number
      vec: number[]
    }) => input,
  )
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)

    const cleanId = `CAT-${data.partNumber.replace(/[^A-Z0-9]/gi, '').slice(-6).toUpperCase() || Math.floor(1000 + Math.random() * 9000)}`
    await db
      .prepare(
        `INSERT OR REPLACE INTO historical_parts
        (id, part_number, customer, material, category, dimensions, mass_kg, setup_min, prog_min, lathe_min, mill_min, quoted_cnc_min, unit_price_pln, vec_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        cleanId,
        data.partNumber,
        data.customer,
        data.material,
        data.category,
        data.dimensions,
        data.massKg,
        data.setupMin,
        data.progMin,
        data.latheMin,
        data.millMin,
        Number((data.latheMin + data.millMin).toFixed(1)),
        Number(data.unitPricePln.toFixed(2)),
        JSON.stringify(data.vec),
      )
      .run()

    const { matches, catalog_count } = await queryD1SimilarParts(db, data.vec)
    return { ok: true, id: cleanId, matches, catalog_count }
  })

export const deleteCatalogPart = createServerFn({ method: 'POST' })
  .validator((input: { id: string; vec?: number[] }) => input)
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)
    if (data.id === '*') {
      await db.prepare('DELETE FROM historical_parts').run()
    } else {
      await db.prepare('DELETE FROM historical_parts WHERE id = ?').bind(data.id).run()
    }
    const { matches, catalog_count } = await queryD1SimilarParts(db, data.vec)
    return { ok: true, matches, catalog_count }
  })

export const pushQuoteToProduction = createServerFn({ method: 'POST' })
  .validator(
    (input: {
      partNumber: string
      customer: string
      material: string
      machineType: string
      qty: number
      setupMin: number
      cycleMin: number
      steelLeadDays: number
      coopDays: number
      unitPricePln?: number
    }) => input,
  )
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)

    const maxPrioRow = await db.prepare('SELECT COALESCE(MAX(priority), 0) AS mp FROM work_orders').first<{ mp: number }>()
    const nextPriority = Number(maxPrioRow?.mp ?? 80) + 10
    const woId = `WO-${Math.floor(1000 + Math.random() * 9000)}`
    const matchMach = await db
      .prepare('SELECT id FROM machines WHERE machine_type = ? ORDER BY online DESC, id ASC LIMIT 1')
      .bind(data.machineType)
      .first<{ id: string }>()
    const machineCode = matchMach?.id ?? (data.machineType === 'lathe' ? 'L1' : 'M2')

    await db
      .prepare(
        `INSERT INTO work_orders
        (id, part_number, customer, material, machine_type, machine_code, priority, qty, qty_ok, qty_nok, setup_min, cycle_min, actual_min, steel_lead_days, coop_days, steel_ordered, qc_verified, wz_issued, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 0, ?, ?, 0, 0, 0, 'queued', ?)`,
      )
      .bind(
        woId,
        data.partNumber,
        data.customer,
        data.material,
        data.machineType,
        machineCode,
        nextPriority,
        Math.max(1, Math.round(data.qty)),
        Number(data.setupMin.toFixed(1)),
        Number(Math.max(0.2, data.cycleMin).toFixed(1)),
        data.steelLeadDays,
        data.coopDays,
        new Date().toISOString(),
      )
      .run()

    await notifyCrmWebhook(db, 'production.work_order_created', {
      woId,
      partNumber: data.partNumber,
      customer: data.customer,
      qty: data.qty,
      unitPricePln: data.unitPricePln ?? null,
      crmStage: 'In Production',
    })

    return { ok: true, woId }
  })

// ---------------------------------------------------------------------------
// Server Functions — Page 2: Production & Finite Capacity Solver
// ---------------------------------------------------------------------------
export const runProductionSchedule = createServerFn({ method: 'POST' })
  .validator((input: ScheduleParams) => input)
  .handler(async ({ data: params }): Promise<ScheduleResult> => {
    const db = env.DB
    await ensureDbReady(db)

    const [machRes, woRes] = await Promise.all([
      db.prepare('SELECT id, machine_type, label, axes, online FROM machines ORDER BY id ASC').all<MachineRow>(),
      db.prepare('SELECT * FROM work_orders ORDER BY priority ASC, created_at ASC').all<WorkOrderRow>(),
    ])

    const dbMachines = machRes.results || []
    const workOrders = woRes.results || []

    const hasExtraTypes = dbMachines.some((m) => m.machine_type !== 'lathe' && m.machine_type !== 'mill')
    let solved: Omit<ScheduleResult, 'db_machines'> | null = null
    if (!hasExtraTypes) {
      try {
        const resp = await fetch('http://127.0.0.1:8799/schedule', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ params, machines: dbMachines, work_orders: workOrders }),
          signal: AbortSignal.timeout(2500),
        })
        if (resp.ok) {
          solved = (await resp.json()) as Omit<ScheduleResult, 'db_machines'>
        }
      } catch {
        // Edge discrete solver
      }
    }

    if (!solved) {
      solved = edgeSolveSchedule(params, dbMachines, workOrders)
    }

    return {
      ...solved,
      db_machines: dbMachines,
    }
  })

export const mutateWorkOrder = createServerFn({ method: 'POST' })
  .validator(
    (
      input:
        | {
            action: 'create'
            partNumber: string
            customer: string
            material: string
            machineType: string
            qty: number
            setupMin: number
            cycleMin: number
            steelLeadDays: number
            coopDays: number
          }
        | {
            action: 'update'
            woId: string
            qty: number
            cycleMin: number
            setupMin?: number
          }
        | { action: 'toggle_po'; woId: string }
        | { action: 'reorder'; woId: string; direction: 'up' | 'down' }
        | { action: 'delete'; woId: string },
    ) => input,
  )
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)

    if (data.action === 'create') {
      const maxP = await db.prepare('SELECT COALESCE(MAX(priority), 0) AS mp FROM work_orders').first<{ mp: number }>()
      const woId = `WO-${Math.floor(1000 + Math.random() * 9000)}`
      const matchMach = await db
        .prepare('SELECT id FROM machines WHERE machine_type = ? ORDER BY online DESC, id ASC LIMIT 1')
        .bind(data.machineType)
        .first<{ id: string }>()
      await db
        .prepare(
          `INSERT INTO work_orders
          (id, part_number, customer, material, machine_type, machine_code, priority, qty, qty_ok, qty_nok, setup_min, cycle_min, actual_min, steel_lead_days, coop_days, steel_ordered, qc_verified, wz_issued, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 0, ?, ?, 0, 0, 0, 'queued', ?)`,
        )
        .bind(
          woId,
          data.partNumber.trim() || 'DWG-CUSTOM',
          data.customer.trim() || 'ACCT-104',
          data.material.trim() || 'S355',
          data.machineType,
          matchMach?.id ?? (data.machineType === 'lathe' ? 'L1' : 'M1'),
          Number(maxP?.mp ?? 80) + 10,
          Math.max(1, Math.round(data.qty)),
          Math.max(5, Number(data.setupMin)),
          Math.max(0.2, Number(data.cycleMin)),
          Math.max(1, Math.round(data.steelLeadDays)),
          Math.max(0, Math.round(data.coopDays)),
          new Date().toISOString(),
        )
        .run()
      return { ok: true, woId }
    }

    if (data.action === 'update') {
      await db
        .prepare('UPDATE work_orders SET qty = ?, cycle_min = ?, setup_min = COALESCE(?, setup_min) WHERE id = ?')
        .bind(Math.max(1, Math.round(data.qty)), Math.max(0.2, Number(data.cycleMin)), data.setupMin ?? null, data.woId)
        .run()
      return { ok: true }
    }

    if (data.action === 'toggle_po') {
      await db
        .prepare('UPDATE work_orders SET steel_ordered = CASE WHEN steel_ordered = 1 THEN 0 ELSE 1 END WHERE id = ?')
        .bind(data.woId)
        .run()
      return { ok: true }
    }

    if (data.action === 'reorder') {
      const { results } = await db
        .prepare('SELECT id, priority FROM work_orders ORDER BY priority ASC, created_at ASC')
        .all<{ id: string; priority: number }>()
      const list = results || []
      const idx = list.findIndex((r) => r.id === data.woId)
      const swapIdx = data.direction === 'up' ? idx - 1 : idx + 1
      if (idx >= 0 && swapIdx >= 0 && swapIdx < list.length) {
        const tmp = list[idx]
        list[idx] = list[swapIdx]
        list[swapIdx] = tmp
        await db.batch(
          list.map((item, i) => db.prepare('UPDATE work_orders SET priority = ? WHERE id = ?').bind((i + 1) * 10, item.id)),
        )
      }
      return { ok: true }
    }

    if (data.action === 'delete') {
      if (data.woId === '*') {
        await db.prepare('DELETE FROM work_orders').run()
      } else {
        await db.prepare('DELETE FROM work_orders WHERE id = ?').bind(data.woId).run()
      }
      return { ok: true }
    }

    return { ok: true }
  })

export const toggleMachineStatus = createServerFn({ method: 'POST' })
  .validator((input: { machineId: string }) => input)
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)
    await db
      .prepare('UPDATE machines SET online = CASE WHEN online = 1 THEN 0 ELSE 1 END WHERE id = ?')
      .bind(data.machineId)
      .run()
    return { ok: true }
  })

export const mutateMachine = createServerFn({ method: 'POST' })
  .validator(
    (
      input:
        | { action: 'create'; id: string; machineType: string; label: string; axes: string }
        | { action: 'delete'; id: string },
    ) => input,
  )
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)
    if (data.action === 'create') {
      const cleanId = data.id.trim().toUpperCase() || `C-${Math.floor(10 + Math.random() * 90)}`
      await db
        .prepare('INSERT OR REPLACE INTO machines (id, machine_type, label, axes, online) VALUES (?, ?, ?, ?, 1)')
        .bind(cleanId, data.machineType.trim(), data.label.trim() || cleanId, data.axes.trim() || 'Standard')
        .run()
      return { ok: true, id: cleanId }
    }
    await db.prepare('DELETE FROM machines WHERE id = ?').bind(data.id).run()
    return { ok: true }
  })

// ---------------------------------------------------------------------------
// Server Functions — Page 3: Operator App & Logs
// ---------------------------------------------------------------------------
export async function readMobileSnapshot(db: D1Database) {
  await ensureDbReady(db)
  let timer = await db
    .prepare('SELECT * FROM active_timers WHERE terminal_id = ?')
    .bind('TERM-01')
    .first<ActiveTimerRow>()

  const nowMs = Date.now()
  if (!timer || timer.started_at_ms <= 0 || nowMs - timer.started_at_ms > 12 * 3600 * 1000) {
    const firstWo = await db.prepare('SELECT id, machine_code FROM work_orders ORDER BY priority ASC LIMIT 1').first<{ id: string; machine_code: string }>()
    const initialStart = nowMs - 14 * 60 * 1000 - 22 * 1000
    const woId = firstWo?.id ?? 'WO-NONE'
    const machCode = firstWo?.machine_code ?? 'M1'
    await db
      .prepare(
        `INSERT OR REPLACE INTO active_timers (terminal_id, wo_id, operator_code, machine_code, operation_num, activity, started_at_ms)
         VALUES ('TERM-01', ?, 'OP-01', ?, 1, 'Produkcja', ?)`,
      )
      .bind(woId, machCode, initialStart)
      .run()
    timer = {
      terminal_id: 'TERM-01',
      wo_id: woId,
      operator_code: 'OP-01',
      machine_code: machCode,
      operation_num: 1,
      activity: 'Produkcja',
      started_at_ms: initialStart,
    }
  }

  const [woRes, evRes, machRes] = await Promise.all([
    db.prepare('SELECT * FROM work_orders ORDER BY priority ASC, created_at ASC').all<WorkOrderRow>(),
    db.prepare('SELECT * FROM time_events ORDER BY id DESC LIMIT 30').all<TimeEventRow>(),
    db.prepare('SELECT id, machine_type, label, axes, online FROM machines ORDER BY id ASC').all<MachineRow>(),
  ])

  return {
    server_now_ms: nowMs,
    active_timer: timer,
    work_orders: woRes.results || [],
    time_events: evRes.results || [],
    machines: machRes.results || [],
  }
}

export const getMobileState = createServerFn({ method: 'GET' }).handler(async () => {
  return readMobileSnapshot(env.DB)
})

export const switchMobileTimer = createServerFn({ method: 'POST' })
  .validator(
    (input: {
      woId: string
      operatorCode: string
      machineCode: string
      operationNum: number
      activity: string
    }) => input,
  )
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)
    const nowMs = Date.now()

    const prev = await db
      .prepare('SELECT * FROM active_timers WHERE terminal_id = ?')
      .bind('TERM-01')
      .first<ActiveTimerRow>()

    if (prev && prev.started_at_ms > 0 && prev.wo_id !== 'WO-NONE') {
      const durMin = Number(Math.max(0.2, (nowMs - prev.started_at_ms) / 60000).toFixed(2))
      const hhmm = new Date(nowMs).toTimeString().slice(0, 5)
      await db.batch([
        db
          .prepare(
            'INSERT INTO time_events (wo_id, operator_code, machine_code, operation_num, activity, duration_min, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(prev.wo_id, prev.operator_code, prev.machine_code, prev.operation_num, prev.activity, durMin, 'online', hhmm),
        db.prepare('UPDATE work_orders SET actual_min = ROUND(actual_min + ?, 2) WHERE id = ?').bind(durMin, prev.wo_id),
      ])
    }

    await db.batch([
      db
        .prepare(
          `INSERT OR REPLACE INTO active_timers (terminal_id, wo_id, operator_code, machine_code, operation_num, activity, started_at_ms)
           VALUES ('TERM-01', ?, ?, ?, ?, ?, ?)`,
        )
        .bind(data.woId, data.operatorCode, data.machineCode, data.operationNum, data.activity, nowMs),
      db
        .prepare("UPDATE work_orders SET status = CASE WHEN status = 'completed' THEN 'completed' ELSE 'running' END WHERE id = ?")
        .bind(data.woId),
    ])

    return readMobileSnapshot(db)
  })

export const deleteTimeEvent = createServerFn({ method: 'POST' })
  .validator((input: { id: number | 'ALL' }) => input)
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)
    if (data.id === 'ALL') {
      await db.prepare('DELETE FROM time_events').run()
    } else {
      await db.prepare('DELETE FROM time_events WHERE id = ?').bind(data.id).run()
    }
    return readMobileSnapshot(db)
  })

export const flushOfflineEvents = createServerFn({ method: 'POST' })
  .validator(
    (input: {
      events: {
        woId: string
        operatorCode: string
        machineCode: string
        operationNum: number
        activity: string
        durationMin: number
        createdAt: string
      }[]
      latestTimer?: {
        woId: string
        operatorCode: string
        machineCode: string
        operationNum: number
        activity: string
        startedAtMs: number
      }
    }) => input,
  )
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)

    const stmts: D1PreparedStatement[] = []
    for (const ev of data.events) {
      const dur = Number(Math.max(0.1, ev.durationMin).toFixed(2))
      stmts.push(
        db
          .prepare(
            'INSERT INTO time_events (wo_id, operator_code, machine_code, operation_num, activity, duration_min, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(ev.woId, ev.operatorCode, ev.machineCode, ev.operationNum, ev.activity, dur, 'offline-sync', ev.createdAt),
      )
      stmts.push(db.prepare('UPDATE work_orders SET actual_min = ROUND(actual_min + ?, 2) WHERE id = ?').bind(dur, ev.woId))
    }

    if (data.latestTimer) {
      const lt = data.latestTimer
      stmts.push(
        db
          .prepare(
            `INSERT OR REPLACE INTO active_timers (terminal_id, wo_id, operator_code, machine_code, operation_num, activity, started_at_ms)
             VALUES ('TERM-01', ?, ?, ?, ?, ?, ?)`,
          )
          .bind(lt.woId, lt.operatorCode, lt.machineCode, lt.operationNum, lt.activity, lt.startedAtMs),
      )
    }

    if (stmts.length > 0) {
      await db.batch(stmts)
    }

    return readMobileSnapshot(db)
  })

export const submitMobileQc = createServerFn({ method: 'POST' })
  .validator((input: { woId: string; qtyOk: number; qtyNok: number; operatorCode: string }) => input)
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)
    const nowMs = Date.now()
    const hhmm = new Date(nowMs).toTimeString().slice(0, 5)

    const prev = await db
      .prepare('SELECT * FROM active_timers WHERE terminal_id = ?')
      .bind('TERM-01')
      .first<ActiveTimerRow>()

    if (prev && prev.wo_id === data.woId && prev.started_at_ms > 0) {
      const durMin = Number(Math.max(0.2, (nowMs - prev.started_at_ms) / 60000).toFixed(2))
      await db.batch([
        db
          .prepare(
            'INSERT INTO time_events (wo_id, operator_code, machine_code, operation_num, activity, duration_min, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(prev.wo_id, data.operatorCode, prev.machine_code, prev.operation_num, 'Kontrola jakości + WZ', durMin, 'online', hhmm),
        db.prepare('UPDATE work_orders SET actual_min = ROUND(actual_min + ?, 2) WHERE id = ?').bind(durMin, data.woId),
      ])
    }

    await db
      .prepare(
        "UPDATE work_orders SET qty_ok = ?, qty_nok = ?, qc_verified = 1, wz_issued = 1, status = 'completed' WHERE id = ?",
      )
      .bind(Math.max(0, Math.round(data.qtyOk)), Math.max(0, Math.round(data.qtyNok)), data.woId)
      .run()

    const wzNumber = `WZ/2026/${data.woId.replace('WO-', '')}`
    await notifyCrmWebhook(db, 'shipping.wz_issued', {
      woId: data.woId,
      wzNumber,
      qtyOk: data.qtyOk,
      qtyNok: data.qtyNok,
      crmStage: 'Ready to Invoice / Shipped',
    })

    const snapshot = await readMobileSnapshot(db)
    return { ...snapshot, wz_number: wzNumber }
  })
