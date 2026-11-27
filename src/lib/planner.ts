/** ARS Polska Finite-Capacity Planner (MPS/MRP), 1:1 / 1:2 / 1:3 Operator Tending,
 *  Absences & Breakdowns, -7d Steel Alerts, OEE = A × P × Q (separated from TEEP),
 *  Six Big Losses Pareto, and Monthly Operator Productivity Engine. */

import type { WorkCenter } from './pricing'

export interface PlannerOrder {
  id: string
  article: string
  title: string
  clientCode: string
  material: string
  workCenterType: string
  machineCode: string
  priority: number
  qty: number
  qtyOk: number
  qtyNok: number
  setupMin: number
  progMin: number
  cycleMin: number
  actualCncMin: number
  actualProgMin: number
  actualSetupMin: number
  startInDays: number
  dueDays: number
  steelLeadDays: number
  coopDays: number
  frozen: boolean
  steelOrdered: boolean
  dhlBooked: boolean
  qcVerified: boolean
  wzNumber: string | null
  unitPricePln: number
  status: string
}

export interface AbsenceRecord {
  id: string
  operatorCode: string
  kind: string
  daysCount: number
  note: string
  active: boolean
}

export interface BreakdownRecord {
  id: string
  machineCode: string
  operatorCode: string
  severity: 'moze_pracowac' | 'zatrzymac_maszyne'
  symptom: string
  pfWindowHours: number
  status: 'otwarta' | 'zamknieta'
  createdAt: string
}

export interface TimeEventRecord {
  id: number
  woId: string
  operatorCode: string
  machineCode: string
  operationNum: number
  activity: string
  durationMin: number
  qtyDone: number
  note: string
  source: string
  createdAt: string
}

export type DispatchRule = 'EDD' | 'TOC' | 'SPT'

export interface CapacitySummary {
  latheBaseMinDay: number
  latheAvailMinDay: number
  millBaseMinDay: number
  millAvailMinDay: number
  activeOperators: number
  absentOperators: number
  stoppedMachines: string[]
  tendingNote: string
}

export interface ScheduledOrderRow {
  order: PlannerOrder
  totalNeedMin: number
  tendingRatio: '1:1' | '1:2' | '1:3'
  operatorNeedFactor: number
  startDay: number
  endDay: number
  finishWithCoopDay: number
  slackDays: number
  onTime: boolean
  steelAlert: boolean
  steelOrderInDays: number
  dhlAlert: boolean
}

export interface MachineOeeRow {
  machineCode: string
  workCenterType: string
  plannedMin: number
  runMin: number
  downtimeMin: number
  availabilityPct: number
  performancePct: number
  qualityPct: number
  oeePct: number
  teepPct: number
  status: 'wysoki' | 'typowy' | 'niski'
}

export interface OperatorProductivityRow {
  operatorCode: string
  productionMin: number
  setupMin: number
  programmingMin: number
  cuttingMin: number
  cleaningMin: number
  breakdownMin: number
  breakMin: number
  totalMin: number
  valueAddPct: number
}

export function tendingRatioForCycle(cycleMin: number): { ratio: '1:1' | '1:2' | '1:3'; opFactor: number } {
  if (cycleMin >= 10) return { ratio: '1:3', opFactor: 0.34 }
  if (cycleMin > 5) return { ratio: '1:2', opFactor: 0.5 }
  return { ratio: '1:1', opFactor: 1.0 }
}

