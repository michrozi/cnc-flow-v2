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
  unit_price_pln REAL NOT NULL,
  vec_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS machines (
  id TEXT PRIMARY KEY,
  machine_type TEXT NOT NULL,
  label TEXT NOT NULL,
  axes TEXT NOT NULL,
  online INTEGER NOT NULL DEFAULT 1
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
  steel_lead_days INTEGER NOT NULL DEFAULT 5,
  coop_days INTEGER NOT NULL DEFAULT 0,
  steel_ordered INTEGER NOT NULL DEFAULT 0,
  qc_verified INTEGER NOT NULL DEFAULT 0,
  wz_issued INTEGER NOT NULL DEFAULT 0,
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

INSERT OR IGNORE INTO historical_parts (id, part_number, customer, material, category, dimensions, mass_kg, setup_min, prog_min, lathe_min, mill_min, quoted_cnc_min, unit_price_pln, vec_json) VALUES
  ('CAT-4102', 'TUBE-12x1.5-980', 'ACCT-104', '1.4571', 'tube_cnc', 'Ro 12x1.5 L=980mm', 0.391, 45, 55, 2.8, 3.6, 6.8, 56.20, '[1.0, 0.0, 0.15, 0.2, 0.12, 0.748, 1.346, 0.63]'),
  ('CAT-4188', 'TUBE-16x2.0-620', 'ACCT-104', '1.4541', 'tube_cnc', 'Ro 16x2.0 L=620mm', 0.435, 40, 60, 2.6, 3.4, 6.2, 48.90, '[1.0, 0.0, 0.15, 0.2, 0.16, 0.698, 1.346, 0.55]'),
  ('CAT-7510', 'FRAME-S355-18M', 'ACCT-208', 'S355', 'welded_frame', '50x50x3 L=18400mm + RAL', 81.400, 90, 120, 0.0, 82.0, 80.0, 1285.00, '[0.0, 1.0, 0.25, 0.0, 1.40, 1.066, 0.700, 1.18]'),
  ('CAT-3014', 'MANIFOLD-6082-60', 'ACCT-312', '6082', 'milled_block', '60x50x45mm 5-Axis', 0.335, 50, 75, 0.0, 11.4, 12.0, 74.50, '[0.0, 0.0, 1.0, 0.0, 0.60, 0.444, 0.400, 1.24]'),
  ('CAT-9022', 'SPINDLE-42CR-40', 'ACCT-419', '42CrMo4', 'turned_shaft', 'Ø40x240mm 54HRC', 2.120, 45, 50, 9.2, 3.5, 13.0, 96.40, '[0.0, 0.0, 0.15, 1.0, 0.40, 0.595, 1.029, 1.10]'),
  ('CAT-2205', 'BUSH-304-24x18', 'ACCT-312', '1.4301', 'turned_bush', 'Ø24x18mm H7', 0.052, 25, 35, 3.8, 0.0, 3.5, 18.40, '[0.0, 0.0, 0.0, 1.0, 0.24, 0.314, 1.207, 0.48]'),
  ('CAT-5510', 'PIN-C45-10x32', 'ACCT-502', 'C45', 'turned_pin', 'Ø10x32mm h8', 0.019, 20, 25, 0.8, 0.0, 1.0, 4.90, '[0.0, 0.0, 0.0, 1.0, 0.10, 0.376, 0.700, 0.32]'),
  ('CAT-6140', 'PLATE-S355-180', 'ACCT-208', 'S355', 'milled_block', '180x140x12mm M10', 2.210, 35, 40, 0.0, 6.8, 7.0, 38.60, '[0.0, 0.0, 1.0, 0.0, 1.50, 0.564, 0.700, 0.63]');

INSERT OR IGNORE INTO machines (id, machine_type, label, axes, online) VALUES
  ('L1', 'lathe', 'CNC Turn-Mill L1', 'C/Y Ø320', 1),
  ('L2', 'lathe', 'CNC Lathe L2', '2-Ax Ø250', 1),
  ('M1', 'mill', 'VMC Mill M1', '3-Ax 1600x700', 1),
  ('M2', 'mill', '5-Axis Center M2', '5-Ax Ø650', 1),
  ('M3', 'mill', 'VMC Mill M3', '4-Ax 1000x550', 1),
  ('M4', 'mill', 'VMC Mill M4', '3-Ax 1000x550', 1),
  ('M5', 'mill', 'High-Speed Mill M5', '3-Ax 800x500', 1),
  ('M6', 'mill', 'Horizontal Mill M6', '4-Ax Pallet', 1),
  ('M7', 'mill', 'VMC Mill M7', '3-Ax 1200x600', 0);

INSERT OR IGNORE INTO work_orders (id, part_number, customer, material, machine_type, machine_code, priority, qty, qty_ok, qty_nok, setup_min, cycle_min, actual_min, steel_lead_days, coop_days, steel_ordered, qc_verified, wz_issued, status, created_at) VALUES
  ('WO-4410', 'DWG-4410-TUBE', 'ACCT-104', '1.4571', 'mill', 'M2', 10, 40, 19, 1, 45, 7.2, 91.0, 5, 0, 0, 0, 0, 'running', '2026-11-25T07:15:00Z'),
  ('WO-7820', 'DWG-7820-FRAME', 'ACCT-208', 'S355', 'mill', 'M1', 20, 6, 0, 0, 95, 86.0, 0.0, 8, 5, 0, 0, 0, 'queued', '2026-11-25T08:40:00Z'),
  ('WO-9150', 'DWG-9150-SHAFT', 'ACCT-419', '42CrMo4', 'lathe', 'L1', 30, 35, 0, 0, 45, 12.4, 0.0, 6, 4, 1, 0, 0, 'queued', '2026-11-25T09:10:00Z'),
  ('WO-3090', 'DWG-3090-BLOCK', 'ACCT-312', '6082', 'mill', 'M2', 40, 50, 0, 0, 55, 11.8, 0.0, 3, 3, 1, 0, 0, 'queued', '2026-11-25T10:05:00Z'),
  ('WO-6140', 'PLATE-S355-180', 'ACCT-208', 'S355', 'mill', 'M3', 50, 80, 0, 0, 35, 6.8, 0.0, 4, 0, 1, 0, 0, 'queued', '2026-11-25T11:20:00Z'),
  ('WO-2205', 'BUSH-304-24x18', 'ACCT-312', '1.4301', 'lathe', 'L2', 60, 120, 120, 0, 25, 3.8, 476.0, 4, 0, 1, 1, 1, 'completed', '2026-11-24T14:20:00Z'),
  ('WO-5510', 'PIN-C45-10x32', 'ACCT-502', 'C45', 'lathe', 'L2', 70, 250, 0, 0, 20, 1.1, 0.0, 2, 0, 1, 0, 0, 'queued', '2026-11-25T12:00:00Z'),
  ('WO-4188', 'TUBE-16x2.0-620', 'ACCT-104', '1.4541', 'mill', 'M4', 80, 65, 0, 0, 40, 6.2, 0.0, 5, 0, 0, 0, 0, 'queued', '2026-11-25T13:15:00Z');

INSERT OR IGNORE INTO active_timers (terminal_id, wo_id, operator_code, machine_code, operation_num, activity, started_at_ms) VALUES
  ('TERM-01', 'WO-4410', 'OP-01', 'M2', 1, 'Produkcja', 0);

INSERT OR IGNORE INTO time_events (id, wo_id, operator_code, machine_code, operation_num, activity, duration_min, source, created_at) VALUES
  (1, 'WO-4410', 'OP-01', 'M2', 1, 'Uzbrojenie', 35.0, 'online', '07:05'),
  (2, 'WO-4410', 'OP-01', 'M2', 1, 'Programowanie', 20.0, 'online', '07:40'),
  (3, 'WO-4410', 'OP-01', 'M2', 1, 'Produkcja', 36.0, 'online', '08:16'),
  (4, 'WO-2205', 'OP-02', 'L2', 1, 'Produkcja', 142.5, 'online', '06:55');
