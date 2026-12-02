import assert from 'node:assert/strict'
import { computeOeeAndOperators, solveShopSchedule, tendingRatioForCycle } from '../src/lib/planner'
import type { AbsenceRecord, BreakdownRecord, PlannerOrder, TimeEventRecord } from '../src/lib/planner'
import type { WorkCenter } from '../src/lib/pricing'

const WORK_CENTERS: WorkCenter[] = [
  { id: 'wc-lathe', name: 'Tokarki', type: 'lathe', count: 2, shifts: 2, hoursPerShift: 7.5, ratePlnH: 230, active: true },
  { id: 'wc-mill', name: 'Frezarki', type: 'mill', count: 7, shifts: 2, hoursPerShift: 7.5, ratePlnH: 250, active: true },
  { id: 'wc-saw', name: 'Piła', type: 'saw', count: 2, shifts: 2, hoursPerShift: 7.5, ratePlnH: 130, active: true },
  { id: 'wc-weld', name: 'Spawalnia', type: 'weld', count: 2, shifts: 1, hoursPerShift: 7.5, ratePlnH: 190, active: true },
]

const ORDER: PlannerOrder = {
  id: 'ZL-1',
  article: 'A-1',
  title: 'Test',
  clientCode: 'KTR-A',
  material: '1.4301',
  workCenterType: 'mill',
  machineCode: 'M1',
  priority: 50,
  qty: 40,
  qtyOk: 0,
  qtyNok: 0,
  setupMin: 30,
  progMin: 45,
  cycleMin: 6,
  actualCncMin: 0,
  actualProgMin: 0,
  actualSetupMin: 0,
  startInDays: 0,
  dueDays: 10,
  steelLeadDays: 7,
  coopDays: 0,
  frozen: false,
  steelOrdered: false,
  dhlBooked: false,
  qcVerified: false,
  wzNumber: null,
  unitPricePln: 100,
  status: 'w_kolejce',
}

const ONE_ABSENCE: AbsenceRecord[] = [
  { id: 'ABS-1', operatorCode: 'OP-04', kind: 'Urlop', daysCount: 3, note: '', active: true },
]

// 1. Base capacity comes from the work centres: 2 × 900 = 1800 and 7 × 900 = 6300 min/day.
const full = solveShopSchedule([ORDER], WORK_CENTERS, [], [], 'EDD', 6)
assert.equal(full.capacity.latheBaseMinDay, 1800)
assert.equal(full.capacity.millBaseMinDay, 6300)

// 2. One operator absence must NOT remove a proportional slice of machine minutes
//    (5 operators can still tend 7 mills at 1:2). The old model dropped mills to 4500.
assert.equal(full.capacity.activeOperators, 6)
const oneAbsent = solveShopSchedule([ORDER], WORK_CENTERS, ONE_ABSENCE, [], 'EDD', 6)
assert.equal(oneAbsent.capacity.activeOperators, 5)
assert.equal(oneAbsent.capacity.millAvailMinDay, 6300, 'absence must not scale machine minutes')

// 3. A stopped machine still reduces capacity by exactly one machine-worth of minutes.
const stopped: BreakdownRecord[] = [
  { id: 'AW-1', machineCode: 'M7', operatorCode: 'OP-1', severity: 'zatrzymac_maszyne', symptom: 'x', pfWindowHours: 8, status: 'otwarta', createdAt: '08:00' },
]
const withStop = solveShopSchedule([ORDER], WORK_CENTERS, [], stopped, 'EDD', 6)
assert.equal(withStop.capacity.millAvailMinDay, 5400)
assert.deepEqual(withStop.capacity.stoppedMachines, ['M7'])

// 4. Zero capacity must stay zero (no hidden 200/300 min floor).
const allStopped: BreakdownRecord[] = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7'].map((machineCode, i) => ({
  id: `AW-${i}`,
  machineCode,
  operatorCode: 'OP-1',
  severity: 'zatrzymac_maszyne' as const,
  symptom: 'x',
  pfWindowHours: 8,
  status: 'otwarta' as const,
  createdAt: '08:00',
}))
const dead = solveShopSchedule([ORDER], WORK_CENTERS, [], allStopped, 'EDD', 6)
assert.equal(dead.capacity.millAvailMinDay, 0)
assert.ok(dead.rows[0].endDay >= 999, 'no capacity → no plausible finish day')

// 5. Weld/bend/saw capacity is derived, not hardcoded 900 (2 welders × 1 shift × 7.5 h = 900).
const weldOrder: PlannerOrder = { ...ORDER, workCenterType: 'weld', cycleMin: 20 }
const weld = solveShopSchedule([weldOrder], WORK_CENTERS, [], [], 'EDD', 6)
// 30 + 20 × 40 = 830 min over 900 min/day → 0.9 day
assert.equal(weld.rows[0].totalNeedMin, 830)
assert.equal(weld.rows[0].endDay, 0.9)

// 6. A fully reported order (qty == qtyOk) must not still consume one piece of cycle time.
const done: PlannerOrder = { ...ORDER, qtyOk: 40 }
assert.equal(solveShopSchedule([done], WORK_CENTERS, [], [], 'EDD', 6).rows[0].totalNeedMin, 30)

// 7. Tending ratios: ≤5 min 1:1, 5–10 min 1:2, ≥10 min 1:3 (exact thirds).
assert.equal(tendingRatioForCycle(5).ratio, '1:1')
assert.equal(tendingRatioForCycle(5.1).ratio, '1:2')
assert.equal(tendingRatioForCycle(10).ratio, '1:3')
assert.ok(Math.abs(tendingRatioForCycle(10).opFactor - 1 / 3) < 1e-9)

// 8. OEE is bounded and programming time is treated as downtime (it was a Pareto loss but not downtime).
const events: TimeEventRecord[] = [
  { id: 1, woId: 'ZL-1', operatorCode: 'OP-1', machineCode: 'M1', operationNum: 1, activity: 'Produkcja', durationMin: 120, qtyDone: 20, note: '', source: 'apk', createdAt: '2026-12-01T08:00:00Z' },
  { id: 2, woId: 'ZL-1', operatorCode: 'OP-1', machineCode: 'M1', operationNum: 1, activity: 'Uzbrojenie', durationMin: 30, qtyDone: 0, note: '', source: 'apk', createdAt: '2026-12-01T07:00:00Z' },
  { id: 3, woId: 'ZL-1', operatorCode: 'OP-1', machineCode: 'M1', operationNum: 1, activity: 'Programowanie', durationMin: 45, qtyDone: 0, note: '', source: 'apk', createdAt: '2026-12-01T06:00:00Z' },
]
const oee = computeOeeAndOperators([{ ...ORDER, qtyOk: 20, qtyNok: 0 }], events)
const machine = oee.machines[0]
assert.equal(machine.plannedMin, 195) // 120 + 30 + 45, no invented 450-min floor
assert.ok(machine.availabilityPct > 0 && machine.availabilityPct <= 100)
assert.ok(machine.oeePct >= 0 && machine.oeePct <= 100)
assert.ok(machine.teepPct <= machine.oeePct)

console.log('PLANNER_TESTS_OK')
