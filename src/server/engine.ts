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

export interface BomLineItem {
  id: string
  name: string
  process: 'material' | 'turning' | 'milling' | 'cutting' | 'bending' | 'welding' | 'coating' | 'other'
  qty: number
  unit_min: number
  unit_cost_pln: number
  notes: string
}

export interface ParsedDrawingResult {
  engine: string
  filename: string
  file_format: 'PDF' | 'STEP' | 'DXF' | 'SHEET'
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
  bom_items: BomLineItem[]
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
  pdf_view_url: string | null
  is_preset: number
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
  actual_cnc_min: number | null
  actual_prog_min: number | null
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
  dhlUpTo5Kg: number
  dhlUpTo15Kg: number
  dhlUpTo31Kg: number
  dhlPalletPln: number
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
  rccp: {
    active_orders: number
    lathe_backlog_days: number
    mill_backlog_days: number
    fab_backlog_days: number
    suggested_lead_days: number
  }
}

export interface MachineRow {
  id: string
  machine_type: string
  label: string
  axes: string
  online: number
  run_hours: number
  pm_interval_hours: number
}

export interface MaintenanceAlertRow {
  id: string
  machine_id: string
  operator_code: string
  severity: 'blue' | 'red'
  symptom: string
  pf_window_hours: number
  status: string
  created_at: string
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
  due_days: number
  frozen: number
  steel_ordered: number
  dhl_booked: number
  qc_verified: number
  wz_issued: number
  unit_price_pln: number
  ghl_stage: string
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
  frozen: boolean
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
  dhl_deadline_day: number
  dhl_urgent: boolean
  late_vs_due: boolean
  in_frozen_zone: boolean
}

export interface MachineScheduleSummary {
  id: string
  type: string
  label: string
  axes: string
  online: boolean
  run_hours: number
  pm_interval_hours: number
  pm_due_pct: number
  health_state: 'ok' | 'pf_warning' | 'pm_due' | 'offline'
  open_alerts: MaintenanceAlertRow[]
  booked_min: number
  capacity_min: number
  util_pct: number
  blocks: GanttBlock[]
}

export type DispatchRule = 'manual' | 'edd' | 'bottleneck' | 'spt'

export interface ScheduleParams {
  lathes: number
  mills: number
  shifts: number
  shift_min: number
  operators_per_shift: number
  absent_ops: number
  t_1to1: number
  t_1to2: number
  frozen_days: number
  dispatch_rule: DispatchRule
  lead_buffer_days: number
  coop_buffer_days: number
}