export function solveShopSchedule(
  orders: PlannerOrder[],
  workCenters: WorkCenter[],
  absences: AbsenceRecord[],
  breakdowns: BreakdownRecord[],
  rule: DispatchRule = 'EDD',
  totalOperators = 6,
): { capacity: CapacitySummary; rows: ScheduledOrderRow[]; rccpLeadDays: number } {
  const latheWc = workCenters.find((w) => w.type === 'lathe' && w.active)
  const millWc = workCenters.find((w) => w.type === 'mill' && w.active)

  const lathePerMachine = latheWc ? latheWc.shifts * latheWc.hoursPerShift * 60 : 900
  const millPerMachine = millWc ? millWc.shifts * millWc.hoursPerShift * 60 : 900
  const latheCount = latheWc ? latheWc.count : 2
  const millCount = millWc ? millWc.count : 7

  const latheBaseMinDay = Math.round(latheCount * lathePerMachine)
  const millBaseMinDay = Math.round(millCount * millPerMachine)

  const stopped = breakdowns
    .filter((b) => b.status === 'otwarta' && b.severity === 'zatrzymac_maszyne')
    .map((b) => b.machineCode)

  const stoppedLathes = stopped.filter((m) => m.startsWith('L') || m.startsWith('T')).length
  const stoppedMills = stopped.filter((m) => m.startsWith('M') || m.startsWith('F')).length

  const absentCount = absences.filter((a) => a.active).length
  const activeOps = Math.max(1, totalOperators - absentCount)
  const opScale = Math.min(1, activeOps / Math.max(1, totalOperators))

  const latheAvailMinDay = Math.max(
    0,
    Math.round(Math.max(0, latheCount - stoppedLathes) * lathePerMachine * opScale),
  )
  const millAvailMinDay = Math.max(
    0,
    Math.round(Math.max(0, millCount - stoppedMills) * millPerMachine * opScale),
  )

  const openOrders = orders.filter((o) => o.status !== 'zakonczone')
  const sorted = [...openOrders].sort((a, b) => {
    if (a.frozen !== b.frozen) return a.frozen ? -1 : 1
    if (rule === 'EDD') return a.dueDays - b.dueDays || a.priority - b.priority
    if (rule === 'SPT') return a.cycleMin * a.qty - b.cycleMin * b.qty
    // TOC: bottleneck (mill/lathe highest load) first
    return b.setupMin + b.cycleMin * b.qty - (a.setupMin + a.cycleMin * a.qty)
  })

  const loadDayByType: Record<string, number> = {
    lathe: 0,
    mill: 0,
    weld: 0,
    bend: 0,
    saw: 0,
  }

  const rows: ScheduledOrderRow[] = sorted.map((order) => {
    const { ratio, opFactor } = tendingRatioForCycle(order.cycleMin)
    const remainingQty = Math.max(0, order.qty - order.qtyOk)
    const totalNeedMin = Math.round(order.setupMin + order.cycleMin * Math.max(1, remainingQty))

    const capPerDay =
      order.workCenterType === 'lathe'
        ? Math.max(200, latheAvailMinDay)
        : order.workCenterType === 'mill'
          ? Math.max(300, millAvailMinDay)
          : 900

    // Effective throughput adjusted slightly if 1:1 tending hits low-operator constraint
    const effectiveCap = ratio === '1:1' && activeOps <= 3 ? capPerDay * 0.78 : capPerDay
    const bucket = order.workCenterType in loadDayByType ? order.workCenterType : 'mill'
    const startDay = Math.max(0, Math.round(loadDayByType[bucket] * 10) / 10)
    const durationDays = Math.max(0.2, totalNeedMin / effectiveCap)
    const endDay = Math.round((startDay + durationDays) * 10) / 10
    loadDayByType[bucket] = endDay

    const finishWithCoopDay = Math.round((endDay + (order.coopDays || 0)) * 10) / 10
    const slackDays = Math.round((order.dueDays - finishWithCoopDay) * 10) / 10
    const steelOrderInDays = Math.round(startDay - (order.steelLeadDays || 7))
    const steelAlert = !order.steelOrdered && steelOrderInDays <= 7
    const dhlAlert = !order.dhlBooked && finishWithCoopDay <= 2

    return {
      order,
      totalNeedMin,
      tendingRatio: ratio,
      operatorNeedFactor: opFactor,
      startDay,
      endDay,
      finishWithCoopDay,
      slackDays,
      onTime: slackDays >= 0,
      steelAlert,
      steelOrderInDays,
      dhlAlert,
    }
  })

  const maxQueueDays = Math.max(1, Math.ceil(Math.max(loadDayByType.lathe, loadDayByType.mill, 1)))
  const rccpLeadDays = maxQueueDays + 7 // +7d standard steel lead buffer

  return {
    capacity: {
      latheBaseMinDay,
      latheAvailMinDay,
      millBaseMinDay,
      millAvailMinDay,
      activeOperators: activeOps,
      absentOperators: absentCount,
      stoppedMachines: stopped,
      tendingNote: `≤5 min: 1:1 · 5–10 min: 1:2 · ≥10 min: 1:3 (${activeOps}/${totalOperators} op. obecnych)`,
    },
    rows,
    rccpLeadDays,
  }
}

