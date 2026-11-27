import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CloudOff,
  Download,
  FileCheck2,
  FileCode2,
  ListChecks,
  Lock,
  Play,
  RefreshCw,
  Scissors,
  Sparkles,
  Trash2,
  Wifi,
  Wrench,
} from 'lucide-react'
import { ArsLogo } from '#/components/ArsLogo'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { useDelayedBusy } from '#/components/ui/feedback'
import { Switch } from '#/components/ui/switch'
import { useAppPrefs } from '#/lib/i18n'
import { cn } from '#/lib/utils'
import {
  deleteTimeEvent,
  flushOfflineEvents,
  getMobileState,
  submitMachineAlert,
  submitMobileQc,
  switchMobileTimer,
  type ActiveTimerRow,
  type MachineRow,
  type MobileSnapshotResponse,
  type TimeEventRow,
  type WorkOrderRow,
} from '#/server/engine'

export const Route = createFileRoute('/mobile')({
  component: MobileTerminalPage,
})

const OFFLINE_STORAGE_KEY = 'ars_offline_queue_v2'

interface OfflinePacket {
  woId: string
  operatorCode: string
  machineCode: string
  operationNum: number
  activity: string
  durationMin: number
  createdAt: string
}

const OPERATORS = [
  { code: 'OP-01', pin: '1040' },
  { code: 'OP-02', pin: '2080' },
  { code: 'OP-03', pin: '3120' },
] as const

const ACTIVITIES = [
  { id: 'Produkcja', pl: 'Produkcja', en: 'Production' },
  { id: 'Uzbrojenie', pl: 'Uzbrojenie', en: 'Setup' },
  { id: 'Programowanie', pl: 'Programowanie', en: 'CAM / Offset' },
  { id: 'Cięcie', pl: 'Cięcie', en: 'Saw / Cut' },
  { id: 'Sprzątanie', pl: 'Sprzątanie', en: 'Cleaning / 5S' },
  { id: 'Awaria', pl: 'Awaria', en: 'Breakdown' },
] as const

const PF_SYMPTOMS = [
  'Wzrost drgań wrzeciona / hałas łożyska',
  'Przyspieszone zużycie płytki skrawającej',
  'Wyciek chłodziwa lub oleju hydraulicznego',
  'Odchyłka wymiarowa wymagająca korekty',
] as const