export interface ScheduleResult {
  engine: string
  eff_day_min: number
  lathe_pool_day_min: number
  mill_pool_day_min: number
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
  maintenance_alerts: MaintenanceAlertRow[]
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

export interface MachineOeeRow {
  machine_id: string
  label: string
  online: boolean
  planned_prod_min: number
  unscheduled_idle_min: number
  downtime_min: number
  run_min: number
  availability_pct: number
  performance_pct: number
  quality_pct: number
  oee_pct: number
  teep_pct: number
}

export interface LossParetoRow {
  code: string
  label_pl: string
  label_en: string
  factor: 'Availability' | 'Performance' | 'Quality'
  lost_min: number
  share_pct: number
}

export interface OperatorMonthlyRow {
  operator_code: string
  production_min: number
  setup_min: number
  cam_min: number
  cutting_clean_min: number
  breakdown_min: number
  total_min: number
  qty_ok: number
  qty_nok: number
  quality_pct: number
}

export interface MobileSnapshotResponse {
  server_now_ms: number
  active_timer: ActiveTimerRow
  work_orders: WorkOrderRow[]
  time_events: TimeEventRow[]
  machines: MachineRow[]
  maintenance_alerts: MaintenanceAlertRow[]
  oee: {
    plant_oee_pct: number
    plant_availability_pct: number
    plant_performance_pct: number
    plant_quality_pct: number
    machines: MachineOeeRow[]
    losses_pareto: LossParetoRow[]
    operator_monthly: OperatorMonthlyRow[]
  }
}

// ---------------------------------------------------------------------------
// Metallurgical Table
// ---------------------------------------------------------------------------
const ALLOY_DB: Record<string, { family: string; rho: number; km: number; pln_kg: number; lead_d: number }> = {
  '1.4571': { family: 'stainless', rho: 7.98, km: 0.52, pln_kg: 27.5, lead_d: 7 },
  '316TI': { family: 'stainless', rho: 7.98, km: 0.52, pln_kg: 27.5, lead_d: 7 },
  '1.4541': { family: 'stainless', rho: 7.92, km: 0.54, pln_kg: 25.0, lead_d: 7 },
  '321': { family: 'stainless', rho: 7.92, km: 0.54, pln_kg: 25.0, lead_d: 7 },
  '1.4404': { family: 'stainless', rho: 7.98, km: 0.55, pln_kg: 26.5, lead_d: 7 },
  '1.4301': { family: 'stainless', rho: 7.90, km: 0.58, pln_kg: 21.5, lead_d: 5 },
  '304': { family: 'stainless', rho: 7.90, km: 0.58, pln_kg: 21.5, lead_d: 5 },
  '42CRMO4': { family: 'alloy_steel', rho: 7.85, km: 0.68, pln_kg: 13.8, lead_d: 7 },
  '1.7225': { family: 'alloy_steel', rho: 7.85, km: 0.68, pln_kg: 13.8, lead_d: 7 },
  '16MNCR5': { family: 'alloy_steel', rho: 7.85, km: 0.75, pln_kg: 12.4, lead_d: 7 },
  '1.2379': { family: 'tool_steel', rho: 7.70, km: 0.44, pln_kg: 34.0, lead_d: 8 },
  C45: { family: 'carbon_steel', rho: 7.85, km: 0.95, pln_kg: 8.4, lead_d: 4 },
  S355J2: { family: 'structural', rho: 7.85, km: 1.0, pln_kg: 6.8, lead_d: 5 },
  S355: { family: 'structural', rho: 7.85, km: 1.0, pln_kg: 6.8, lead_d: 5 },
  S235: { family: 'structural', rho: 7.85, km: 1.08, pln_kg: 6.2, lead_d: 4 },
  'AW-6082': { family: 'aluminum', rho: 2.7, km: 1.75, pln_kg: 26.5, lead_d: 4 },
  '6082': { family: 'aluminum', rho: 2.7, km: 1.75, pln_kg: 26.5, lead_d: 4 },
  '6061': { family: 'aluminum', rho: 2.7, km: 1.75, pln_kg: 26.0, lead_d: 4 },
  '7075': { family: 'aluminum', rho: 2.81, km: 1.6, pln_kg: 38.0, lead_d: 5 },
  CUZN39PB3: { family: 'brass', rho: 8.47, km: 2.1, pln_kg: 42.0, lead_d: 5 },
  'POM-C': { family: 'polymer', rho: 1.41, km: 2.4, pln_kg: 32.0, lead_d: 3 },
}

const DEFAULT_SHOP_CONFIG: ShopRatesConfig = {
  setupRate: 170,
  camRate: 190,
  latheRate: 195,
  millRate: 235,
  cuttingRate: 260,
  bendingRate: 195,
  weldingRate: 185,
  dhlUpTo5Kg: 29,
  dhlUpTo15Kg: 42,
  dhlUpTo31Kg: 58,
  dhlPalletPln: 195,
  fxRate: 4.32,
  vatPct: 23,
  scrapPct: 3,
  marginPct: 28,
  crmWebhookUrl: '',
}

const INITIAL_ARCHIVE_DOCS: {
  id: string
  label: string
  pdf_name: string
  sheet_name: string | null
  static_url: string
  parsed: ParsedDrawingResult
}[] = [
  {
    id: 'RYS-4410',
    label: 'RYS-4410-RURA + XLSX',
    pdf_name: 'DWG-4410-TUBE.pdf',
    sheet_name: 'RFQ-4410-SPEC.xlsx',
    static_url: '/samples/DWG-4410-TUBE.pdf',
    parsed: {
      engine: 'ars-cad-parser',
      filename: 'DWG-4410-TUBE.pdf',
      file_format: 'PDF',
      pages: 1,
      extracted_chars: 403,
      raw_excerpt: 'RYS-4410-RURA | Ro 12x1.5 | 1.4571 | L=1059.4 mm',
      part_number: 'RYS-4410-RURA',
      customer: 'KTR-104',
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
        steel_lead_days: 7,
        coop_days: 0,
      },
      bom_items: [],
      discrepancies: [
        {
          field: 'Gatunek materiału',
          pdf_value: '1.4571',
          rfq_value: '1.4541',
          delta: 'Rysunek: 1.4571 vs arkusz zapytania: 1.4541',
        },
        {
          field: 'Długość rozwinięcia (mm)',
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
    id: 'RYS-7820',
    label: 'RYS-7820-RAMA (BOM)',
    pdf_name: 'DWG-7820-FRAME.pdf',
    sheet_name: null,
    static_url: '/samples/DWG-7820-FRAME.pdf',
    parsed: {
      engine: 'ars-cad-parser',
      filename: 'DWG-7820-FRAME.pdf',
      file_format: 'PDF',
      pages: 1,
      extracted_chars: 660,
      raw_excerpt: 'RYS-7820-RAMA | S355 | Złożenie spawane 87.3 kg | Lakiernia RAL 5018',
      part_number: 'RYS-7820-RAMA',
      customer: 'KTR-208',
      material: 'S355',
      material_family: 'structural',
      density_g_cm3: 7.85,
      machinability_k: 1.0,
      category: 'welded_frame',
      dimensions: 'Złożenie BOM: profile 50x50x3 + detale gięte #5 + RAL 5018',
      mass_kg: 87.3,
      calc_mass_kg: 89.4,
      volume_cm3: 11388.5,
      tolerance: 'ISO 2768-m / PN-EN 13920',
      surface_ra: 'Ra 6.3 + RAL 5018',
      features: {
        holes: 12,
        threads: 8,
        angles_miters: 6,
        bends_radii: 4,
        tight_tolerance: false,
        fine_ra: false,
        coating_or_heat: true,
        missing_sub_dwg: true,
      },
      defaults: {
        setup_min: 95,
        prog_min: 110,
        lathe_min: 0,
        mill_min: 68.0,
        material_pln: 685.0,
        free_issue: false,
        tiers: [1, 5, 10, 20, 50],
        steel_lead_days: 7,
        coop_days: 5,
      },
      bom_items: [
        {
          id: 'BOM-1',
          name: 'Profile zamknięte 50x50x3 S355 (cięcie pod kątem)',
          process: 'cutting',
          qty: 19,
          unit_min: 1.4,
          unit_cost_pln: 26.5,
          notes: 'L=1415 / 1150 / 750 mm',
        },
        {
          id: 'BOM-2',
          name: 'Blachy i ograniczniki #5/#8 mm S355 (laser + prasa)',
          process: 'bending',
          qty: 18,
          unit_min: 1.8,
          unit_cost_pln: 9.8,
          notes: 'Gięcie 90° / 110°',
        },
        {
          id: 'BOM-3',
          name: 'Śrutowanie + lakierowanie proszkowe RAL 5018',
          process: 'coating',
          qty: 1,
          unit_min: 0,
          unit_cost_pln: 240.0,
          notes: 'Lakiernia + tabliczka znamionowa',
        },
        {
          id: 'BOM-4',
          name: 'Zestaw złączny M6x70 + nakrętki i podkładki',
          process: 'other',
          qty: 8,
          unit_min: 0.5,
          unit_cost_pln: 2.2,
          notes: 'Montaż końcowy',
        },
      ],
      discrepancies: [],
      warnings: ['Wykaz złożeniowy odwołuje się do podzespołu wymagającego weryfikacji rysunku wykonawczego.'],
      vec: [0.0, 1.0, 0.25, 0.0, 1.5, 1.084, 0.7, 1.2],
      latency_ms: 15,
    },
  },
  {
    id: 'RYS-3090',
    label: 'RYS-3090-KORPUS',
    pdf_name: 'DWG-3090-BLOCK.pdf',
    sheet_name: null,
    static_url: '/samples/DWG-3090-BLOCK.pdf',
    parsed: {
      engine: 'ars-cad-parser',
      filename: 'DWG-3090-BLOCK.pdf',
      file_format: 'PDF',
      pages: 1,
      extracted_chars: 400,
      raw_excerpt: 'RYS-3090-KORPUS | AW-6082-T6 | 50x50x44 mm | H7',
      part_number: 'RYS-3090-KORPUS',
      customer: 'KTR-312',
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
        steel_lead_days: 4,
        coop_days: 4,
      },
      bom_items: [],
      discrepancies: [],
      warnings: [],
      vec: [0.0, 0.0, 1.0, 0.0, 0.5, 0.425, 0.4, 1.5],
      latency_ms: 12,
    },
  },
  {
    id: 'RYS-9150',
    label: 'RYS-9150-WAL',
    pdf_name: 'DWG-9150-SHAFT.pdf',
    sheet_name: null,
    static_url: '/samples/DWG-9150-SHAFT.pdf',
    parsed: {
      engine: 'ars-cad-parser',
      filename: 'DWG-9150-SHAFT.pdf',
      file_format: 'PDF',
      pages: 1,
      extracted_chars: 381,
      raw_excerpt: 'RYS-9150-WAL | 42CrMo4 | Ø38x265 mm | 54 HRC',
      part_number: 'RYS-9150-WAL',
      customer: 'KTR-419',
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
        steel_lead_days: 7,
        coop_days: 5,
      },
      bom_items: [],
      discrepancies: [],
      warnings: [],
      vec: [0.0, 0.0, 0.15, 1.0, 0.38, 0.606, 1.029, 1.5],
      latency_ms: 11,
    },
  },
]

// ---------------------------------------------------------------------------
// D1 Schema & Safe Migration Helper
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
      is_preset INTEGER NOT NULL DEFAULT 0,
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
      quoted_cnc_min REAL, actual_cnc_min REAL, actual_prog_min REAL, unit_price_pln REAL NOT NULL, vec_json TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS machines (
      id TEXT PRIMARY KEY, machine_type TEXT NOT NULL, label TEXT NOT NULL, axes TEXT NOT NULL,
      online INTEGER NOT NULL DEFAULT 1, run_hours REAL NOT NULL DEFAULT 120, pm_interval_hours REAL NOT NULL DEFAULT 400
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS maintenance_alerts (
      id TEXT PRIMARY KEY, machine_id TEXT NOT NULL, operator_code TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'blue', symptom TEXT NOT NULL, pf_window_hours INTEGER NOT NULL DEFAULT 48,
      status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS work_orders (
      id TEXT PRIMARY KEY, part_number TEXT NOT NULL, customer TEXT NOT NULL, material TEXT NOT NULL,
      machine_type TEXT NOT NULL, machine_code TEXT NOT NULL, priority INTEGER NOT NULL DEFAULT 50,
      qty INTEGER NOT NULL, qty_ok INTEGER NOT NULL DEFAULT 0, qty_nok INTEGER NOT NULL DEFAULT 0,
      setup_min REAL NOT NULL, cycle_min REAL NOT NULL, actual_min REAL NOT NULL DEFAULT 0,
      steel_lead_days INTEGER NOT NULL DEFAULT 7, coop_days INTEGER NOT NULL DEFAULT 0,
      due_days INTEGER NOT NULL DEFAULT 10, frozen INTEGER NOT NULL DEFAULT 0,
      steel_ordered INTEGER NOT NULL DEFAULT 0, dhl_booked INTEGER NOT NULL DEFAULT 0,
      qc_verified INTEGER NOT NULL DEFAULT 0, wz_issued INTEGER NOT NULL DEFAULT 0,
      unit_price_pln REAL NOT NULL DEFAULT 0, ghl_stage TEXT NOT NULL DEFAULT 'W produkcji',
      status TEXT NOT NULL DEFAULT 'queued', created_at TEXT NOT NULL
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

  // Forward-compatible column upgrades if upgrading an existing D1 database
  const alterColumns = [
    'ALTER TABLE intake_documents ADD COLUMN is_preset INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE historical_parts ADD COLUMN actual_cnc_min REAL',
    'ALTER TABLE historical_parts ADD COLUMN actual_prog_min REAL',
    'ALTER TABLE machines ADD COLUMN run_hours REAL NOT NULL DEFAULT 120',
    'ALTER TABLE machines ADD COLUMN pm_interval_hours REAL NOT NULL DEFAULT 400',
    'ALTER TABLE work_orders ADD COLUMN due_days INTEGER NOT NULL DEFAULT 10',
    'ALTER TABLE work_orders ADD COLUMN frozen INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE work_orders ADD COLUMN dhl_booked INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE work_orders ADD COLUMN unit_price_pln REAL NOT NULL DEFAULT 0',
    "ALTER TABLE work_orders ADD COLUMN ghl_stage TEXT NOT NULL DEFAULT 'W produkcji'",
  ]
  for (const sql of alterColumns) {
    try {
      await db.prepare(sql).run()
    } catch {
      // Column already exists
    }
  }

  const seededRow = await db.prepare("SELECT val FROM system_meta WHERE key = 'seeded_ars_v4'").first<{ val: string }>()
  if (!seededRow || forceReseed) {
    // Clean up legacy SMP-* / ACCT-* seed rows on upgrade or explicit reset
    await db.batch([
      db.prepare("DELETE FROM intake_documents WHERE id LIKE 'SMP-%' OR id LIKE 'RYS-%'"),
      db.prepare('DELETE FROM historical_parts'),
      db.prepare('DELETE FROM machines'),
      db.prepare('DELETE FROM maintenance_alerts'),
      db.prepare('DELETE FROM work_orders'),
      db.prepare('DELETE FROM time_events'),
    ])

    const stmts: D1PreparedStatement[] = [
      db.prepare("INSERT OR REPLACE INTO system_meta (key, val) VALUES ('seeded_ars_v4', '1')"),
      db
        .prepare("INSERT OR IGNORE INTO system_meta (key, val) VALUES ('shop_config', ?)")
        .bind(JSON.stringify(DEFAULT_SHOP_CONFIG)),
    ]

    for (const s of INITIAL_ARCHIVE_DOCS) {
      stmts.push(
        db
          .prepare(
            `INSERT OR REPLACE INTO intake_documents (id, label, pdf_name, sheet_name, static_url, is_preset, parsed_json, created_at)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
          )
          .bind(s.id, s.label, s.pdf_name, s.sheet_name, s.static_url, JSON.stringify(s.parsed), '2026-11-25T07:00:00Z'),
      )
    }

    stmts.push(
      db.prepare(`INSERT OR REPLACE INTO historical_parts
        (id, part_number, customer, material, category, dimensions, mass_kg, setup_min, prog_min, lathe_min, mill_min, quoted_cnc_min, actual_cnc_min, actual_prog_min, unit_price_pln, vec_json)
        VALUES
        ('KAT-4102', 'RUR-12x1.5-980', 'KTR-104', '1.4571', 'tube_cnc', 'Ro 12x1.5 L=980 mm', 0.391, 45, 55, 2.8, 3.6, 6.4, 6.9, 50, 56.20, '[1.0, 0.0, 0.15, 0.2, 0.12, 0.748, 1.346, 0.63]'),
        ('KAT-4188', 'RUR-16x2.0-620', 'KTR-104', '1.4541', 'tube_cnc', 'Ro 16x2.0 L=620 mm', 0.435, 40, 60, 2.6, 3.4, 6.0, 5.8, 45, 48.90, '[1.0, 0.0, 0.15, 0.2, 0.16, 0.698, 1.346, 0.55]'),
        ('KAT-7510', 'RAMA-S355-STOJAK', 'KTR-208', 'S355', 'welded_frame', '50x50x3 + blachy #5 + RAL 5018', 84.200, 90, 110, 0.0, 74.0, 74.0, 81.5, 130, 1340.00, '[0.0, 1.0, 0.25, 0.0, 1.40, 1.066, 0.700, 1.18]'),
        ('KAT-3014', 'KORPUS-6082-60', 'KTR-312', '6082', 'milled_block', '60x50x45 mm 5-osi', 0.335, 50, 75, 0.0, 11.4, 11.4, 10.9, 65, 74.50, '[0.0, 0.0, 1.0, 0.0, 0.60, 0.444, 0.400, 1.24]'),
        ('KAT-9022', 'WAL-42CR-40', 'KTR-419', '42CrMo4', 'turned_shaft', 'Ø40x240 mm 54HRC', 2.120, 45, 50, 9.2, 3.5, 12.7, 14.2, 70, 96.40, '[0.0, 0.0, 0.15, 1.0, 0.40, 0.595, 1.029, 1.10]'),
        ('KAT-2205', 'TULEJA-304-24', 'KTR-312', '1.4301', 'turned_bush', 'Ø24x18 mm H7', 0.052, 25, 35, 3.8, 0.0, 3.8, 3.4, 30, 18.40, '[0.0, 0.0, 0.0, 1.0, 0.24, 0.314, 1.207, 0.48]'),
        ('KAT-6140', 'PLYTA-S355-180', 'KTR-208', 'S355', 'milled_block', '180x140x12 mm M10', 2.210, 35, 40, 0.0, 6.8, 6.8, 7.3, 45, 38.60, '[0.0, 0.0, 1.0, 0.0, 1.50, 0.564, 0.700, 0.63]')`),
    )

    stmts.push(
      db.prepare(`INSERT OR REPLACE INTO machines (id, machine_type, label, axes, online, run_hours, pm_interval_hours) VALUES
        ('L1', 'lathe', 'Tokarka CNC L1 (z osią C/Y)', 'Ø500x1000', 1, 312, 450),
        ('L2', 'lathe', 'Tokarka CNC L2', 'Ø320x800', 1, 198, 450),
        ('M1', 'mill', 'Centrum frezarskie M1', '1200x700x600', 1, 384, 420),
        ('M2', 'mill', 'Centrum 5-osiowe M2', 'Ø650 5-Ax', 1, 366, 400),
        ('M3', 'mill', 'Frezarka CNC M3', '1000x550', 1, 210, 420),
        ('M4', 'mill', 'Frezarka CNC M4', '1000x550', 1, 175, 420),
        ('M5', 'mill', 'Frezarka CNC M5', '800x500', 1, 144, 420),
        ('M6', 'mill', 'Frezarka pozioma M6', 'Paleta 4-Ax', 1, 260, 450),
        ('M7', 'mill', 'Frezarka CNC M7', '1200x600', 0, 418, 420),
        ('SPW-1', 'welding', 'Spawalnia TIG/MAG + Lakiernia', 'Konstrukcje S355 / RAL', 1, 160, 500)`),
    )

    stmts.push(
      db.prepare(`INSERT OR REPLACE INTO maintenance_alerts
        (id, machine_id, operator_code, severity, symptom, pf_window_hours, status, created_at) VALUES
        ('PF-101', 'M2', 'OP-01', 'red', 'Wzrost drgań wrzeciona powyżej 11 tys. obr./min (łożysko przednie)', 36, 'open', '07:45'),
        ('PF-102', 'L1', 'OP-02', 'blue', 'Drobny wyciek chłodziwa przy głowicy rewolwerowej — uszczelka do wymiany', 96, 'open', '09:10')`),
    )

    stmts.push(
      db.prepare(`INSERT OR REPLACE INTO work_orders
        (id, part_number, customer, material, machine_type, machine_code, priority, qty, qty_ok, qty_nok, setup_min, cycle_min, actual_min, steel_lead_days, coop_days, due_days, frozen, steel_ordered, dhl_booked, qc_verified, wz_issued, unit_price_pln, ghl_stage, status, created_at)
        VALUES
        ('ZL-4410', 'RYS-4410-RURA', 'KTR-104', '1.4571', 'mill', 'M2', 10, 40, 19, 1, 45, 7.2, 168.0, 7, 0, 3, 1, 1, 0, 0, 0, 58.40, 'W produkcji', 'running', '2026-11-25T07:15:00Z'),
        ('ZL-7820', 'RYS-7820-RAMA', 'KTR-208', 'S355', 'welding', 'SPW-1', 20, 5, 0, 0, 95, 86.0, 0.0, 7, 5, 9, 0, 0, 0, 0, 0, 1490.00, 'Zamówienie potwierdzone', 'queued', '2026-11-25T08:40:00Z'),
        ('ZL-9150', 'RYS-9150-WAL', 'KTR-419', '42CrMo4', 'lathe', 'L1', 30, 35, 0, 0, 45, 12.4, 0.0, 7, 4, 8, 0, 1, 0, 0, 0, 98.50, 'W kolejce CNC', 'queued', '2026-11-25T09:10:00Z'),
        ('ZL-3090', 'RYS-3090-KORPUS', 'KTR-312', '6082', 'mill', 'M2', 40, 50, 0, 0, 55, 10.8, 0.0, 4, 4, 7, 0, 1, 0, 0, 0, 79.20, 'W kolejce CNC', 'queued', '2026-11-25T10:05:00Z'),
        ('ZL-6140', 'PLYTA-S355-180', 'KTR-208', 'S355', 'mill', 'M3', 50, 80, 0, 0, 35, 6.8, 0.0, 5, 0, 6, 0, 0, 0, 0, 0, 41.20, 'Oczekuje na stal', 'queued', '2026-11-25T11:20:00Z'),
        ('ZL-2205', 'TULEJA-304-24', 'KTR-312', '1.4301', 'lathe', 'L2', 60, 120, 118, 2, 25, 3.8, 492.0, 5, 0, 2, 0, 1, 1, 1, 1, 19.60, 'Gotowe do fakturowania', 'completed', '2026-11-24T14:20:00Z')`),
    )

    stmts.push(
      db.prepare(`INSERT OR REPLACE INTO time_events
        (wo_id, operator_code, machine_code, operation_num, activity, duration_min, source, created_at) VALUES
        ('ZL-4410', 'OP-01', 'M2', 1, 'Uzbrojenie', 42.0, 'online', '06:30'),
        ('ZL-4410', 'OP-01', 'M2', 1, 'Programowanie', 28.0, 'online', '07:12'),
        ('ZL-4410', 'OP-01', 'M2', 1, 'Produkcja', 98.0, 'online', '08:50'),
        ('ZL-2205', 'OP-02', 'L2', 1, 'Uzbrojenie', 26.0, 'online', '06:15'),
        ('ZL-2205', 'OP-02', 'L2', 1, 'Produkcja', 448.0, 'online', '13:45'),
        ('ZL-2205', 'OP-02', 'L2', 1, 'Sprzątanie', 18.0, 'online', '14:03'),
        ('ZL-9150', 'OP-03', 'L1', 1, 'Cięcie', 34.0, 'online', '07:20'),
        ('ZL-6140', 'OP-03', 'M7', 1, 'Awaria', 52.0, 'online', '08:15')`),
    )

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
  const t0 = Date.now()
  let sent = false
  let status = 0
  if (cfg.crmWebhookUrl && cfg.crmWebhookUrl.startsWith('http')) {
    try {
      const resp = await fetch(cfg.crmWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: eventType,
          company: 'ARS Polska',
          timestamp: new Date().toISOString(),
          data: payload,
        }),
        signal: AbortSignal.timeout(4000),
      })
      sent = true
      status = resp.status
    } catch {
      sent = false
    }
  }
  try {
    await db
      .prepare('INSERT INTO pipeline_runs (stream_topic, ref_code, payload_summary, latency_ms, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(
        eventType,
        String(payload.woId ?? payload.partNumber ?? payload.docId ?? 'GHL'),
        JSON.stringify(payload).slice(0, 240),
        Math.max(1, Date.now() - t0),
        new Date().toISOString(),
      )
      .run()
  } catch {
    // ignore telemetry log errors
  }
  return { sent, status }
}

// ---------------------------------------------------------------------------
// Binary Chunk Storage Helpers (Supports PDF / STEP / DXF files in D1)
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

// ---------------------------------------------------------------------------
// Native ISO-10303-21 STEP & AutoCAD DXF Geometry Parsers
// ---------------------------------------------------------------------------
function parseStepGeometry(stepText: string, fileName: string): ParsedDrawingResult {
  const t0 = Date.now()
  const cleanStem = fileName.replace(/\.(step|stp|txt)$/i, '').trim()
  const { code: matCode, meta: matMeta } = detectMaterialEdge(`${stepText.slice(0, 3000)} ${cleanStem}`)

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  let ptCount = 0

  const ptRegex = /CARTESIAN_POINT\s*\([^,]*,\s*\(\s*([-+0-9.Ee]+)\s*,\s*([-+0-9.Ee]+)\s*,\s*([-+0-9.Ee]+)\s*\)/g
  for (const m of stepText.matchAll(ptRegex)) {
    const x = parseFloat(m[1])
    const y = parseFloat(m[2])
    const z = parseFloat(m[3])
    if (!Number.isNaN(x) && !Number.isNaN(y) && !Number.isNaN(z)) {
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
      if (z < minZ) minZ = z
      if (z > maxZ) maxZ = z
      ptCount++
    }
  }

  const dx = ptCount > 0 ? Math.max(1, Number((maxX - minX).toFixed(1))) : 120
  const dy = ptCount > 0 ? Math.max(1, Number((maxY - minY).toFixed(1))) : 60
  const dz = ptCount > 0 ? Math.max(1, Number((maxZ - minZ).toFixed(1))) : 40
  const dimsSorted = [dx, dy, dz].sort((a, b) => b - a)

  const cylCount = (stepText.match(/CYLINDRICAL_SURFACE/g) || []).length
  const torCount = (stepText.match(/TOROIDAL_SURFACE/g) || []).length
  const circleRadii = [...stepText.matchAll(/CIRCLE\s*\([^,]*,[^,]*,\s*([0-9.Ee+-]+)\s*\)/g)]
    .map((m) => parseFloat(m[1]))
    .filter((r) => r > 0.4 && r < 500)

  const uniqueRadii = Array.from(new Set(circleRadii.map((r) => Number(r.toFixed(2))))).sort((a, b) => b - a)
  const isTube = torCount >= 2 && uniqueRadii.length >= 2 && uniqueRadii[0] - uniqueRadii[1] <= 5
  const isTurned = !isTube && cylCount >= 3 && Math.abs(dimsSorted[1] - dimsSorted[2]) < 3

  let category = 'milled_block'
  let dimensions = `${dimsSorted[0]}×${dimsSorted[1]}×${dimsSorted[2]} mm (3D STEP)`
  let volCm3 = (dimsSorted[0] * dimsSorted[1] * dimsSorted[2] * 0.48) / 1000
  let setupMin = 45
  let progMin = 65
  let latheMin = 0
  let millMin = Number(((4.0 + volCm3 / 18 + 0.4 * cylCount) / matMeta.km).toFixed(1))
  let vType = [0, 0, 1, 0]

  if (isTube) {
    category = 'tube_cnc'
    const od = Number((uniqueRadii[0] * 2).toFixed(1))
    const wall = Number(Math.max(1, (uniqueRadii[0] - uniqueRadii[1])).toFixed(1))
    const approxStretch = Number((dimsSorted[0] + dimsSorted[1] * 0.9).toFixed(1))
    const idMm = Math.max(0, od - 2 * wall)
    volCm3 = ((Math.PI / 4) * (od * od - idMm * idMm) * approxStretch) / 1000
    dimensions = `Ro ${od}×${wall} L≈${approxStretch} mm (${Math.max(1, Math.round(torCount / 2))}× gięcie 3D)`
    setupMin = 45
    progMin = 55
    latheMin = Number((2.8 / matMeta.km).toFixed(1))
    millMin = Number(((3.6 + 0.3 * torCount) / matMeta.km).toFixed(1))
    vType = [1, 0, 0.15, 0.2]
  } else if (isTurned) {
    category = 'turned_shaft'
    const od = dimsSorted[1]
    const len = dimsSorted[0]
    volCm3 = ((Math.PI / 4) * od * od * len * 0.65) / 1000
    dimensions = `Ø${od}×${len} mm (3D STEP)`
    setupMin = 40
    progMin = 45
    latheMin = Number(((2.4 + volCm3 / 22) / matMeta.km).toFixed(1))
    millMin = cylCount > 6 ? 2.5 : 0
    vType = [0, 0, 0.15, 1]
  }

  const massKg = Number(Math.max(0.02, (volCm3 * matMeta.rho) / 1000).toFixed(3))
  const materialPln = Number(Math.max(2.0, massKg * 1.18 * matMeta.pln_kg).toFixed(2))

  return {
    engine: 'ars-step-ap214-geometry',
    filename: fileName,
    file_format: 'STEP',
    pages: 1,
    extracted_chars: stepText.length,
    raw_excerpt: `STEP 3D (${ptCount} pkt, ${cylCount} pow. walcowych, ${torCount} łuków) | Gabaryt: ${dimsSorted.join('×')} mm`,
    part_number: cleanStem.toUpperCase(),
    customer: 'KTR-NOWY',
    material: matCode,
    material_family: matMeta.family,
    density_g_cm3: matMeta.rho,
    machinability_k: matMeta.km,
    category,
    dimensions,
    mass_kg: massKg,
    calc_mass_kg: massKg,
    volume_cm3: Number(volCm3.toFixed(2)),
    tolerance: 'ISO 2768-m',
    surface_ra: 'Ra 3.2',
    features: {
      holes: Math.max(0, Math.round(cylCount / 2)),
      threads: 0,
      angles_miters: 0,
      bends_radii: Math.round(torCount / 2),
      tight_tolerance: false,
      fine_ra: false,
      coating_or_heat: false,
      missing_sub_dwg: false,
    },
    defaults: {
      setup_min: setupMin,
      prog_min: progMin,
      lathe_min: latheMin,
      mill_min: millMin,
      material_pln: materialPln,
      free_issue: false,
      tiers: [1, 5, 10, 20, 50, 100],
      steel_lead_days: matMeta.lead_d,
      coop_days: 0,
    },
    bom_items: [],
    discrepancies: [],
    warnings: [],
    vec: [
      vType[0],
      vType[1],
      vType[2],
      vType[3],
      Number(Math.min(1.5, dimsSorted[1] / 100).toFixed(3)),
      Number(Math.min(1.5, Math.log10(Math.max(10, dimsSorted[0])) / 4).toFixed(3)),
      Number(Math.min(1.5, 0.7 / matMeta.km).toFixed(3)),
      0.72,
    ],
    latency_ms: Math.max(1, Date.now() - t0),
  }
}

function parseDxfGeometry(dxfText: string, fileName: string): ParsedDrawingResult {
  const t0 = Date.now()
  const cleanStem = fileName.replace(/\.dxf$/i, '').trim()
  const { code: matCode, meta: matMeta } = detectMaterialEdge(`${dxfText.slice(0, 5000)} ${cleanStem}`)

  const extMaxMatch = dxfText.match(/\$EXTMAX[\s\S]{0,120}?\n\s*10\s*\n\s*([-+0-9.]+)[\s\S]{0,60}?\n\s*20\s*\n\s*([-+0-9.]+)/)
  const extMinMatch = dxfText.match(/\$EXTMIN[\s\S]{0,120}?\n\s*10\s*\n\s*([-+0-9.]+)[\s\S]{0,60}?\n\s*20\s*\n\s*([-+0-9.]+)/)

  const width =
    extMaxMatch && extMinMatch
      ? Math.max(20, Number(Math.abs(parseFloat(extMaxMatch[1]) - parseFloat(extMinMatch[1])).toFixed(1)))
      : 250
  const height =
    extMaxMatch && extMinMatch
      ? Math.max(20, Number(Math.abs(parseFloat(extMaxMatch[2]) - parseFloat(extMinMatch[2])).toFixed(1)))
      : 160

  const circleCount = (dxfText.match(/\nCIRCLE\r?\n/g) || []).length
  const lineCount = (dxfText.match(/\nLINE\r?\n/g) || []).length
  const arcCount = (dxfText.match(/\nARC\r?\n/g) || []).length
  const thMm = 5
  const volCm3 = (width * height * thMm * 0.72) / 1000
  const massKg = Number(Math.max(0.05, (volCm3 * matMeta.rho) / 1000).toFixed(3))
  const cutMin = Number(Math.max(1.2, (width + height) / 180 + circleCount * 0.25 + arcCount * 0.1).toFixed(1))

  return {
    engine: 'ars-dxf-contour-parser',
    filename: fileName,
    file_format: 'DXF',
    pages: 1,
    extracted_chars: dxfText.length,
    raw_excerpt: `DXF 2D (${lineCount} odcinków, ${arcCount} łuków, ${circleCount} otworów) | Arkusz: ${width}×${height} mm`,
    part_number: cleanStem.toUpperCase(),
    customer: 'KTR-NOWY',
    material: matCode,
    material_family: matMeta.family,
    density_g_cm3: matMeta.rho,
    machinability_k: matMeta.km,
    category: 'sheet_metal_cnc',
    dimensions: `Kontur DXF ${width}×${height}×#${thMm} mm (${circleCount}× otw.)`,
    mass_kg: massKg,
    calc_mass_kg: massKg,
    volume_cm3: Number(volCm3.toFixed(2)),
    tolerance: 'ISO 2768-m',
    surface_ra: 'Cięcie laserowe',
    features: {
      holes: circleCount,
      threads: 0,
      angles_miters: 0,
      bends_radii: 0,
      tight_tolerance: false,
      fine_ra: false,
      coating_or_heat: false,
      missing_sub_dwg: false,
    },
    defaults: {
      setup_min: 25,
      prog_min: 30,
      lathe_min: 0,
      mill_min: cutMin,
      material_pln: Number(Math.max(2.0, massKg * 1.2 * matMeta.pln_kg).toFixed(2)),
      free_issue: false,
      tiers: [1, 5, 10, 20, 50, 100],
      steel_lead_days: matMeta.lead_d,
      coop_days: 0,
    },
    bom_items: [],
    discrepancies: [],
    warnings: [],
    vec: [0, 0, 1, 0, Number(Math.min(1.5, height / 100).toFixed(3)), 0.65, 0.7, 0.55],
    latency_ms: Math.max(1, Date.now() - t0),
  }
}

export async function parseCadOrPdfUniversal(
  fileBase64: string,
  fileName: string,
  sheetBase64?: string,
  sheetName?: string,
): Promise<ParsedDrawingResult> {
  const lower = fileName.toLowerCase()
  const rawBytes = base64ToUint8(fileBase64)

  if (lower.endsWith('.step') || lower.endsWith('.stp') || (lower.endsWith('.txt') && new TextDecoder().decode(rawBytes.subarray(0, 64)).includes('ISO-10303-21'))) {
    const parsedStep = parseStepGeometry(new TextDecoder().decode(rawBytes), fileName)
    if (sheetBase64 && sheetName) {
      await enrichWithRfqSheet(parsedStep, sheetBase64, sheetName)
    }
    return parsedStep
  }

  if (lower.endsWith('.dxf')) {
    const parsedDxf = parseDxfGeometry(new TextDecoder().decode(rawBytes), fileName)
    if (sheetBase64 && sheetName) {
      await enrichWithRfqSheet(parsedDxf, sheetBase64, sheetName)
    }
    return parsedDxf
  }

  const t0 = Date.now()
  let totalPages = 1
  let rawText = ''
  try {
    const pdf = await getDocumentProxy(rawBytes)
    const extracted = await extractText(pdf, { mergePages: true })
    totalPages = extracted.totalPages || 1
    rawText = (typeof extracted.text === 'string' ? extracted.text : (extracted.text as string[]).join('\n')).trim()
  } catch {
    rawText = ''
  }

  const charCount = rawText.length
  const cleanFileStem = fileName.replace(/\.pdf$/i, '').trim()

  const mPart = rawText.match(/(?:DWG\s*NO|PART\s*NO|NR\s*RYS\.?|RYSUNEK|ART\.\s*NR\.?)\s*[:=]?\s*([A-Z0-9\-_/]+)/i)
  const partNumber = mPart ? mPart[1].trim() : cleanFileStem

  const { code: matCode, meta: matMeta } = detectMaterialEdge(`${rawText} ${cleanFileStem}`)
  const { rho, km } = matMeta

  const mMass = rawText.match(/(?:Mass|Masa|Weight|Waga)?\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*kg\b/i)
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
  const tubeMatch = rawText.match(/(?:Ro|Rura|Tube|PIPE)\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/i)
  const turnedMatch = rawText.match(/(?:Turned\s*envelope\s*[:=]?\s*)?[Ø⌀]\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?/i)
  const blockMatch = rawText.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?/i)
  const sheetThickMatch = rawText.match(/Grubo[śs][ćc]\s*(?:blachy)?\s*[-:=]?\s*(\d+(?:[.,]\d+)?)\s*mm/i)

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
    warnings.push('Wykaz złożeniowy odwołuje się do podzespołu wymagającego weryfikacji rysunku wykonawczego.')
  }

  let category = 'milled_general'
  let totalLenMm = 120
  let maxCross = 45
  let volCm3 = 65
  let dimensions = 'Wprowadź wymiary przygotówki'
  let setupMin = 35
  let progMin = 40
  let latheMin = 0
  let millMin = Number(((3.5 + 0.8 * (totalHoles + threadCount)) / km).toFixed(1))
  let vType = [0, 0, 0.8, 0.2]
  const bomItems: BomLineItem[] = []

  if (bomProfiles.length >= 2) {
    category = 'welded_frame'
    totalLenMm = 0
    volCm3 = 0
    maxCross = 50
    bomProfiles.forEach((m, i) => {
      const b = parseFloat(m[1].replace(',', '.'))
      const h = parseFloat(m[2].replace(',', '.'))
      const t = parseFloat(m[3].replace(',', '.'))
      const l = parseFloat(m[4].replace(',', '.'))
      const q = parseInt(m[5] || m[6] || '1', 10)
      maxCross = Math.max(maxCross, b, h)
      const area = b * h - Math.max(0, b - 2 * t) * Math.max(0, h - 2 * t)
      totalLenMm += l * q
      const itemVol = (area * l) / 1000
      volCm3 += itemVol * q
      const unitKg = (itemVol * rho) / 1000
      bomItems.push({
        id: `BOM-${i + 1}`,
        name: `Profil ${b}×${h}×${t} L=${l} mm`,
        process: 'cutting',
        qty: q,
        unit_min: 1.5,
        unit_cost_pln: Number((unitKg * 1.15 * matMeta.pln_kg).toFixed(2)),
        notes: 'Cięcie piłą + ukosowanie',
      })
    })
    dimensions = `Złożenie BOM: ${bomProfiles.length} poz. profili (${(totalLenMm / 1000).toFixed(2)} m)`
    setupMin = Number((65 + 4 * bomProfiles.length + (hasCoating ? 10 : 0)).toFixed(1))
    progMin = Number((75 + 5 * bomProfiles.length).toFixed(1))
    latheMin = 0
    millMin = Number(((totalLenMm / 320 + 1.8 * threadCount + 0.9 * totalHoles + 2.5 * angleCount) / km).toFixed(1))
    vType = [0, 1, 0.25, 0]
  } else if (tubeMatch) {
    category = 'tube_cnc'
    const od = parseFloat(tubeMatch[1].replace(',', '.'))
    const wall = parseFloat(tubeMatch[2].replace(',', '.'))
    const mLen = rawText.match(/(?:gestreckte\s+L[äa]nge|L)\s*=\s*(\d+(?:[.,]\d+)?)/i)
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
    const profFn = cleanFileStem.match(/(\d{2,3})\s*[x×]\s*(\d{2,3})/)
    const walls = rawCalloutNums.filter((n) => [2, 2.5, 3, 4, 5, 6, 8, 10].includes(n))
    const bigs = Array.from(new Set(rawCalloutNums.filter((n) => n >= 15))).sort((a, b) => a - b).reverse()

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
      warnings.push('Plik nie zawiera warstwy tekstowej wymiarów (skan rastrowy) — uzupełnij gabaryt w polach specyfikacji.')
    }
  }

  const calcMassKg = Number(Math.max(0.02, (volCm3 * rho) / 1000).toFixed(3))
  const massKg = statedMass ?? calcMassKg
  const materialPln = Number(Math.max(1.5, massKg * 1.18 * matMeta.pln_kg).toFixed(2))
  const coopDays = hasCoating || hasHardening ? 5 : 0
  const steelLeadDays = matMeta.lead_d + (category === 'welded_frame' ? 2 : 0)

  const result: ParsedDrawingResult = {
    engine: 'ars-edge-cad-parser',
    filename: fileName,
    file_format: 'PDF',
    pages: totalPages,
    extracted_chars: charCount,
    raw_excerpt: rawText.slice(0, 650),
    part_number: partNumber,
    customer: 'KTR-NOWY',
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
      holes: totalHoles,
      threads: threadCount,
      angles_miters: angleCount,
      bends_radii: totalBends,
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
      free_issue: false,
      tiers: [1, 5, 10, 25, 50, 100],
      steel_lead_days: steelLeadDays,
      coop_days: coopDays,
    },
    bom_items: bomItems,
    discrepancies: [],
    warnings,
    vec: [
      vType[0],
      vType[1],
      vType[2],
      vType[3],
      Number(Math.min(1.5, maxCross / 100).toFixed(3)),
      Number(Math.min(1.5, Math.log10(Math.max(10, totalLenMm)) / 4).toFixed(3)),
      Number(Math.min(1.5, 0.7 / km).toFixed(3)),
      Number(
        Math.min(
          1.5,
          0.15 +
            0.06 * Math.min(10, totalHoles + threadCount) +
            0.1 * Math.min(6, angleCount + totalBends) +
            (tightTol ? 0.25 : 0) +
            (fineRa ? 0.2 : 0) +
            (hasCoating || hasHardening ? 0.25 : 0),
        ).toFixed(3),
      ),
    ],
    latency_ms: Math.max(1, Date.now() - t0),
  }

  if (sheetBase64 && sheetName) {
    await enrichWithRfqSheet(result, sheetBase64, sheetName)
  }

  return result
}

async function enrichWithRfqSheet(target: ParsedDrawingResult, sheetBase64: string, sheetName: string) {
  const flatSheet = await extractXlsxOrCsvText(base64ToUint8(sheetBase64), sheetName)
  if (/free[\s-]?issue|powierzony|customer[\s-]?supplied/i.test(flatSheet)) {
    target.defaults.free_issue = true
  }
  const hasSheetMat = Object.keys(ALLOY_DB).some((k) => flatSheet.toUpperCase().includes(k))
  if (hasSheetMat) {
    const { code: rfqMat } = detectMaterialEdge(flatSheet)
    if (rfqMat !== target.material) {
      target.discrepancies.push({
        field: 'Gatunek materiału',
        pdf_value: target.material,
        rfq_value: rfqMat,
        delta: `Dokumentacja: ${target.material} vs zapytanie: ${rfqMat}`,
      })
    }
  }
  const mTubeL = flatSheet.match(/(?:RO|RURA|TUBE)\s*\d+(?:[.,]\d+)?\s*[x×]\s*\d+(?:[.,]\d+)?\s*[x×]\s*(\d+(?:[.,]\d+)?)/i)
  const mGenL = flatSheet.match(/L\s*=\s*(\d+(?:[.,]\d+)?)/i)
  const rfqLen = mTubeL
    ? parseFloat(mTubeL[1].replace(',', '.'))
    : mGenL
      ? parseFloat(mGenL[1].replace(',', '.'))
      : null
  const docLenMatch = target.dimensions.match(/L[≈=]\s*(\d+(?:\.\d+)?)/i)
  const docLen = docLenMatch ? parseFloat(docLenMatch[1]) : null
  if (rfqLen !== null && docLen !== null && Math.abs(rfqLen - docLen) >= 0.5) {
    const diff = rfqLen - docLen
    target.discrepancies.push({
      field: 'Długość cięcia (mm)',
      pdf_value: `${docLen} mm`,
      rfq_value: `${rfqLen} mm`,
      delta: `${diff >= 0 ? '+' : ''}${diff.toFixed(1)} mm`,
    })
  }
  const standaloneNums = [...flatSheet.matchAll(/(?<![.\d-])(\d{1,4})(?![.\d-])/g)]
    .map((m) => parseInt(m[1], 10))
    .filter((n) => [1, 2, 5, 10, 15, 20, 25, 30, 50, 100, 200, 250, 500, 1000].includes(n))
  const uniq = Array.from(new Set(standaloneNums)).sort((a, b) => a - b)
  if (uniq.length >= 4) target.defaults.tiers = uniq
}

export const parsePdfUniversal = parseCadOrPdfUniversal

// ---------------------------------------------------------------------------
// Finite-Capacity Scheduler (MPS/MRP + Dispatching + Frozen Zone + P-F Health)
// ---------------------------------------------------------------------------
export function edgeSolveSchedule(
  params: ScheduleParams,
  dbMachines: MachineRow[],
  orders: WorkOrderRow[],
  alerts: MaintenanceAlertRow[] = [],
): Omit<ScheduleResult, 'db_machines' | 'maintenance_alerts'> {
  const t0 = Date.now()
  // Base shift pool: e.g. 2 shifts * 450 min (7.5h) = 900 min/machine/day -> 2 lathes = 1800 min/day, 7 mills = 6300 min/day
  const effDayMin = Number((params.shifts * params.shift_min).toFixed(1))
  const availOps = Math.max(1, params.operators_per_shift - params.absent_ops)
  const dailyOpPoolMin = Number((availOps * params.shifts * params.shift_min).toFixed(1))

  const buildPoolItem = (m: MachineRow) => ({
    id: m.id,
    type: m.machine_type,
    label: m.label,
    axes: m.axes,
    online: Boolean(m.online),
    run_hours: m.run_hours ?? 150,
    pm_interval_hours: m.pm_interval_hours ?? 420,
    cursor_min: 0,
  })

  const lathePool = dbMachines.filter((m) => m.machine_type === 'lathe').slice(0, params.lathes).map(buildPoolItem)
  for (let i = lathePool.length + 1; i <= params.lathes; i++) {
    lathePool.push({
      id: `L${i}`,
      type: 'lathe',
      label: `Tokarka CNC L${i}`,
      axes: 'Ø400x800',
      online: true,
      run_hours: 110,
      pm_interval_hours: 450,
      cursor_min: 0,
    })
  }

  const millPool = dbMachines.filter((m) => m.machine_type === 'mill').slice(0, params.mills).map(buildPoolItem)
  for (let i = millPool.length + 1; i <= params.mills; i++) {
    millPool.push({
      id: `M${i}`,
      type: 'mill',
      label: `Frezarka CNC M${i}`,
      axes: '1000x550',
      online: true,
      run_hours: 120,
      pm_interval_hours: 420,
      cursor_min: 0,
    })
  }

  const extraPool = dbMachines
    .filter((m) => m.machine_type !== 'lathe' && m.machine_type !== 'mill')
    .map(buildPoolItem)

  const allMachines = [...lathePool, ...millPool, ...extraPool]

  // Compute group load for Bottleneck-First (TOC) dispatching
  const groupLoad: Record<string, number> = {}
  for (const wo of orders) {
    if (wo.status === 'completed') continue
    const rem = Math.max(0, wo.qty - wo.qty_ok)
    const mins = (wo.qty_ok > 0 ? 0 : wo.setup_min) + rem * wo.cycle_min
    const capCount = Math.max(1, allMachines.filter((m) => m.type === wo.machine_type && m.online).length)
    groupLoad[wo.machine_type] = (groupLoad[wo.machine_type] || 0) + mins / capCount
  }

  const sortedOrders = [...orders].sort((a, b) => {
    // 1. Running or Frozen orders always stay locked at the front (Frozen Zone discipline)
    const fa = a.status === 'running' || a.frozen === 1 ? 0 : 1
    const fb = b.status === 'running' || b.frozen === 1 ? 0 : 1
    if (fa !== fb) return fa - fb

    // 2. Completed orders at the bottom
    const ca = a.status === 'completed' ? 1 : 0
    const cb = b.status === 'completed' ? 1 : 0
    if (ca !== cb) return ca - cb

    // 3. Apply chosen dispatching algorithm
    if (params.dispatch_rule === 'edd') {
      if (a.due_days !== b.due_days) return a.due_days - b.due_days
    } else if (params.dispatch_rule === 'spt') {
      const ma = a.setup_min + a.qty * a.cycle_min
      const mb = b.setup_min + b.qty * b.cycle_min
      if (ma !== mb) return ma - mb
    } else if (params.dispatch_rule === 'bottleneck') {
      const ga = groupLoad[a.machine_type] || 0
      const gb = groupLoad[b.machine_type] || 0
      if (ga !== gb) return gb - ga
    }
    return a.priority - b.priority
  })

  let rawOpMin = 0
  let rawSpindleMin = 0
  for (const wo of sortedOrders) {
    if (wo.status === 'completed') continue
    const remQty = Math.max(0, wo.qty - wo.qty_ok)
    const setupRem = wo.qty_ok > 0 ? 0 : wo.setup_min
    const runM = setupRem + remQty * wo.cycle_min
    // ARS Polska tending rule: <=5 min -> 1:1 (1.0), 5..10 min -> 1:2 (0.5), >10 min -> 1:3 (0.33)
    const ratio = wo.cycle_min <= params.t_1to1 ? 1.0 : wo.cycle_min <= params.t_1to2 ? 0.5 : 0.33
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

    const opRatio = wo.cycle_min <= params.t_1to1 ? 1.0 : wo.cycle_min <= params.t_1to2 ? 0.5 : 0.33
    const ratioLabel = wo.cycle_min <= params.t_1to1 ? '1:1' : wo.cycle_min <= params.t_1to2 ? '1:2' : '1:3'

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
        dhl_deadline_day: 0,
        dhl_urgent: false,
        late_vs_due: false,
        in_frozen_zone: false,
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
    const dhlDeadlineDay = shipDay - 2
    const dhlUrgent = !wo.dhl_booked && dhlDeadlineDay <= 2
    const inFrozenZone = wo.frozen === 1 || startDay < params.frozen_days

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
      frozen: inFrozenZone,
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
      dhl_deadline_day: dhlDeadlineDay,
      dhl_urgent: dhlUrgent,
      late_vs_due: shipDay > wo.due_days,
      in_frozen_zone: inFrozenZone,
    })
  }

