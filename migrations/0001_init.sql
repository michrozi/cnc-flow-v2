CREATE TABLE IF NOT EXISTS system_meta (
  key TEXT PRIMARY KEY,
  val TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS intake_documents (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  pdf_name TEXT NOT NULL,
  sheet_name TEXT,
  static_url TEXT,
  is_preset INTEGER NOT NULL DEFAULT 0,
  parsed_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS intake_pdf_chunks (
  doc_id TEXT NOT NULL,
  chunk_idx INTEGER NOT NULL,
  b64_data TEXT NOT NULL,
  PRIMARY KEY (doc_id, chunk_idx)
);

CREATE TABLE IF NOT EXISTS historical_parts (
  id TEXT PRIMARY KEY,
  part_number TEXT NOT NULL,
  customer TEXT NOT NULL,
  material TEXT NOT NULL,
  category TEXT NOT NULL,
  dimensions TEXT NOT NULL,
  mass_kg REAL NOT NULL DEFAULT 0.5,
  setup_min REAL NOT NULL,
  prog_min REAL NOT NULL,
  lathe_min REAL NOT NULL,
  mill_min REAL NOT NULL,
  quoted_cnc_min REAL,
  actual_cnc_min REAL,
  actual_prog_min REAL,
  unit_price_pln REAL NOT NULL,
  vec_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS machines (
  id TEXT PRIMARY KEY,
  machine_type TEXT NOT NULL,
  label TEXT NOT NULL,
  axes TEXT NOT NULL,
  online INTEGER NOT NULL DEFAULT 1,
  run_hours REAL NOT NULL DEFAULT 120,
  pm_interval_hours REAL NOT NULL DEFAULT 400
);

CREATE TABLE IF NOT EXISTS maintenance_alerts (
  id TEXT PRIMARY KEY,
  machine_id TEXT NOT NULL,
  operator_code TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'blue',
  symptom TEXT NOT NULL,
  pf_window_hours INTEGER NOT NULL DEFAULT 48,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS work_orders (
  id TEXT PRIMARY KEY,
  part_number TEXT NOT NULL,
  customer TEXT NOT NULL,
  material TEXT NOT NULL,
  machine_type TEXT NOT NULL,
  machine_code TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 50,
  qty INTEGER NOT NULL,
  qty_ok INTEGER NOT NULL DEFAULT 0,
  qty_nok INTEGER NOT NULL DEFAULT 0,
  setup_min REAL NOT NULL,
  cycle_min REAL NOT NULL,
  actual_min REAL NOT NULL DEFAULT 0,
  steel_lead_days INTEGER NOT NULL DEFAULT 7,
  coop_days INTEGER NOT NULL DEFAULT 0,
  due_days INTEGER NOT NULL DEFAULT 10,
  frozen INTEGER NOT NULL DEFAULT 0,
  steel_ordered INTEGER NOT NULL DEFAULT 0,
  dhl_booked INTEGER NOT NULL DEFAULT 0,
  qc_verified INTEGER NOT NULL DEFAULT 0,
  wz_issued INTEGER NOT NULL DEFAULT 0,
  unit_price_pln REAL NOT NULL DEFAULT 0,
  ghl_stage TEXT NOT NULL DEFAULT 'W produkcji',
  status TEXT NOT NULL DEFAULT 'queued',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS active_timers (
  terminal_id TEXT PRIMARY KEY,
  wo_id TEXT NOT NULL,
  operator_code TEXT NOT NULL,
  machine_code TEXT NOT NULL,
  operation_num INTEGER NOT NULL,
  activity TEXT NOT NULL,
  started_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS time_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wo_id TEXT NOT NULL,
  operator_code TEXT NOT NULL,
  machine_code TEXT NOT NULL,
  operation_num INTEGER NOT NULL,
  activity TEXT NOT NULL,
  duration_min REAL NOT NULL,
  source TEXT NOT NULL DEFAULT 'online',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pipeline_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stream_topic TEXT NOT NULL,
  ref_code TEXT NOT NULL,
  payload_summary TEXT NOT NULL,
  latency_ms INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