export function computeOeeAndOperators(
  orders: PlannerOrder[],
  events: TimeEventRecord[],
): {
  machines: MachineOeeRow[]
  lossesPareto: Array<{ category: string; minutes: number; pct: number }>
  operators: OperatorProductivityRow[]
} {
  const machineCodes = Array.from(
    new Set([...orders.map((o) => o.machineCode), ...events.map((e) => e.machineCode)]),
  ).sort()

  const lossMap: Record<string, number> = {
    'Przezbrojenie (Uzbrojenie)': 0,
    'Awarie i przestoje': 0,
    'Programowanie na maszynie': 0,
    'Sprzątanie i przerwy': 0,
    'Braki jakościowe (NOK)': 0,
  }

  const machines: MachineOeeRow[] = machineCodes.map((mc) => {
    const mEvents = events.filter((e) => e.machineCode === mc)
    const mOrders = orders.filter((o) => o.machineCode === mc)

    const prodMin = mEvents.filter((e) => e.activity === 'Produkcja').reduce((s, e) => s + e.durationMin, 0)
    const setupMin = mEvents.filter((e) => e.activity === 'Uzbrojenie').reduce((s, e) => s + e.durationMin, 0)
    const progMin = mEvents.filter((e) => e.activity === 'Programowanie').reduce((s, e) => s + e.durationMin, 0)
    const breakMin = mEvents.filter((e) => e.activity === 'Awaria').reduce((s, e) => s + e.durationMin, 0)
    const cleanMin = mEvents.filter((e) => e.activity === 'Sprzątanie' || e.activity === 'Przerwa').reduce((s, e) => s + e.durationMin, 0)

    lossMap['Przezbrojenie (Uzbrojenie)'] += setupMin
    lossMap['Awarie i przestoje'] += breakMin
    lossMap['Programowanie na maszynie'] += progMin
    lossMap['Sprzątanie i przerwy'] += cleanMin

    const downtimeMin = setupMin + breakMin + cleanMin
    const plannedMin = Math.max(prodMin + downtimeMin, 450)
    const runMin = Math.max(0, prodMin)
    const availability = plannedMin > 0 ? Math.min(1, runMin / plannedMin) : 0

    // Performance: Ideal Cycle Time * Total Count / Run Time
    const totalOk = mOrders.reduce((s, o) => s + o.qtyOk, 0)
    const totalNok = mOrders.reduce((s, o) => s + o.qtyNok, 0)
    const totalCount = totalOk + totalNok
    const idealMin = mOrders.reduce((s, o) => s + o.cycleMin * (o.qtyOk + o.qtyNok), 0)
    const nokLossMin = mOrders.reduce((s, o) => s + o.cycleMin * o.qtyNok, 0)
    lossMap['Braki jakościowe (NOK)'] += Math.round(nokLossMin)

    const performance = runMin > 0 && idealMin > 0 ? Math.min(1, idealMin / runMin) : runMin > 0 ? 0.88 : 0
    const quality = totalCount > 0 ? totalOk / totalCount : 1
    const oee = availability * performance * quality
    // TEEP uses total 2-shift calendar (900 min/day)
    const teep = oee * Math.min(1, plannedMin / 900)

    const oeePct = Math.round(oee * 1000) / 10
    return {
      machineCode: mc,
      workCenterType: mc.startsWith('L') ? 'Tokarka' : mc.startsWith('SPW') ? 'Spawalnia' : 'Frezarka',
      plannedMin: Math.round(plannedMin),
      runMin: Math.round(runMin),
      downtimeMin: Math.round(downtimeMin),
      availabilityPct: Math.round(availability * 1000) / 10,
      performancePct: Math.round(performance * 1000) / 10,
      qualityPct: Math.round(quality * 1000) / 10,
      oeePct,
      teepPct: Math.round(teep * 1000) / 10,
      status: oeePct >= 75 ? 'wysoki' : oeePct >= 55 ? 'typowy' : 'niski',
    }
  })

  const totalLoss = Math.max(1, Object.values(lossMap).reduce((a, b) => a + b, 0))
  const lossesPareto = Object.entries(lossMap)
    .map(([category, minutes]) => ({
      category,
      minutes: Math.round(minutes),
      pct: Math.round((minutes / totalLoss) * 1000) / 10,
    }))
    .sort((a, b) => b.minutes - a.minutes)

  const opCodes = Array.from(new Set(events.map((e) => e.operatorCode))).sort()
  const operators: OperatorProductivityRow[] = opCodes.map((op) => {
    const mine = events.filter((e) => e.operatorCode === op)
    const sum = (act: string) => Math.round(mine.filter((e) => e.activity === act).reduce((s, e) => s + e.durationMin, 0))
    const productionMin = sum('Produkcja')
    const setupMin = sum('Uzbrojenie')
    const programmingMin = sum('Programowanie')
    const cuttingMin = sum('Cięcie')
    const cleaningMin = sum('Sprzątanie')
    const breakdownMin = sum('Awaria')
    const breakMin = sum('Przerwa')
    const totalMin = Math.max(1, productionMin + setupMin + programmingMin + cuttingMin + cleaningMin + breakdownMin + breakMin)
    return {
      operatorCode: op,
      productionMin,
      setupMin,
      programmingMin,
      cuttingMin,
      cleaningMin,
      breakdownMin,
      breakMin,
      totalMin,
      valueAddPct: Math.round(((productionMin + cuttingMin) / totalMin) * 1000) / 10,
    }
  })

  return { machines, lossesPareto, operators }
}