  const maxCursorMin = Math.max(...allMachines.map((m) => m.cursor_min), effDayMin)
  const horizonDays = Math.max(1, Math.ceil(maxCursorMin / effDayMin))
  const horizonCapMin = Number((horizonDays * effDayMin).toFixed(1))

  const machines: MachineScheduleSummary[] = allMachines.map((m) => {
    const utilPct = m.online && horizonCapMin > 0 ? Number(((m.cursor_min / horizonCapMin) * 100).toFixed(1)) : 0
    const openAlerts = alerts.filter((a) => a.machine_id === m.id && a.status === 'open')
    const pmDuePct = m.pm_interval_hours > 0 ? Math.min(100, Math.round((m.run_hours / m.pm_interval_hours) * 100)) : 0
    const hasRedAlert = openAlerts.some((a) => a.severity === 'red')
    const healthState: MachineScheduleSummary['health_state'] = !m.online
      ? 'offline'
      : hasRedAlert || openAlerts.length > 0
        ? 'pf_warning'
        : pmDuePct >= 90
          ? 'pm_due'
          : 'ok'

    return {
      id: m.id,
      type: m.type,
      label: m.label,
      axes: m.axes,
      online: m.online,
      run_hours: Number(m.run_hours.toFixed(1)),
      pm_interval_hours: m.pm_interval_hours,
      pm_due_pct: pmDuePct,
      health_state: healthState,
      open_alerts: openAlerts,
      booked_min: Number(m.cursor_min.toFixed(1)),
      capacity_min: m.online ? horizonCapMin : 0,
      util_pct: Math.min(100, utilPct),
      blocks: ganttBlocks.filter((b) => b.machine_code === m.id),
    }
  })