function translateActivity(act: string, t: (pl: string, en: string) => string): string {
  const found = ACTIVITIES.find((a) => a.id === act)
  if (found) return t(found.pl, found.en)
  if (act.includes('WZ')) return t('Kontrola QC + WZ', 'QC Sign-Off + WZ')
  return act
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const hh = String(Math.floor(s / 3600)).padStart(2, '0')
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function MobileTerminalPage() {
  const { t } = useAppPrefs()

  const [tab, setTab] = useState<'timer' | 'orders' | 'qc' | 'pf' | 'logs'>('timer')
  const [ownerTab, setOwnerTab] = useState<'oee' | 'variance' | 'operators'>('oee')
  const [locked, setLocked] = useState<boolean>(false)
  const [pinEntry, setPinEntry] = useState<string>('')
  const [pinError, setPinError] = useState<boolean>(false)

  const [offlineMode, setOfflineMode] = useState<boolean>(false)
  const [offlineQueue, setOfflineQueue] = useState<OfflinePacket[]>([])

  const [timer, setTimer] = useState<ActiveTimerRow | null>(null)
  const [orders, setOrders] = useState<WorkOrderRow[]>([])
  const [events, setEvents] = useState<TimeEventRow[]>([])
  const [machines, setMachines] = useState<MachineRow[]>([])
  const [oeeData, setOeeData] = useState<MobileSnapshotResponse['oee'] | null>(null)
  const [busy, setBusy] = useState<boolean>(false)
  const showBusy = useDelayedBusy(busy)
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  const [qcOk, setQcOk] = useState<number>(39)
  const [qcNok, setQcNok] = useState<number>(1)
  const [issuedWz, setIssuedWz] = useState<{ wz: string; woId: string; part: string; qtyOk: number; customer: string } | null>(
    null,
  )

  const [pfSeverity, setPfSeverity] = useState<'blue' | 'red'>('red')
  const [pfSymptom, setPfSymptom] = useState<string>(PF_SYMPTOMS[0])
  const [pfSubmittedId, setPfSubmittedId] = useState<string | null>(null)

  const applySnapshot = useCallback((snap: MobileSnapshotResponse) => {
    setTimer(snap.active_timer)
    setOrders(snap.work_orders)
    setEvents(snap.time_events)
    setMachines(snap.machines)
    setOeeData(snap.oee)
    const currentWo = snap.work_orders.find((w) => w.id === snap.active_timer.wo_id) ?? snap.work_orders[0]
    if (currentWo) {
      setQcOk(currentWo.qty_ok > 0 ? currentWo.qty_ok : Math.max(0, currentWo.qty - 1))
      setQcNok(currentWo.qty_nok)
    }
  }, [])

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(OFFLINE_STORAGE_KEY)
      if (raw) setOfflineQueue(JSON.parse(raw) as OfflinePacket[])
    } catch {
      // ignore
    }
    void (async () => {
      setBusy(true)
      try {
        const snap = await getMobileState()
        applySnapshot(snap)
      } finally {
        setBusy(false)
      }
    })()
  }, [applySnapshot])

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const persistOfflineQueue = (next: OfflinePacket[]) => {
    setOfflineQueue(next)
    window.localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(next))
  }

  const handleToggleOffline = async (nextOffline: boolean) => {
    setOfflineMode(nextOffline)
    if (!nextOffline && offlineQueue.length > 0) {
      setBusy(true)
      try {
        const snap = await flushOfflineEvents({
          data: {
            events: offlineQueue,
            latestTimer: timer
              ? {
                  woId: timer.wo_id,
                  operatorCode: timer.operator_code,
                  machineCode: timer.machine_code,
                  operationNum: timer.operation_num,
                  activity: timer.activity,
                  startedAtMs: timer.started_at_ms,
                }
              : undefined,
          },
        })
        persistOfflineQueue([])
        applySnapshot(snap)
      } finally {
        setBusy(false)
      }
    }
  }

  const handleSwitchState = async (patch: {
    woId?: string
    operatorCode?: string
    machineCode?: string
    operationNum?: number
    activity?: string
  }) => {
    if (!timer) return
    const nextTimer: ActiveTimerRow = {
      terminal_id: 'TERM-01',
      wo_id: patch.woId ?? timer.wo_id,
      operator_code: patch.operatorCode ?? timer.operator_code,
      machine_code: patch.machineCode ?? timer.machine_code,
      operation_num: patch.operationNum ?? timer.operation_num,
      activity: patch.activity ?? timer.activity,
      started_at_ms: Date.now(),
    }

    if (offlineMode) {
      const durMin = Number(Math.max(0.2, (Date.now() - timer.started_at_ms) / 60000).toFixed(2))
      const hhmm = new Date().toTimeString().slice(0, 5)
      const packet: OfflinePacket = {
        woId: timer.wo_id,
        operatorCode: timer.operator_code,
        machineCode: timer.machine_code,
        operationNum: timer.operation_num,
        activity: timer.activity,
        durationMin: durMin,
        createdAt: hhmm,
      }
      persistOfflineQueue([...offlineQueue, packet])
      setTimer(nextTimer)
      const wo = orders.find((w) => w.id === nextTimer.wo_id)
      if (wo) {
        setQcOk(wo.qty_ok > 0 ? wo.qty_ok : Math.max(0, wo.qty - 1))
        setQcNok(wo.qty_nok)
      }
      return
    }

    setBusy(true)
    try {
      const snap = await switchMobileTimer({
        data: {
          woId: nextTimer.wo_id,
          operatorCode: nextTimer.operator_code,
          machineCode: nextTimer.machine_code,
          operationNum: nextTimer.operation_num,
          activity: nextTimer.activity,
        },
      })
      applySnapshot(snap)
    } finally {
      setBusy(false)
    }
  }

  const handleVerifyPin = (code: string) => {
    const op = OPERATORS.find((o) => o.pin === code)
    if (op) {
      setLocked(false)
      setPinEntry('')
      setPinError(false)
      void handleSwitchState({ operatorCode: op.code })
    } else {
      setPinError(true)
      setPinEntry('')
    }
  }

  const activeWo = useMemo(
    () => orders.find((w) => w.id === timer?.wo_id) ?? orders[0] ?? null,
    [orders, timer],
  )

  const elapsedSec = timer ? Math.max(0, Math.floor((nowMs - timer.started_at_ms) / 1000)) : 0
  const clockStr = new Date(nowMs).toTimeString().slice(0, 5)

  const handleApproveQc = async () => {
    if (!activeWo || !timer) return
    setBusy(true)
    try {
      const res = await submitMobileQc({
        data: {
          woId: activeWo.id,
          qtyOk: qcOk,
          qtyNok: qcNok,
          operatorCode: timer.operator_code,
        },
      })
      applySnapshot(res)
      setIssuedWz({
        wz: res.wz_number,
        woId: activeWo.id,
        part: activeWo.part_number,
        qtyOk: qcOk,
        customer: activeWo.customer,
      })
    } finally {
      setBusy(false)
    }
  }

  const handleReportPf = async () => {
    if (!timer) return
    setBusy(true)
    try {
      const snap = await submitMachineAlert({
        data: {
          machineId: timer.machine_code,
          operatorCode: timer.operator_code,
          severity: pfSeverity,
          symptom: pfSymptom,
        },
      })
      applySnapshot(snap)
      setPfSubmittedId(snap.maintenance_alerts[0]?.id ?? 'PF')
    } finally {
      setBusy(false)
    }
  }

  const exportOperatorsCsv = () => {
    if (!oeeData) return
    const headers = [
      'Operator',
      'Produkcja_min',
      'Uzbrojenie_min',
      'Programowanie_CAM_min',
      'Ciecie_Sprzatanie_min',
      'Awaria_min',
      'Suma_min',
      'Sztuki_OK',
      'Braki_NOK',
      'Jakosc_pct',
    ]
    const rows = oeeData.operator_monthly.map((o) =>
      [
        o.operator_code,
        o.production_min,
        o.setup_min,
        o.cam_min,
        o.cutting_clean_min,
        o.breakdown_min,
        o.total_min,
        o.qty_ok,
        o.qty_nok,
        o.quality_pct,
      ].join(','),
    )
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'ARS_Polska_Raport_Operatorow.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const plannedTotalMin = activeWo ? Number((activeWo.setup_min + activeWo.qty * activeWo.cycle_min).toFixed(1)) : 0
  const liveActualMin = activeWo ? Number((activeWo.actual_min + elapsedSec / 60).toFixed(1)) : 0

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-3.5">
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="text-base font-semibold tracking-tight">
            {t('Karta pracy APK, analiza OEE i eksport WZ', 'Shop-Floor APK, OEE Diagnosis & WZ Export')}
          </h1>
          {oeeData && (
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              OEE: {oeeData.plant_oee_pct}% (A {oeeData.plant_availability_pct}% × P {oeeData.plant_performance_pct}% × Q{' '}
              {oeeData.plant_quality_pct}%)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {showBusy && <Badge variant="outline">{t('Synchronizacja...', 'Syncing...')}</Badge>}
          <label className="flex items-center gap-2 text-xs">
            <Switch checked={offlineMode} onCheckedChange={(v) => void handleToggleOffline(v)} />
            <span>{t('Bufor pracy offline (APK)', 'Offline Queue Mode (APK)')}</span>
          </label>
          {offlineQueue.length > 0 && (
            <Button
              variant="default"
              size="sm"
              disabled={busy}
              onClick={() => void handleToggleOffline(false)}
              className="h-7 text-xs"
            >
              <RefreshCw className="h-3 w-3" />
              <span>
                {t('Synchronizuj', 'Sync')} ({offlineQueue.length})
              </span>
            </Button>
          )}
          <a
            href="/api/comarch/export.xml"
            download="ARS_Polska_Comarch_WZ.xml"
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs font-medium transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <FileCode2 className="h-3.5 w-3.5 text-primary" />
            <span>{t('Eksport Comarch WZ (XML)', 'Comarch WZ XML')}</span>
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* LEFT: GHL NATIVE ANDROID APK OPERATOR TERMINAL */}
        <div className="lg:col-span-5 flex justify-center">
          <div className="w-[380px] h-[760px] rounded-[30px] border-[5px] border-zinc-800 bg-zinc-950 text-zinc-50 shadow-xl flex flex-col overflow-hidden select-none">
            <div className="flex items-center justify-between px-5 pt-3 pb-2 text-[11px] font-mono text-zinc-400">
              <span>{clockStr}</span>
              <span className="text-[10px] text-zinc-500">GHL Android APK</span>
              <div className="flex items-center gap-1.5">
                {offlineMode ? (
                  <span className="inline-flex items-center gap-1 text-amber-400">
                    <CloudOff className="h-3 w-3" />
                    <span>Bufor ({offlineQueue.length})</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <Wifi className="h-3 w-3" />
                    <span>Online</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5">
              <div className="flex items-center gap-2.5">
                <ArsLogo compact className="h-5 text-zinc-100" />
                <div>
                  <div className="text-xs font-semibold leading-none">{timer?.machine_code ?? 'M2'}</div>
                  <div className="font-mono text-[10px] text-zinc-400">{timer?.operator_code ?? 'OP-01'}</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setLocked((v) => !v)
                  setPinEntry('')
                  setPinError(false)
                }}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition-colors hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Lock className="h-3 w-3" />
                <span>{locked ? 'PIN' : t('Zmień PIN', 'Switch PIN')}</span>
              </button>
            </div>

            {locked ? (
              <div className="flex-1 flex flex-col justify-between p-5">
                <div className="space-y-3 text-center pt-4">
                  <div className="text-xs text-zinc-400">{t('Kod PIN karty pracownika', 'Enter Operator PIN')}</div>
                  <div className="flex justify-center gap-2.5 py-2">
                    {[0, 1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className={cn(
                          'h-3.5 w-3.5 rounded-full border',
                          pinEntry.length > i
                            ? 'bg-zinc-100 border-zinc-100'
                            : pinError
                              ? 'border-rose-500 bg-rose-500/20'
                              : 'border-zinc-700',
                        )}
                      />
                    ))}
                  </div>
                  {pinError && (
                    <div className="text-xs text-rose-400">{t('Nieprawidłowy kod PIN', 'Invalid PIN code')}</div>
                  )}
                  <div className="flex justify-center gap-1.5">
                    {OPERATORS.map((op) => (
                      <button
                        key={op.code}
                        type="button"
                        onClick={() => handleVerifyPin(op.pin)}
                        className="rounded border border-zinc-800 bg-zinc-900 px-2 py-1 font-mono text-[10px] text-zinc-300 transition-colors hover:border-zinc-600"
                      >
                        {op.code} ({op.pin})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 pb-4">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'].map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (key === 'C') {
                          setPinEntry('')
                          setPinError(false)
                        } else if (key === 'OK') {
                          handleVerifyPin(pinEntry)
                        } else if (pinEntry.length < 4) {
                          const next = pinEntry + key
                          setPinEntry(next)
                          if (next.length === 4) handleVerifyPin(next)
                        }
                      }}
                      className="h-14 rounded-xl border border-zinc-800 bg-zinc-900 font-mono text-base font-semibold transition-colors hover:bg-zinc-800"
                    >
                      {key}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {tab === 'timer' && activeWo && timer && (
                  <>
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-zinc-100">{activeWo.id}</span>
                        <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                          {activeWo.material} · {activeWo.qty} {t('szt.', 'pcs')}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-zinc-300 truncate">{activeWo.part_number}</div>

                      <div className="flex items-center gap-1.5 pt-1 overflow-x-auto">
                        {machines
                          .filter((m) => m.online)
                          .slice(0, 7)
                          .map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => void handleSwitchState({ machineCode: m.id })}
                              className={cn(
                                'rounded-md px-2 py-1 font-mono text-[11px] border transition-colors',
                                timer.machine_code === m.id
                                  ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-bold'
                                  : 'bg-zinc-950 text-zinc-400 border-zinc-800',
                              )}
                            >
                              {m.id}
                            </button>
                          ))}
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 pt-1">
                        {[1, 2, 3, 4].map((opNum) => (
                          <button
                            key={opNum}
                            type="button"
                            onClick={() => void handleSwitchState({ operationNum: opNum })}
                            className={cn(
                              'rounded-md py-1 font-mono text-[11px] border transition-colors',
                              timer.operation_num === opNum
                                ? 'border-[#e06331] bg-[#e06331]/20 text-zinc-100 font-semibold'
                                : 'border-zinc-800 bg-zinc-950 text-zinc-400',
                            )}
                          >
                            Op {opNum}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 py-4 px-4 text-center space-y-1">
                      <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-300">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                        <span>{translateActivity(timer.activity, t)}</span>
                      </div>
                      <div className="font-mono text-3xl font-bold tracking-tight tabular-nums text-zinc-50">
                        {formatDuration(elapsedSec)}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-400 tabular-nums">
                        {t('Założono', 'Planned')}: {plannedTotalMin}m · {t('Zarejestrowano', 'Logged')}: {liveActualMin}m
                      </div>
                    </div>

                    {/* All 6 Real ARS Polska Karta Pracy Activities */}
                    <div className="grid grid-cols-2 gap-2">
                      {ACTIVITIES.map((act) => {
                        const isCurrent = timer.activity === act.id
                        const isBreakdown = act.id === 'Awaria'
                        return (
                          <button
                            key={act.id}
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSwitchState({ activity: act.id })}
                            className={cn(
                              'flex flex-col items-start justify-between rounded-xl border p-3 h-18 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                              isCurrent
                                ? isBreakdown
                                  ? 'border-rose-500 bg-rose-500 text-white font-semibold'
                                  : 'border-zinc-100 bg-zinc-100 text-zinc-950 font-semibold'
                                : isBreakdown
                                  ? 'border-rose-500/40 bg-zinc-900 text-rose-300 hover:border-rose-500'
                                  : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-zinc-700',
                            )}
                          >
                            {act.id === 'Produkcja' ? (
                              <Play className="h-4 w-4" />
                            ) : act.id === 'Uzbrojenie' ? (
                              <Wrench className="h-4 w-4" />
                            ) : act.id === 'Programowanie' ? (
                              <RefreshCw className="h-4 w-4" />
                            ) : act.id === 'Cięcie' ? (
                              <Scissors className="h-4 w-4" />
                            ) : act.id === 'Sprzątanie' ? (
                              <Sparkles className="h-4 w-4" />
                            ) : (
                              <AlertTriangle className="h-4 w-4" />
                            )}
                            <span className="text-xs leading-tight">{t(act.pl, act.en)}</span>
                          </button>
                        )
                      })}
                    </div>
                  </>
                )}

                {tab === 'orders' && (
                  <div className="space-y-2">
                    {orders.map((wo) => {
                      const isCurrent = wo.id === timer?.wo_id
                      return (
                        <button
                          key={wo.id}
                          type="button"
                          onClick={() => {
                            void handleSwitchState({ woId: wo.id, machineCode: wo.machine_code })
                            setTab('timer')
                          }}
                          className={cn(
                            'w-full rounded-xl border p-3 text-left transition-colors',
                            isCurrent
                              ? 'border-zinc-200 bg-zinc-900'
                              : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700',
                          )}
                        >
                          <div className="flex items-center justify-between font-mono text-xs">
                            <span className="font-bold text-zinc-100">{wo.id}</span>
                            <span className="text-[11px] text-zinc-400">
                              {wo.machine_code} · {wo.qty} {t('szt.', 'pcs')}
                            </span>
                          </div>
                          <div className="font-mono text-xs text-zinc-300 mt-0.5">{wo.part_number}</div>
                          <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400 mt-1.5">
                            <span>
                              {wo.customer} · {wo.material}
                            </span>
                            <span>{wo.status}</span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}

                {tab === 'qc' && activeWo && (
                  <div className="space-y-3.5">
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3.5 space-y-1">
                      <div className="font-mono text-xs font-bold">
                        {activeWo.id} · {activeWo.part_number}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-400">
                        {activeWo.customer} · {t('Partia zlecenia', 'Order Batch')}: {activeWo.qty} {t('szt.', 'pcs')}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3 space-y-2">
                        <div className="text-[11px] text-zinc-400">{t('Sztuki zgodne (OK)', 'Good (OK)')}</div>
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setQcOk((v) => Math.max(0, v - 1))}
                            className="h-8 w-8 rounded-lg border border-zinc-700 bg-zinc-950 font-mono text-sm"
                          >
                            -
                          </button>
                          <span className="font-mono text-lg font-bold text-emerald-400 tabular-nums">{qcOk}</span>
                          <button
                            type="button"
                            onClick={() => setQcOk((v) => v + 1)}
                            className="h-8 w-8 rounded-lg border border-zinc-700 bg-zinc-950 font-mono text-sm"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3 space-y-2">
                        <div className="text-[11px] text-zinc-400">{t('Niezgodne (NOK)', 'Scrap (NOK)')}</div>
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setQcNok((v) => Math.max(0, v - 1))}
                            className="h-8 w-8 rounded-lg border border-zinc-700 bg-zinc-950 font-mono text-sm"
                          >
                            -
                          </button>
                          <span className="font-mono text-lg font-bold text-rose-400 tabular-nums">{qcNok}</span>
                          <button
                            type="button"
                            onClick={() => setQcNok((v) => v + 1)}
                            className="h-8 w-8 rounded-lg border border-zinc-700 bg-zinc-950 font-mono text-sm"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busy || offlineMode}
                      onClick={() => void handleApproveQc()}
                      className="w-full rounded-xl bg-[#e06331] py-3.5 text-xs font-semibold text-zinc-950 transition-colors hover:opacity-90 disabled:opacity-40"
                    >
                      {t('Zatwierdź kontrolę jakości i wystaw WZ', 'Approve QC & Issue WZ')}
                    </button>

                    {issuedWz && (
                      <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 font-mono text-xs space-y-1.5">
                        <div className="flex items-center justify-between text-emerald-300 font-bold">
                          <span>{issuedWz.wz}</span>
                          <CheckCircle2 className="h-4 w-4" />
                        </div>
                        <div className="text-zinc-300">
                          {issuedWz.part} · OK: {issuedWz.qtyOk} → {issuedWz.customer}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {t('Zaktualizowano bazę wiedzy i plik eksportu Comarch ERP', 'Synced to Knowledge Base & Comarch XML')}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {tab === 'pf' && timer && (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3 space-y-1">
                      <div className="text-xs font-semibold text-zinc-100">
                        {t('Wczesne zgłoszenie usterki P-F', 'Report Machine Abnormality (P-F)')}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        {t('Maszyna', 'Machine')}: <span className="font-mono text-zinc-200">{timer.machine_code}</span> ·{' '}
                        {t('Zanim dojdzie do postoju awaryjnego', 'Before functional breakdown')}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPfSeverity('blue')}
                        className={cn(
                          'rounded-lg border p-2.5 text-left text-xs transition-colors',
                          pfSeverity === 'blue'
                            ? 'border-sky-400 bg-sky-500/15 text-sky-200 font-semibold'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400',
                        )}
                      >
                        <div>{t('Etykieta niebieska', 'Blue Tag')}</div>
                        <div className="text-[10px] opacity-80">{t('Regulacja / uszczelka', 'Minor adjustment')}</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPfSeverity('red')}
                        className={cn(
                          'rounded-lg border p-2.5 text-left text-xs transition-colors',
                          pfSeverity === 'red'
                            ? 'border-rose-400 bg-rose-500/15 text-rose-200 font-semibold'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400',
                        )}
                      >
                        <div>{t('Etykieta czerwona', 'Red Tag')}</div>
                        <div className="text-[10px] opacity-80">{t('Serwis utrzymania ruchu', 'Maintenance required')}</div>
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {PF_SYMPTOMS.map((sym) => (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => setPfSymptom(sym)}
                          className={cn(
                            'w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                            pfSymptom === sym
                              ? 'border-zinc-200 bg-zinc-800 text-zinc-100 font-medium'
                              : 'border-zinc-800 bg-zinc-900/60 text-zinc-400',
                          )}
                        >
                          {sym}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReportPf()}
                      className="w-full rounded-xl bg-zinc-100 py-3 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
                    >
                      {t('Wyślij sygnał P-F do planisty', 'Send P-F Alert to Planner')}
                    </button>

                    {pfSubmittedId && (
                      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                        {t(`Zarejestrowano zgłoszenie ${pfSubmittedId} na planie hali.`, `Logged alert ${pfSubmittedId} on schedule.`)}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'logs' && (
                  <div className="space-y-2">
                    {offlineQueue.map((pkt, i) => (
                      <div
                        key={`off-${i}`}
                        className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 font-mono text-[11px]"
                      >
                        <div className="flex justify-between text-amber-300">
                          <span>{pkt.woId} (Offline)</span>
                          <span>{pkt.durationMin}m</span>
                        </div>
                        <div className="text-zinc-300">
                          {pkt.operatorCode} · {pkt.machineCode} · {translateActivity(pkt.activity, t)}
                        </div>
                      </div>
                    ))}
                    {events.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 font-mono text-[11px]"
                      >
                        <div className="flex justify-between text-zinc-200">
                          <span>
                            {ev.wo_id} · {translateActivity(ev.activity, t)}
                          </span>
                          <span className="tabular-nums">{ev.duration_min}m</span>
                        </div>
                        <div className="flex justify-between text-[10px] text-zinc-400 mt-0.5">
                          <span>
                            {ev.operator_code} · {ev.machine_code} · Op {ev.operation_num}
                          </span>
                          <span>{ev.created_at}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-5 border-t border-zinc-800 bg-zinc-950 px-1.5 py-2">
              {[
                { id: 'timer', label: t('Karta', 'Card'), icon: Clock },
                { id: 'orders', label: t('Zlecenia', 'Orders'), icon: ListChecks },
                { id: 'qc', label: 'QC / WZ', icon: ClipboardCheck },
                { id: 'pf', label: 'Usterka', icon: Wrench },
                { id: 'logs', label: t('Wpisy', 'Logs'), icon: FileCheck2 },
              ].map((item) => {
                const Icon = item.icon
                const active = tab === item.id && !locked
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setLocked(false)
                      setTab(item.id as typeof tab)
                    }}
                    className={cn(
                      'flex flex-col items-center gap-1 py-1 rounded-lg text-[10px] font-medium transition-colors',
                      active ? 'text-zinc-50' : 'text-zinc-500 hover:text-zinc-300',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: OEE DECOMPOSITION, QUOTED-VS-REAL & MONTHLY OPERATOR REPORT */}
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-card p-1.5">
            {(
              [
                { id: 'oee', label: t('Wskaźnik OEE i 6 Wielkich Strat', 'Per-Machine OEE & Six Big Losses') },
                { id: 'variance', label: t('Porównanie czasów (Oferta vs Hala)', 'Quoted vs. Actual Variance') },
                { id: 'operators', label: t('Produktywność operatorów (Miesiąc)', 'Monthly Operator Productivity') },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setOwnerTab(item.id)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  ownerTab === item.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {ownerTab === 'oee' && oeeData && (
            <>
              <div className="rounded-lg border border-border bg-card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                  <span className="text-sm font-medium">
                    {t('Dekompozycja OEE na maszynę (A × P × Q z oddzieleniem TEEP)', 'Machine OEE Decomposition (A × P × Q vs. TEEP)')}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {t('Brak zleceń nie obniża OEE maszyny', 'Unscheduled idle time excluded from OEE')}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-border bg-background/60 text-[11px] text-muted-foreground">
                      <tr>
                        <th className="px-3.5 py-2 font-medium">{t('Gniazdo', 'Machine')}</th>
                        <th className="px-2 py-2 text-right font-medium">{t('Dostępność', 'Avail.')}</th>
                        <th className="px-2 py-2 text-right font-medium">{t('Wydajność', 'Perf.')}</th>
                        <th className="px-2 py-2 text-right font-medium">{t('Jakość', 'Qual.')}</th>
                        <th className="px-2.5 py-2 text-right font-medium">OEE</th>
                        <th className="px-3 py-2 text-right font-medium">TEEP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border font-mono">
                      {oeeData.machines.map((m) => (
                        <tr key={m.machine_id} className="transition-colors hover:bg-secondary/30">
                          <td className="px-3.5 py-2">
                            <div className="font-semibold">{m.machine_id}</div>
                            <div className="font-sans text-[11px] text-muted-foreground">{m.label}</div>
                          </td>
                          <td className="px-2 py-2 text-right">{m.availability_pct}%</td>
                          <td className="px-2 py-2 text-right">{m.performance_pct}%</td>
                          <td className="px-2 py-2 text-right">{m.quality_pct}%</td>
                          <td className="px-2.5 py-2 text-right">
                            <Badge
                              variant={
                                !m.online
                                  ? 'destructive'
                                  : m.oee_pct >= 80
                                    ? 'success'
                                    : m.oee_pct >= 60
                                      ? 'warning'
                                      : 'destructive'
                              }
                            >
                              {m.online ? `${m.oee_pct}%` : 'SERWIS'}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 text-right text-muted-foreground">{m.teep_pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-lg border border-border bg-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">
                    {t('Pareto 6 Wielkich Strat (wg utraconych minut)', 'Six Big Losses Pareto (Ranked by Lost Minutes)')}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {oeeData.losses_pareto.map((loss, idx) => (
                    <div key={loss.code} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-muted-foreground">{idx + 1}.</span>
                          <span className="font-medium truncate">{t(loss.label_pl, loss.label_en)}</span>
                          <Badge variant="outline" className="text-[10px]">
                            {loss.factor}
                          </Badge>
                        </div>
                        <span className="font-mono tabular-nums shrink-0">
                          {loss.lost_min} min ({loss.share_pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded bg-secondary">
                        <div
                          style={{ width: `${Math.max(4, loss.share_pct)}%` }}
                          className="h-full bg-primary"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {ownerTab === 'variance' && (
            <div className="rounded-lg border border-border bg-card overflow-hidden">
              <div className="border-b border-border px-4 py-3 flex items-center justify-between gap-2">
                <span className="text-sm font-medium">
                  {t('Porównanie czasów: Kalkulacja ofertowa vs. Wykonanie z kart pracy', 'Quoted Estimate vs. Shop-Floor Actuals')}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-border bg-background/60 text-[11px] text-muted-foreground">
                    <tr>
                      <th className="px-3.5 py-2 font-medium">{t('Zlecenie', 'Order')}</th>
                      <th className="px-2.5 py-2 font-medium">{t('Indeks', 'Part')}</th>
                      <th className="px-2.5 py-2 text-right font-medium">{t('Czas z oferty', 'Quoted Min')}</th>
                      <th className="px-2.5 py-2 text-right font-medium">{t('Czas z hali', 'Actual Min')}</th>
                      <th className="px-2.5 py-2 text-right font-medium">{t('Odchylenie', 'Delta')}</th>
                      <th className="px-3.5 py-2 text-right font-medium">{t('Status / WZ', 'Status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-mono">
                    {orders.map((wo) => {
                      const planM = Number((wo.setup_min + wo.qty * wo.cycle_min).toFixed(1))
                      const actM =
                        wo.id === timer?.wo_id
                          ? Number((wo.actual_min + elapsedSec / 60).toFixed(1))
                          : Number(wo.actual_min.toFixed(1))
                      const diff = Number((actM - planM).toFixed(1))
                      const over = actM > 0 && diff > planM * 0.05
                      return (
                        <tr key={wo.id} className="transition-colors hover:bg-secondary/30">
                          <td className="px-3.5 py-2 font-semibold">{wo.id}</td>
                          <td className="px-2.5 py-2 text-muted-foreground">{wo.part_number}</td>
                          <td className="px-2.5 py-2 text-right">{planM} m</td>
                          <td className="px-2.5 py-2 text-right font-semibold">{actM} m</td>
                          <td
                            className={cn(
                              'px-2.5 py-2 text-right',
                              actM === 0
                                ? 'text-muted-foreground'
                                : over
                                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                  : 'text-emerald-600 dark:text-emerald-400',
                            )}
                          >
                            {actM === 0 ? '—' : `${diff > 0 ? '+' : ''}${diff} m`}
                          </td>
                          <td className="px-3.5 py-2 text-right">
                            <Badge
                              variant={
                                wo.wz_issued
                                  ? 'success'
                                  : wo.status === 'running'
                                    ? 'warning'
                                    : 'outline'
                              }
                            >
                              {wo.wz_issued ? `WZ (${wo.qty_ok} OK)` : wo.status}
                            </Badge>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {ownerTab === 'operators' && oeeData && (
            <div className="rounded-lg border border-border bg-card overflow-hidden">
              <div className="border-b border-border px-4 py-3 flex items-center justify-between gap-2">
                <span className="text-sm font-medium">
                  {t('Zestawienie miesięczne produktywności operatorów', 'Monthly Operator Productivity Report')}
                </span>
                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={exportOperatorsCsv}>
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </Button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-border bg-background/60 text-[11px] text-muted-foreground">
                    <tr>
                      <th className="px-3.5 py-2 font-medium">{t('Operator', 'Operator')}</th>
                      <th className="px-2 py-2 text-right font-medium">{t('Produkcja', 'Prod.')}</th>
                      <th className="px-2 py-2 text-right font-medium">{t('Uzbr.', 'Setup')}</th>
                      <th className="px-2 py-2 text-right font-medium">CAM</th>
                      <th className="px-2 py-2 text-right font-medium">{t('Cięcie/5S', 'Cut/5S')}</th>
                      <th className="px-2 py-2 text-right font-medium">{t('Awarie', 'Break.')}</th>
                      <th className="px-3.5 py-2 text-right font-medium">{t('Jakość OK', 'Yield')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-mono">
                    {oeeData.operator_monthly.map((op) => (
                      <tr key={op.operator_code} className="transition-colors hover:bg-secondary/30">
                        <td className="px-3.5 py-2 font-semibold">{op.operator_code}</td>
                        <td className="px-2 py-2 text-right">{op.production_min}m</td>
                        <td className="px-2 py-2 text-right text-muted-foreground">{op.setup_min}m</td>
                        <td className="px-2 py-2 text-right text-muted-foreground">{op.cam_min}m</td>
                        <td className="px-2 py-2 text-right text-muted-foreground">{op.cutting_clean_min}m</td>
                        <td className="px-2 py-2 text-right text-rose-600 dark:text-rose-400">{op.breakdown_min}m</td>
                        <td className="px-3.5 py-2 text-right">
                          <Badge variant={op.quality_pct >= 98 ? 'success' : 'warning'}>{op.quality_pct}%</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="border-b border-border px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-medium">{t('Rejestr zdarzeń z kart pracy', 'Shop-Floor Event Log')}</span>
              {events.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const snap = await deleteTimeEvent({ data: { id: 'ALL' } })
                    applySnapshot(snap)
                  }}
                  className="text-xs text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t('Wyczyść wpisy', 'Clear log')}
                </button>
              )}
            </div>

            <div className="divide-y divide-border font-mono text-xs max-h-[240px] overflow-y-auto">
              {events.slice(0, 12).map((ev) => (
                <div key={ev.id} className="flex items-center justify-between px-4 py-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Badge variant="outline" className="text-[10px]">
                      {ev.operator_code}
                    </Badge>
                    <span className="font-semibold">{ev.wo_id}</span>
                    <span className="text-muted-foreground truncate">
                      {ev.machine_code} · Op {ev.operation_num} · {translateActivity(ev.activity, t)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 tabular-nums shrink-0">
                    {ev.source === 'offline-sync' && <Badge variant="warning">Offline</Badge>}
                    <span className="font-semibold">{ev.duration_min} min</span>
                    <span className="text-muted-foreground">{ev.created_at}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const snap = await deleteTimeEvent({ data: { id: ev.id } })
                        applySnapshot(snap)
                      }}
                      className="rounded p-0.5 text-muted-foreground transition-colors hover:text-destructive"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
