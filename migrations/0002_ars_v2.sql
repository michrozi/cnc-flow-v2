-- ARS Polska v2 Schema: CRM Inquiries, Reactivation, Work Centers, Materials, Co-op,
-- Redacted Real Drawings, Finished vs Blank Parts, Quotes, Knowledge Base Jobs,
-- Phase 2 Planning, Operator APK, QC, WZ & Comarch Export.

CREATE TABLE IF NOT EXISTS ars_settings (
  key TEXT PRIMARY KEY,
  val_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ars_work_centers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  shifts INTEGER NOT NULL DEFAULT 2,
  hours_per_shift REAL NOT NULL DEFAULT 7.5,
  rate_pln_h REAL NOT NULL DEFAULT 220,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS ars_materials (
  code TEXT PRIMARY KEY,
  family TEXT NOT NULL,
  density REAL NOT NULL,
  pln_kg REAL NOT NULL,
  supplier TEXT NOT NULL,
  stock_note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS ars_coop_services (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  price_pln REAL NOT NULL,
  lead_days INTEGER NOT NULL DEFAULT 5,
  supplier_code TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ars_clients (
  code TEXT PRIMARY KEY,
  segment TEXT NOT NULL,
  dhl_default INTEGER NOT NULL DEFAULT 1,
  payment_terms TEXT NOT NULL DEFAULT '30 dni',
  last_order_at TEXT,
  reactivation_status TEXT NOT NULL DEFAULT 'aktywny',
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS ars_inquiries (
  id TEXT PRIMARY KEY,
  client_code TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_summary TEXT NOT NULL DEFAULT '',
  received_at TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'zapytanie',
  stage TEXT NOT NULL DEFAULT 'nowe',
  due_quote_at TEXT,
  followup_at TEXT,
  outcome TEXT NOT NULL DEFAULT 'w_toku',
  outcome_note TEXT NOT NULL DEFAULT '',
  part_id TEXT,
  quote_id TEXT,
  ghl_opportunity_id TEXT
);

CREATE TABLE IF NOT EXISTS ars_parts (
  id TEXT PRIMARY KEY,
  article TEXT NOT NULL,
  title TEXT NOT NULL,
  client_code TEXT NOT NULL,
  part_class TEXT NOT NULL,
  material TEXT,
  material_family TEXT NOT NULL DEFAULT 'konstrukcyjna',
  finished_json TEXT NOT NULL,
  blank_json TEXT NOT NULL,
  features_json TEXT NOT NULL,
  bom_json TEXT NOT NULL DEFAULT '[]',
  conflicts_json TEXT NOT NULL DEFAULT '[]',
  source_flags_json TEXT NOT NULL DEFAULT '{}',
  net_kg REAL,
  gross_kg REAL,
  preview_url TEXT,
  files_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ars_quotes (
  id TEXT PRIMARY KEY,
  inquiry_id TEXT,
  part_id TEXT NOT NULL,
  programming_min REAL NOT NULL DEFAULT 45,
  repeat_order INTEGER NOT NULL DEFAULT 0,
  routing_json TEXT NOT NULL,
  karta_json TEXT NOT NULL,
  tiers_json TEXT NOT NULL,
  selected_qty INTEGER NOT NULL DEFAULT 10,
  convention_json TEXT NOT NULL,
  lead_days INTEGER NOT NULL DEFAULT 14,
  warranty_terms TEXT NOT NULL DEFAULT '12 mies. gwarancji jakości wykonania',
  payment_terms TEXT NOT NULL DEFAULT '30 dni',
  status TEXT NOT NULL DEFAULT 'robocza',
  approved_by TEXT,
  sent_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ars_jobs (
  id TEXT PRIMARY KEY,
  part_id TEXT,
  article TEXT NOT NULL,
  title TEXT NOT NULL,
  client_code TEXT NOT NULL,
  part_class TEXT NOT NULL,
  material TEXT NOT NULL,
  material_family TEXT NOT NULL,
  dimensions_summary TEXT NOT NULL,
  main_dim_mm REAL NOT NULL DEFAULT 100,
  second_dim_mm REAL NOT NULL DEFAULT 50,
  thickness_or_wall_mm REAL NOT NULL DEFAULT 5,
  net_mass_kg REAL NOT NULL DEFAULT 0.5,
  holes_count INTEGER NOT NULL DEFAULT 0,
  bends_count INTEGER NOT NULL DEFAULT 0,
  qty INTEGER NOT NULL DEFAULT 1,
  quoted_price_pln REAL,
  quoted_cnc_min REAL,
  quoted_prog_min REAL,
  real_cnc_min REAL,
  real_prog_min REAL,
  real_setup_min REAL,
  times_source TEXT NOT NULL DEFAULT 'zalozenie',
  preview_url TEXT,
  notes TEXT NOT NULL DEFAULT '',
  finished_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ars_campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  target_segment TEXT NOT NULL,
  showcase_job_ids TEXT NOT NULL DEFAULT '[]',
  subject_template TEXT NOT NULL,
  body_template TEXT NOT NULL,
  sent_count INTEGER NOT NULL DEFAULT 0,
  reply_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'gotowa',
  last_sent_at TEXT
);

CREATE TABLE IF NOT EXISTS ars_work_orders (
  id TEXT PRIMARY KEY,
  quote_id TEXT,
  part_id TEXT,
  article TEXT NOT NULL,
  title TEXT NOT NULL,
  client_code TEXT NOT NULL,
  material TEXT NOT NULL,
  work_center_type TEXT NOT NULL,
  machine_code TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 50,
  qty INTEGER NOT NULL,
  qty_ok INTEGER NOT NULL DEFAULT 0,
  qty_nok INTEGER NOT NULL DEFAULT 0,
  setup_min REAL NOT NULL,
  prog_min REAL NOT NULL DEFAULT 45,
  cycle_min REAL NOT NULL,
  actual_cnc_min REAL NOT NULL DEFAULT 0,
  actual_prog_min REAL NOT NULL DEFAULT 0,
  actual_setup_min REAL NOT NULL DEFAULT 0,
  start_in_days INTEGER NOT NULL DEFAULT 2,
  due_days INTEGER NOT NULL DEFAULT 10,
  steel_lead_days INTEGER NOT NULL DEFAULT 7,
  coop_days INTEGER NOT NULL DEFAULT 0,
  frozen INTEGER NOT NULL DEFAULT 0,
  steel_ordered INTEGER NOT NULL DEFAULT 0,
  dhl_booked INTEGER NOT NULL DEFAULT 0,
  qc_verified INTEGER NOT NULL DEFAULT 0,
  wz_number TEXT,
  unit_price_pln REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'w_kolejce',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ars_absences (
  id TEXT PRIMARY KEY,
  operator_code TEXT NOT NULL,
  kind TEXT NOT NULL,
  days_count INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS ars_breakdowns (
  id TEXT PRIMARY KEY,
  machine_code TEXT NOT NULL,
  operator_code TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'moze_pracowac',
  symptom TEXT NOT NULL,
  pf_window_hours INTEGER NOT NULL DEFAULT 48,
  status TEXT NOT NULL DEFAULT 'otwarta',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ars_time_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wo_id TEXT NOT NULL,
  operator_code TEXT NOT NULL,
  machine_code TEXT NOT NULL,
  operation_num INTEGER NOT NULL DEFAULT 1,
  activity TEXT NOT NULL,
  duration_min REAL NOT NULL,
  qty_done INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'apk',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ars_active_timers (
  terminal_id TEXT PRIMARY KEY,
  wo_id TEXT NOT NULL,
  operator_code TEXT NOT NULL,
  machine_code TEXT NOT NULL,
  operation_num INTEGER NOT NULL DEFAULT 1,
  activity TEXT NOT NULL,
  started_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ars_uploaded_previews (
  id TEXT PRIMARY KEY,
  mime TEXT NOT NULL DEFAULT 'image/png',
  b64_data TEXT NOT NULL,
  created_at TEXT NOT NULL
);