  const opLoadPct = Number(((rawOpMin / Math.max(1, horizonDays * dailyOpPoolMin)) * 100).toFixed(1))
  const onlineLathes = lathePool.filter((m) => m.online).length
  const onlineMills = millPool.filter((m) => m.online).length

  return {
    engine: 'ars-mps-mrp-solver',
    eff_day_min: effDayMin,
    lathe_pool_day_min: Number((onlineLathes * effDayMin).toFixed(0)),
    mill_pool_day_min: Number((onlineMills * effDayMin).toFixed(0)),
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

// ---------------------------------------------------------------------------
// OEE (Availability × Performance × Quality), Six Big Losses & Operator Report
// ---------------------------------------------------------------------------
function computeOeeAndProductivity(
  machines: MachineRow[],
  orders: WorkOrderRow[],
  events: TimeEventRow[],
): MobileSnapshotResponse['oee'] {
  // Standard 2-shift day = 900 calendar shop minutes per machine
  const shiftCalendarMin = 900

  let totalSetupLoss = 0
  let totalBreakdownLoss = 0
  let totalMinorStopCleanLoss = 0
  let totalSpeedLoss = 0
  let totalDefectLoss = 0

  const machineRows: MachineOeeRow[] = machines.map((m) => {
    const mEvents = events.filter((e) => e.machine_code === m.id)
    const mOrders = orders.filter((w) => w.machine_code === m.id)

    const setupMin = mEvents
      .filter((e) => e.activity === 'Uzbrojenie' || e.activity === 'Programowanie')
      .reduce((s, e) => s + e.duration_min, 0)
    const breakdownMin =
      mEvents.filter((e) => e.activity === 'Awaria').reduce((s, e) => s + e.duration_min, 0) +
      (m.online === 0 ? 90 : 0)
    const cleanCutMin = mEvents
      .filter((e) => e.activity === 'Sprzątanie')
      .reduce((s, e) => s + e.duration_min, 0)
    const prodMinFromEvents = mEvents
      .filter((e) => e.activity === 'Produkcja' || e.activity === 'Cięcie')
      .reduce((s, e) => s + e.duration_min, 0)

    const bookedOrderMin = mOrders
      .filter((w) => w.status !== 'completed')
      .reduce((s, w) => s + w.setup_min + Math.max(0, w.qty - w.qty_ok) * w.cycle_min, 0)

    // Separate "No Orders" unscheduled time (TEEP) from Planned Production Time (PPT)
    const rawActiveDemand = Math.max(prodMinFromEvents + setupMin + breakdownMin + cleanCutMin, Math.min(shiftCalendarMin, bookedOrderMin))
    const plannedProdMin = Number(Math.max(180, Math.min(shiftCalendarMin, rawActiveDemand || 360)).toFixed(1))
    const unscheduledIdleMin = Number(Math.max(0, shiftCalendarMin - plannedProdMin).toFixed(1))

    const downtimeMin = Number(Math.min(plannedProdMin * 0.85, setupMin + breakdownMin).toFixed(1))
    const runMin = Number(Math.max(15, plannedProdMin - downtimeMin).toFixed(1))
    const availability = plannedProdMin > 0 ? runMin / plannedProdMin : 0.85

    // Performance = (ICT * TotalCount) / RunTime
    let idealMin = 0
    let actualRunForPerf = 0
    let okSum = 0
    let nokSum = 0
    for (const w of mOrders) {
      const produced = w.qty_ok + w.qty_nok
      if (produced > 0) {
        idealMin += produced * w.cycle_min
        actualRunForPerf += Math.max(produced * w.cycle_min, w.actual_min - w.setup_min)
        okSum += w.qty_ok
        nokSum += w.qty_nok
      }
    }

    const rawPerf =
      idealMin > 0 && actualRunForPerf > 0
        ? Math.min(0.99, idealMin / (actualRunForPerf + cleanCutMin))
        : Math.max(0.78, 0.94 - cleanCutMin / Math.max(200, runMin))
    const totalPieces = okSum + nokSum
    const quality = totalPieces > 0 ? okSum / totalPieces : 0.985

    const oee = availability * rawPerf * quality
    const teep = oee * (plannedProdMin / shiftCalendarMin)

    totalSetupLoss += setupMin
    totalBreakdownLoss += breakdownMin
    totalMinorStopCleanLoss += cleanCutMin
    totalSpeedLoss += Math.max(0, runMin * (1 - rawPerf) - cleanCutMin)
    totalDefectLoss += nokSum * 6.5

    return {
      machine_id: m.id,
      label: m.label,
      online: Boolean(m.online),
      planned_prod_min: plannedProdMin,
      unscheduled_idle_min: unscheduledIdleMin,
      downtime_min: downtimeMin,
      run_min: runMin,
      availability_pct: Number((availability * 100).toFixed(1)),
      performance_pct: Number((rawPerf * 100).toFixed(1)),
      quality_pct: Number((quality * 100).toFixed(1)),
      oee_pct: Number((oee * 100).toFixed(1)),
      teep_pct: Number((teep * 100).toFixed(1)),
    }
  })

  const activeMachineRows = machineRows.filter((m) => m.online)
  const avg = (arr: number[]) => (arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0)
  const plantA = avg(activeMachineRows.map((m) => m.availability_pct))
  const plantP = avg(activeMachineRows.map((m) => m.performance_pct))
  const plantQ = avg(activeMachineRows.map((m) => m.quality_pct))
  const plantOee = Number(((plantA / 100) * (plantP / 100) * (plantQ / 100) * 100).toFixed(1))

  const rawLosses: Omit<LossParetoRow, 'share_pct'>[] = [
    {
      code: 'L2_SETUP',
      label_pl: 'Przezbrojenia i programowanie CAM (SMED)',
      label_en: 'Setup & CAM Changeover (SMED)',
      factor: 'Availability',
      lost_min: Number(Math.max(12, totalSetupLoss).toFixed(1)),
    },
    {
      code: 'L1_BREAKDOWN',
      label_pl: 'Awarie i postoje serwisowe maszyn',
      label_en: 'Equipment Breakdowns & Unplanned Repair',
      factor: 'Availability',
      lost_min: Number(Math.max(5, totalBreakdownLoss).toFixed(1)),
    },
    {
      code: 'L4_SPEED',
      label_pl: 'Praca poniżej cyklu wzorcowego (posuw / zużycie)',
      label_en: 'Reduced Spindle Speed vs. Ideal Cycle',
      factor: 'Performance',
      lost_min: Number(Math.max(8, totalSpeedLoss).toFixed(1)),
    },
    {
      code: 'L3_MINOR',
      label_pl: 'Mikroprzestoje, pomiary i sprzątanie wiórów',
      label_en: 'Minor Stops, Gauging & Chip Cleaning',
      factor: 'Performance',
      lost_min: Number(Math.max(6, totalMinorStopCleanLoss).toFixed(1)),
    },
    {
      code: 'L5_DEFECTS',
      label_pl: 'Braki procesowe i poprawki (sztuki NOK)',
      label_en: 'In-Process Scrap & Rework (NOK)',
      factor: 'Quality',
      lost_min: Number(Math.max(3, totalDefectLoss).toFixed(1)),
    },
  ]
  rawLosses.sort((a, b) => b.lost_min - a.lost_min)
  const lossSum = Math.max(1, rawLosses.reduce((s, r) => s + r.lost_min, 0))
  const lossesPareto: LossParetoRow[] = rawLosses.map((r) => ({
    ...r,
    share_pct: Number(((r.lost_min / lossSum) * 100).toFixed(1)),
  }))

  const opCodes = Array.from(new Set(['OP-01', 'OP-02', 'OP-03', ...events.map((e) => e.operator_code)])).sort()
  const operatorMonthly: OperatorMonthlyRow[] = opCodes.map((code) => {
    const evs = events.filter((e) => e.operator_code === code)
    const prod = evs.filter((e) => e.activity === 'Produkcja').reduce((s, e) => s + e.duration_min, 0)
    const setup = evs.filter((e) => e.activity === 'Uzbrojenie').reduce((s, e) => s + e.duration_min, 0)
    const cam = evs.filter((e) => e.activity === 'Programowanie').reduce((s, e) => s + e.duration_min, 0)
    const cutClean = evs
      .filter((e) => e.activity === 'Cięcie' || e.activity === 'Sprzątanie' || e.activity.includes('WZ') || e.activity.includes('Kontrola'))
      .reduce((s, e) => s + e.duration_min, 0)
    const brk = evs.filter((e) => e.activity === 'Awaria').reduce((s, e) => s + e.duration_min, 0)
    const total = Number((prod + setup + cam + cutClean + brk).toFixed(1))

    // Link operator's primary orders for OK/NOK quality ratio
    const opOrderIds = new Set(evs.map((e) => e.wo_id))
    let qOk = 0
    let qNok = 0
    for (const w of orders) {
      if (opOrderIds.has(w.id)) {
        qOk += w.qty_ok
        qNok += w.qty_nok
      }
    }
    const qPct = qOk + qNok > 0 ? Number(((qOk / (qOk + qNok)) * 100).toFixed(1)) : 100

    return {
      operator_code: code,
      production_min: Number(prod.toFixed(1)),
      setup_min: Number(setup.toFixed(1)),
      cam_min: Number(cam.toFixed(1)),
      cutting_clean_min: Number(cutClean.toFixed(1)),
      breakdown_min: Number(brk.toFixed(1)),
      total_min: total,
      qty_ok: qOk,
      qty_nok: qNok,
      quality_pct: qPct,
    }
  })

  return {
    plant_oee_pct: plantOee,
    plant_availability_pct: Number(plantA.toFixed(1)),
    plant_performance_pct: Number(plantP.toFixed(1)),
    plant_quality_pct: Number(plantQ.toFixed(1)),
    machines: machineRows,
    losses_pareto: lossesPareto,
    operator_monthly: operatorMonthly,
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
      'SELECT id, part_number, customer, material, category, dimensions, mass_kg, setup_min, prog_min, lathe_min, mill_min, quoted_cnc_min, actual_cnc_min, actual_prog_min, unit_price_pln, vec_json FROM historical_parts',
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
      actual_cnc_min: number | null
      actual_prog_min: number | null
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
      actual_cnc_min: row.actual_cnc_min ?? null,
      actual_prog_min: row.actual_prog_min ?? null,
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
    .prepare('SELECT id, label, pdf_name, sheet_name, static_url, is_preset, parsed_json, created_at FROM intake_documents ORDER BY created_at DESC')
    .all<{
      id: string
      label: string
      pdf_name: string
      sheet_name: string | null
      static_url: string | null
      is_preset: number
      parsed_json: string
      created_at: string
    }>()

  return (results || []).map((r) => {
    const parsed = JSON.parse(r.parsed_json) as ParsedDrawingResult
    if (!Array.isArray(parsed.bom_items)) parsed.bom_items = []
    if (!parsed.file_format) parsed.file_format = 'PDF'
    const isPdf = r.pdf_name.toLowerCase().endsWith('.pdf')
    return {
      id: r.id,
      label: r.label,
      pdf_name: r.pdf_name,
      sheet_name: r.sheet_name,
      pdf_view_url: r.static_url || (isPdf ? `/api/doc-pdf?id=${encodeURIComponent(r.id)}` : null),
      is_preset: r.is_preset ?? 0,
      parsed,
      created_at: r.created_at,
    }
  })
}

async function computeRoughCutCapacity(db: D1Database) {
  const { results } = await db.prepare("SELECT * FROM work_orders WHERE status != 'completed'").all<WorkOrderRow>()
  const active = results || []
  let latheMin = 0
  let millMin = 0
  let fabMin = 0
  for (const w of active) {
    const m = (w.qty_ok > 0 ? 0 : w.setup_min) + Math.max(0, w.qty - w.qty_ok) * w.cycle_min
    if (w.machine_type === 'lathe') latheMin += m
    else if (w.machine_type === 'mill') millMin += m
    else fabMin += m
  }
  const latheDays = Number((latheMin / 1800).toFixed(1))
  const millDays = Number((millMin / 6300).toFixed(1))
  const fabDays = Number((fabMin / 900).toFixed(1))
  const suggested = Math.max(3, Math.ceil(Math.max(latheDays, millDays, fabDays)) + 2)
  return {
    active_orders: active.length,
    lathe_backlog_days: latheDays,
    mill_backlog_days: millDays,
    fab_backlog_days: fabDays,
    suggested_lead_days: suggested,
  }
}

async function buildQuoteWorkspace(db: D1Database, activeId?: string): Promise<QuoteWorkspaceResponse> {
  const [docs, shopConfig, rccp] = await Promise.all([
    listIntakeDocuments(db),
    getShopRatesConfig(db),
    computeRoughCutCapacity(db),
  ])
  const activeDoc = (activeId ? docs.find((d) => d.id === activeId) : docs[0]) ?? docs[0] ?? null
  const { matches, catalog_count } = await queryD1SimilarParts(db, activeDoc?.parsed.vec)
  return {
    documents: docs,
    activeDoc,
    matches,
    catalog_count,
    shopConfig,
    rccp,
  }
}

export function buildComarchExportPayload(orders: WorkOrderRow[]) {
  const ready = orders.filter((w) => w.wz_issued === 1 || w.status === 'completed')
  const items = ready.length > 0 ? ready : orders.slice(0, 3)
  const xmlLines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<ROOT xmlns="http://www.comarch.pl/optima/wz-bridge">',
    '  <NAGLOWEK>',
    '    <FIRMA>ARS Polska Sp. z o.o.</FIRMA>',
    `    <DATA_EKSPORTU>${new Date().toISOString().slice(0, 10)}</DATA_EKSPORTU>`,
    '    <ZRODLO>ARS_POLSKA_HALA_CNC</ZRODLO>',
    '    <UWAGA>Dokumenty WZ i kosztorysy wykonawcze do dalszego fakturowania / KSeF w Comarch ERP</UWAGA>',
    '  </NAGLOWEK>',
    '  <DOKUMENTY_WZ>',
    ...items.map((w) => {
      const wzNo = `WZ/2026/${w.id.replace(/^[A-Z]+-/, '')}`
      const okQty = w.qty_ok > 0 ? w.qty_ok : w.qty
      const netVal = Number((okQty * (w.unit_price_pln || 45)).toFixed(2))
      return [
        '    <DOKUMENT>',
        `      <NUMER_WZ>${wzNo}</NUMER_WZ>`,
        `      <ZLECENIE>${w.id}</ZLECENIE>`,
        `      <KONTRAHENT_KOD>${w.customer}</KONTRAHENT_KOD>`,
        `      <INDEKS_DETALU>${w.part_number}</INDEKS_DETALU>`,
        `      <MATERIAL>${w.material}</MATERIAL>`,
        `      <ILOSC_OK>${okQty}</ILOSC_OK>`,
        `      <ILOSC_NOK>${w.qty_nok}</ILOSC_NOK>`,
        `      <CENA_JEDN_NETTO_PLN>${(w.unit_price_pln || 45).toFixed(2)}</CENA_JEDN_NETTO_PLN>`,
        `      <WARTOSC_NETTO_PLN>${netVal.toFixed(2)}</WARTOSC_NETTO_PLN>`,
        `      <CZAS_PLAN_MIN>${(w.setup_min + w.qty * w.cycle_min).toFixed(1)}</CZAS_PLAN_MIN>`,
        `      <CZAS_REALNY_MIN>${w.actual_min.toFixed(1)}</CZAS_REALNY_MIN>`,
        '    </DOKUMENT>',
      ].join('\n')
    }),
    '  </DOKUMENTY_WZ>',
    '</ROOT>',
  ]
  return xmlLines.join('\n')
}

// ---------------------------------------------------------------------------
// Server Functions — Screen 1: Kosztorysy & GHL Sync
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

    const parsed = await parseCadOrPdfUniversal(data.pdfBase64, data.fileName, data.sheetBase64, data.sheetName)
    const docId = `DOK-${Date.now().toString(36).toUpperCase()}`
    const shortLabel = data.sheetName
      ? `${parsed.part_number.slice(0, 18)} + XLSX`
      : parsed.part_number.slice(0, 22)

    await db
      .prepare(
        `INSERT INTO intake_documents (id, label, pdf_name, sheet_name, static_url, is_preset, parsed_json, created_at)
         VALUES (?, ?, ?, ?, NULL, 0, ?, ?)`,
      )
      .bind(docId, shortLabel, data.fileName, data.sheetName ?? null, JSON.stringify(parsed), new Date().toISOString())
      .run()

    if (data.fileName.toLowerCase().endsWith('.pdf')) {
      await savePdfChunks(db, docId, data.pdfBase64)
    }

    await notifyCrmWebhook(db, 'ghl.rfq_parsed', {
      docId,
      fileName: data.fileName,
      format: parsed.file_format,
      partNumber: parsed.part_number,
      material: parsed.material,
      massKg: parsed.mass_kg,
      ghlStage: 'Wycena AI gotowa do weryfikacji',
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
      bomItems?: BomLineItem[]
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
      if (data.bomItems) {
        parsed.bom_items = data.bomItems
      }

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
    } else {
      await db.batch([
        db.prepare('DELETE FROM intake_documents WHERE id = ?').bind(data.docId),
        db.prepare('DELETE FROM intake_pdf_chunks WHERE doc_id = ?').bind(data.docId),
      ])
    }
    return buildQuoteWorkspace(db)
  })

export const restoreIntakeDocument = createServerFn({ method: 'POST' })
  .validator((input: { doc: IntakeDocumentSummary }) => input)
  .handler(async ({ data }): Promise<QuoteWorkspaceResponse> => {
    const db = env.DB
    await ensureDbReady(db)
    const d = data.doc
    await db
      .prepare(
        `INSERT OR REPLACE INTO intake_documents (id, label, pdf_name, sheet_name, static_url, is_preset, parsed_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        d.id,
        d.label,
        d.pdf_name,
        d.sheet_name,
        d.pdf_view_url?.startsWith('/samples/') ? d.pdf_view_url : null,
        d.is_preset,
        JSON.stringify(d.parsed),
        d.created_at,
      )
      .run()
    return buildQuoteWorkspace(db, d.id)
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
    const res = await notifyCrmWebhook(db, 'ghl.connection_verified', {
      source: 'ARS Polska Panel Właściciela',
      pipelineStage: 'Weryfikacja połączenia GHL',
    })
    return { ok: true, ...res }
  })

export const syncQuoteToGhl = createServerFn({ method: 'POST' })
  .validator(
    (input: {
      partNumber: string
      customer: string
      material: string
      selectedQty: number
      unitNetPln: number
      totalNetPln: number
      dhlPln: number
      leadDays: number
      currency: 'PLN' | 'EUR'
      stage: 'Do akceptacji technologa' | 'Oferta zatwierdzona do wysyłki'
      tiersSummary: { qty: number; unitNet: number; totalNet: number }[]
    }) => input,
  )
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)
    const res = await notifyCrmWebhook(db, 'ghl.quote_stage_sync', {
      partNumber: data.partNumber,
      customer: data.customer,
      material: data.material,
      qty: data.selectedQty,
      unitNetPln: data.unitNetPln,
      totalNetPln: data.totalNetPln,
      dhlShippingPln: data.dhlPln,
      estimatedLeadDays: data.leadDays,
      currency: data.currency,
      ghlPipelineStage: data.stage,
      tiers: data.tiersSummary,
    })
    return { ok: true, stage: data.stage, webhookSent: res.sent }
  })

export const resetDemoDatabase = createServerFn({ method: 'POST' })
  .validator((input: { mode: 'restore_defaults' | 'wipe_all' }) => input)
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
        db.prepare('DELETE FROM maintenance_alerts'),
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

    const cleanId = `KAT-${data.partNumber.replace(/[^A-Z0-9]/gi, '').slice(-6).toUpperCase() || Math.floor(1000 + Math.random() * 9000)}`
    await db
      .prepare(
        `INSERT OR REPLACE INTO historical_parts
        (id, part_number, customer, material, category, dimensions, mass_kg, setup_min, prog_min, lathe_min, mill_min, quoted_cnc_min, actual_cnc_min, actual_prog_min, unit_price_pln, vec_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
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
      dueDays?: number
      unitPricePln?: number
    }) => input,
  )
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)

    const maxPrioRow = await db.prepare('SELECT COALESCE(MAX(priority), 0) AS mp FROM work_orders').first<{ mp: number }>()
    const nextPriority = Number(maxPrioRow?.mp ?? 80) + 10
    const woId = `ZL-${Math.floor(1000 + Math.random() * 9000)}`
    const matchMach = await db
      .prepare('SELECT id FROM machines WHERE machine_type = ? ORDER BY online DESC, id ASC LIMIT 1')
      .bind(data.machineType)
      .first<{ id: string }>()
    const machineCode = matchMach?.id ?? (data.machineType === 'lathe' ? 'L1' : 'M2')

    await db
      .prepare(
        `INSERT INTO work_orders
        (id, part_number, customer, material, machine_type, machine_code, priority, qty, qty_ok, qty_nok, setup_min, cycle_min, actual_min, steel_lead_days, coop_days, due_days, frozen, steel_ordered, dhl_booked, qc_verified, wz_issued, unit_price_pln, ghl_stage, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 0, ?, ?, ?, 0, 0, 0, 0, 0, ?, 'Przekazano na halę', 'queued', ?)`,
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
        data.dueDays ?? Math.max(5, data.steelLeadDays + data.coopDays + 3),
        Number((data.unitPricePln ?? 0).toFixed(2)),
        new Date().toISOString(),
      )
      .run()

    await notifyCrmWebhook(db, 'ghl.work_order_scheduled', {
      woId,
      partNumber: data.partNumber,
      customer: data.customer,
      qty: data.qty,
      unitPricePln: data.unitPricePln ?? null,
      ghlPipelineStage: 'W produkcji',
    })

    return { ok: true, woId }
  })

// ---------------------------------------------------------------------------
// Server Functions — Screen 2: Planowanie (MPS/MRP & Maintenance)
// ---------------------------------------------------------------------------
export const runProductionSchedule = createServerFn({ method: 'POST' })
  .validator((input: ScheduleParams) => input)
  .handler(async ({ data: params }): Promise<ScheduleResult> => {
    const db = env.DB
    await ensureDbReady(db)

    const [machRes, woRes, alertRes] = await Promise.all([
      db.prepare('SELECT id, machine_type, label, axes, online, run_hours, pm_interval_hours FROM machines ORDER BY id ASC').all<MachineRow>(),
      db.prepare('SELECT * FROM work_orders ORDER BY priority ASC, created_at ASC').all<WorkOrderRow>(),
      db.prepare("SELECT * FROM maintenance_alerts WHERE status = 'open' ORDER BY id DESC").all<MaintenanceAlertRow>(),
    ])

    const dbMachines = machRes.results || []
    const workOrders = woRes.results || []
    const alerts = alertRes.results || []
    const solved = edgeSolveSchedule(params, dbMachines, workOrders, alerts)

    return {
      ...solved,
      db_machines: dbMachines,
      maintenance_alerts: alerts,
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
            dueDays: number
          }
        | {
            action: 'update'
            woId: string
            qty: number
            cycleMin: number
            dueDays?: number
            setupMin?: number
          }
        | { action: 'toggle_po'; woId: string }
        | { action: 'toggle_dhl'; woId: string }
        | { action: 'toggle_frozen'; woId: string }
        | { action: 'reorder'; woId: string; direction: 'up' | 'down' }
        | { action: 'delete'; woId: string }
        | { action: 'restore'; order: WorkOrderRow },
    ) => input,
  )
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)

    if (data.action === 'create') {
      const maxP = await db.prepare('SELECT COALESCE(MAX(priority), 0) AS mp FROM work_orders').first<{ mp: number }>()
      const woId = `ZL-${Math.floor(1000 + Math.random() * 9000)}`
      const matchMach = await db
        .prepare('SELECT id FROM machines WHERE machine_type = ? ORDER BY online DESC, id ASC LIMIT 1')
        .bind(data.machineType)
        .first<{ id: string }>()
      await db
        .prepare(
          `INSERT INTO work_orders
          (id, part_number, customer, material, machine_type, machine_code, priority, qty, qty_ok, qty_nok, setup_min, cycle_min, actual_min, steel_lead_days, coop_days, due_days, frozen, steel_ordered, dhl_booked, qc_verified, wz_issued, unit_price_pln, ghl_stage, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 0, ?, ?, ?, 0, 0, 0, 0, 0, 0, 'W kolejce CNC', 'queued', ?)`,
        )
        .bind(
          woId,
          data.partNumber.trim() || 'RYS-NOWY',
          data.customer.trim() || 'KTR-104',
          data.material.trim() || 'S355',
          data.machineType,
          matchMach?.id ?? (data.machineType === 'lathe' ? 'L1' : 'M1'),
          Number(maxP?.mp ?? 80) + 10,
          Math.max(1, Math.round(data.qty)),
          Math.max(5, Number(data.setupMin)),
          Math.max(0.2, Number(data.cycleMin)),
          Math.max(1, Math.round(data.steelLeadDays)),
          Math.max(0, Math.round(data.coopDays)),
          Math.max(1, Math.round(data.dueDays)),
          new Date().toISOString(),
        )
        .run()
      return { ok: true, woId }
    }

    if (data.action === 'update') {
      await db
        .prepare(
          'UPDATE work_orders SET qty = ?, cycle_min = ?, due_days = COALESCE(?, due_days), setup_min = COALESCE(?, setup_min) WHERE id = ?',
        )
        .bind(
          Math.max(1, Math.round(data.qty)),
          Math.max(0.2, Number(data.cycleMin)),
          data.dueDays ?? null,
          data.setupMin ?? null,
          data.woId,
        )
        .run()
      return { ok: true }
    }

    if (data.action === 'toggle_po') {
      await db
        .prepare('UPDATE work_orders SET steel_ordered = CASE WHEN steel_ordered = 1 THEN 0 ELSE 1 END WHERE id = ?')
        .bind(data.woId)
        .run()
      await notifyCrmWebhook(db, 'ghl.material_po_toggled', { woId: data.woId })
      return { ok: true }
    }

    if (data.action === 'toggle_dhl') {
      await db
        .prepare('UPDATE work_orders SET dhl_booked = CASE WHEN dhl_booked = 1 THEN 0 ELSE 1 END WHERE id = ?')
        .bind(data.woId)
        .run()
      await notifyCrmWebhook(db, 'ghl.dhl_courier_toggled', { woId: data.woId })
      return { ok: true }
    }

    if (data.action === 'toggle_frozen') {
      await db
        .prepare('UPDATE work_orders SET frozen = CASE WHEN frozen = 1 THEN 0 ELSE 1 END WHERE id = ?')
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

    if (data.action === 'restore') {
      const o = data.order
      await db
        .prepare(
          `INSERT OR REPLACE INTO work_orders
          (id, part_number, customer, material, machine_type, machine_code, priority, qty, qty_ok, qty_nok, setup_min, cycle_min, actual_min, steel_lead_days, coop_days, due_days, frozen, steel_ordered, dhl_booked, qc_verified, wz_issued, unit_price_pln, ghl_stage, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          o.id,
          o.part_number,
          o.customer,
          o.material,
          o.machine_type,
          o.machine_code,
          o.priority,
          o.qty,
          o.qty_ok,
          o.qty_nok,
          o.setup_min,
          o.cycle_min,
          o.actual_min,
          o.steel_lead_days,
          o.coop_days,
          o.due_days,
          o.frozen,
          o.steel_ordered,
          o.dhl_booked,
          o.qc_verified,
          o.wz_issued,
          o.unit_price_pln,
          o.ghl_stage,
          o.status,
          o.created_at,
        )
        .run()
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
        | { action: 'create'; id: string; machineType: string; label: string; axes: string; pmIntervalHours?: number }
        | { action: 'reset_pm'; id: string }
        | { action: 'delete'; id: string },
    ) => input,
  )
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)
    if (data.action === 'create') {
      const cleanId = data.id.trim().toUpperCase() || `GN-${Math.floor(10 + Math.random() * 90)}`
      await db
        .prepare(
          'INSERT OR REPLACE INTO machines (id, machine_type, label, axes, online, run_hours, pm_interval_hours) VALUES (?, ?, ?, ?, 1, 0, ?)',
        )
        .bind(cleanId, data.machineType.trim(), data.label.trim() || cleanId, data.axes.trim() || 'Standard', data.pmIntervalHours ?? 420)
        .run()
      return { ok: true, id: cleanId }
    }
    if (data.action === 'reset_pm') {
      await db.batch([
        db.prepare('UPDATE machines SET run_hours = 0, online = 1 WHERE id = ?').bind(data.id),
        db.prepare("UPDATE maintenance_alerts SET status = 'closed' WHERE machine_id = ?").bind(data.id),
      ])
      return { ok: true }
    }
    await db.prepare('DELETE FROM machines WHERE id = ?').bind(data.id).run()
    return { ok: true }
  })

export const submitMachineAlert = createServerFn({ method: 'POST' })
  .validator(
    (input: { machineId: string; operatorCode: string; severity: 'blue' | 'red'; symptom: string; pfWindowHours?: number }) => input,
  )
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)
    const id = `PF-${Math.floor(100 + Math.random() * 900)}`
    const hhmm = new Date().toTimeString().slice(0, 5)
    await db
      .prepare(
        'INSERT INTO maintenance_alerts (id, machine_id, operator_code, severity, symptom, pf_window_hours, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(id, data.machineId, data.operatorCode, data.severity, data.symptom.trim(), data.pfWindowHours ?? (data.severity === 'red' ? 36 : 96), 'open', hhmm)
      .run()
    await notifyCrmWebhook(db, 'ghl.machine_pf_warning', {
      alertId: id,
      machineId: data.machineId,
      severity: data.severity,
      symptom: data.symptom,
    })
    return readMobileSnapshot(db)
  })

export const resolveMachineAlert = createServerFn({ method: 'POST' })
  .validator((input: { alertId: string }) => input)
  .handler(async ({ data }) => {
    const db = env.DB
    await ensureDbReady(db)
    await db.prepare("UPDATE maintenance_alerts SET status = 'closed' WHERE id = ?").bind(data.alertId).run()
    return { ok: true }
  })

// ---------------------------------------------------------------------------
// Server Functions — Screen 3: Hala, OEE, Karta Pracy & Comarch Bridge
// ---------------------------------------------------------------------------
export async function readMobileSnapshot(db: D1Database): Promise<MobileSnapshotResponse> {
  await ensureDbReady(db)
  let timer = await db
    .prepare('SELECT * FROM active_timers WHERE terminal_id = ?')
    .bind('TERM-01')
    .first<ActiveTimerRow>()

  const nowMs = Date.now()
  if (!timer || timer.started_at_ms <= 0 || nowMs - timer.started_at_ms > 12 * 3600 * 1000) {
    const firstWo = await db.prepare('SELECT id, machine_code FROM work_orders ORDER BY priority ASC LIMIT 1').first<{ id: string; machine_code: string }>()
    const initialStart = nowMs - 14 * 60 * 1000 - 22 * 1000
    const woId = firstWo?.id ?? 'ZL-BRAK'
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

  const [woRes, evRes, machRes, alertRes] = await Promise.all([
    db.prepare('SELECT * FROM work_orders ORDER BY priority ASC, created_at ASC').all<WorkOrderRow>(),
    db.prepare('SELECT * FROM time_events ORDER BY id DESC LIMIT 40').all<TimeEventRow>(),
    db.prepare('SELECT id, machine_type, label, axes, online, run_hours, pm_interval_hours FROM machines ORDER BY id ASC').all<MachineRow>(),
    db.prepare("SELECT * FROM maintenance_alerts WHERE status = 'open' ORDER BY id DESC").all<MaintenanceAlertRow>(),
  ])

  const workOrders = woRes.results || []
  const timeEvents = evRes.results || []
  const machines = machRes.results || []
  const alerts = alertRes.results || []

  return {
    server_now_ms: nowMs,
    active_timer: timer,
    work_orders: workOrders,
    time_events: timeEvents,
    machines,
    maintenance_alerts: alerts,
    oee: computeOeeAndProductivity(machines, workOrders, timeEvents),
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

    if (prev && prev.started_at_ms > 0 && prev.wo_id !== 'ZL-BRAK') {
      const durMin = Number(Math.max(0.2, (nowMs - prev.started_at_ms) / 60000).toFixed(2))
      const hhmm = new Date(nowMs).toTimeString().slice(0, 5)
      await db.batch([
        db
          .prepare(
            'INSERT INTO time_events (wo_id, operator_code, machine_code, operation_num, activity, duration_min, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(prev.wo_id, prev.operator_code, prev.machine_code, prev.operation_num, prev.activity, durMin, 'online', hhmm),
        db.prepare('UPDATE work_orders SET actual_min = ROUND(actual_min + ?, 2) WHERE id = ?').bind(durMin, prev.wo_id),
        db.prepare('UPDATE machines SET run_hours = ROUND(run_hours + ?, 2) WHERE id = ?').bind(durMin / 60, prev.machine_code),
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
      stmts.push(db.prepare('UPDATE machines SET run_hours = ROUND(run_hours + ?, 2) WHERE id = ?').bind(dur / 60, ev.machineCode))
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

    const okCount = Math.max(0, Math.round(data.qtyOk))
    const nokCount = Math.max(0, Math.round(data.qtyNok))

    await db
      .prepare(
        "UPDATE work_orders SET qty_ok = ?, qty_nok = ?, qc_verified = 1, wz_issued = 1, ghl_stage = 'Gotowe do fakturowania', status = 'completed' WHERE id = ?",
      )
      .bind(okCount, nokCount, data.woId)
      .run()

    // Close the Quoted-vs-Real feedback loop (Porównanie czasów) into historical_parts
    const finishedWo = await db.prepare('SELECT * FROM work_orders WHERE id = ?').bind(data.woId).first<WorkOrderRow>()
    if (finishedWo && okCount > 0) {
      const realUnitCncMin = Number((Math.max(0.2, (finishedWo.actual_min - finishedWo.setup_min) / okCount)).toFixed(2))
      await db
        .prepare('UPDATE historical_parts SET actual_cnc_min = ? WHERE part_number = ?')
        .bind(realUnitCncMin, finishedWo.part_number)
        .run()
    }

    const wzNumber = `WZ/2026/${data.woId.replace(/^[A-Z]+-/, '')}`
    await notifyCrmWebhook(db, 'ghl.shipping_wz_issued', {
      woId: data.woId,
      wzNumber,
      qtyOk: okCount,
      qtyNok: nokCount,
      ghlPipelineStage: 'Gotowe do fakturowania / Comarch ERP',
    })

    const snapshot = await readMobileSnapshot(db)
    const comarchXml = buildComarchExportPayload(snapshot.work_orders)
    return { ...snapshot, wz_number: wzNumber, comarch_xml: comarchXml }
  })
