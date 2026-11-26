import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CloudOff,
  FileCheck2,
  ListChecks,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wifi,
  Wrench,
} from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Switch } from '#/components/ui/switch'
import { useAppPrefs } from '#/lib/i18n'
import { cn } from '#/lib/utils'
import {
  deleteTimeEvent,
  flushOfflineEvents,
  getMobileState,
  submitMobileQc,
  switchMobileTimer,
  type ActiveTimerRow,
  type MachineRow,
  type TimeEventRow,
  type WorkOrderRow,
} from '#/server/engine'

export const Route = createFileRoute('/mobile')({
  component: MobileTerminalPage,
})

const OFFLINE_STORAGE_KEY = 'cnc_offline_queue_v1'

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
  { id: 'Produkcja', pl: 'Produkcja', en: 'Production Run' },
  { id: 'Uzbrojenie', pl: 'Uzbrojenie', en: 'Machine Setup' },
  { id: 'Programowanie', pl: 'Programowanie', en: 'CAM / Offset' },
  { id: 'Kontrola jakości', pl: 'Kontrola QC', en: 'QC Inspection' },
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

  const [tab, setTab] = useState<'timer' | 'orders' | 'qc' | 'logs'>('timer')
  const [locked, setLocked] = useState<boolean>(false)
  const [pinEntry, setPinEntry] = useState<string>('')
  const [pinError, setPinError] = useState<boolean>(false)

  const [offlineMode, setOfflineMode] = useState<boolean>(false)
  const [offlineQueue, setOfflineQueue] = useState<OfflinePacket[]>([])

  const [timer, setTimer] = useState<ActiveTimerRow | null>(null)
  const [orders, setOrders] = useState<WorkOrderRow[]>([])
  const [events, setEvents] = useState<TimeEventRow[]>([])
  const [machines, setMachines] = useState<MachineRow[]>([])
  const [busy, setBusy] = useState<boolean>(false)
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  const [qcOk, setQcOk] = useState<number>(39)
  const [qcNok, setQcNok] = useState<number>(1)
  const [issuedWz, setIssuedWz] = useState<{ wz: string; woId: string; part: string; qtyOk: number; customer: string } | null>(
    null,
  )

  const applySnapshot = useCallback(
    (snap: {
      active_timer: ActiveTimerRow
      work_orders: WorkOrderRow[]
      time_events: TimeEventRow[]
      machines: MachineRow[]
    }) => {
      setTimer(snap.active_timer)
      setOrders(snap.work_orders)
      setEvents(snap.time_events)
      setMachines(snap.machines)
      const currentWo = snap.work_orders.find((w) => w.id === snap.active_timer.wo_id) ?? snap.work_orders[0]
      if (currentWo) {
        setQcOk(currentWo.qty_ok > 0 ? currentWo.qty_ok : Math.max(0, currentWo.qty - 1))
        setQcNok(currentWo.qty_nok)
      }
    },
    [],
  )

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

  const plannedTotalMin = activeWo ? Number((activeWo.setup_min + activeWo.qty * activeWo.cycle_min).toFixed(1)) : 0
  const liveActualMin = activeWo ? Number((activeWo.actual_min + elapsedSec / 60).toFixed(1)) : 0

  return (
    <div className="mx-auto max-w-[1380px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-3.5">
        <h1 className="text-base font-semibold tracking-tight">{t('Terminal operatora CNC', 'Operator Terminal')}</h1>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <Switch checked={offlineMode} onCheckedChange={(v) => void handleToggleOffline(v)} />
            <span>{t('Symulacja braku Wi-Fi na hali', 'Simulate Wi-Fi Drop (Offline)')}</span>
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
                {t('Wyślij zaległe', 'Sync')} ({offlineQueue.length})
              </span>
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* MOBILE TERMINAL */}
        <div className="lg:col-span-5 flex justify-center">
          <div className="w-[375px] h-[750px] rounded-[34px] border-[6px] border-zinc-800 dark:border-zinc-700 bg-zinc-950 text-zinc-50 shadow-xl flex flex-col overflow-hidden select-none">
            <div className="flex items-center justify-between px-5 pt-3 pb-2 text-[11px] font-mono text-zinc-400">
              <span>{clockStr}</span>
              <div className="h-4 w-20 rounded-full bg-zinc-900 border border-zinc-800" />
              <div className="flex items-center gap-1.5">
                {offlineMode ? (
                  <span className="inline-flex items-center gap-1 text-amber-400">
                    <CloudOff className="h-3 w-3" />
                    <span>Offline ({offlineQueue.length})</span>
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
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-zinc-100 text-zinc-950 font-mono text-[10px] font-bold">
                  CF
                </span>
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
                className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 font-mono text-[11px] text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                <Lock className="h-3 w-3" />
                <span>{locked ? 'PIN' : t('Zmień operatora', 'Switch PIN')}</span>
              </button>
            </div>

            {locked ? (
              <div className="flex-1 flex flex-col justify-between p-5">
                <div className="space-y-3 text-center pt-4">
                  <div className="text-xs text-zinc-400">{t('Wprowadź kod PIN operatora', 'Enter Operator PIN')}</div>
                  <div className="flex justify-center gap-2.5 py-2">
                    {[0, 1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className={cn(
                          'h-3.5 w-3.5 rounded-full border',
                          pinEntry.length > i
                            ? 'bg-zinc-100 border-zinc-100'
                            : pinError
                              ? 'border-rose-500'
                              : 'border-zinc-700',
                        )}
                      />
                    ))}
                  </div>
                  <div className="flex justify-center gap-1.5">
                    {OPERATORS.map((op) => (
                      <button
                        key={op.code}
                        type="button"
                        onClick={() => handleVerifyPin(op.pin)}
                        className="rounded border border-zinc-800 bg-zinc-900 px-2 py-1 font-mono text-[10px] text-zinc-300 hover:border-zinc-600 cursor-pointer"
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
                      className="h-14 rounded-xl border border-zinc-800 bg-zinc-900 font-mono text-base font-semibold active:bg-zinc-800 cursor-pointer"
                    >
                      {key}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                {tab === 'timer' && activeWo && timer && (
                  <>
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-3.5 space-y-2">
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
                          .slice(0, 6)
                          .map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => void handleSwitchState({ machineCode: m.id })}
                              className={cn(
                                'rounded-md px-2 py-1 font-mono text-[11px] border cursor-pointer',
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
                              'rounded-md py-1 font-mono text-[11px] border cursor-pointer',
                              timer.operation_num === opNum
                                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300 font-semibold'
                                : 'border-zinc-800 bg-zinc-950 text-zinc-400',
                            )}
                          >
                            Op {opNum}0
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 py-5 px-4 text-center space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        <span>{translateActivity(timer.activity, t)}</span>
                      </div>
                      <div className="font-mono text-4xl font-bold tracking-tight tabular-nums text-zinc-50">
                        {formatDuration(elapsedSec)}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-400 tabular-nums">
                        {t('Norma', 'Planned')}: {plannedTotalMin}m · {t('Wykonano', 'Actual')}: {liveActualMin}m
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {ACTIVITIES.map((act) => {
                        const isCurrent = timer.activity === act.id
                        return (
                          <button
                            key={act.id}
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSwitchState({ activity: act.id })}
                            className={cn(
                              'flex flex-col items-start justify-between rounded-xl border p-3.5 h-22 text-left transition-all cursor-pointer active:scale-[0.98]',
                              isCurrent
                                ? 'border-zinc-100 bg-zinc-100 text-zinc-950 font-semibold'
                                : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-zinc-700',
                            )}
                          >
                            {act.id === 'Produkcja' ? (
                              <Play className="h-4 w-4" />
                            ) : act.id === 'Uzbrojenie' ? (
                              <Wrench className="h-4 w-4" />
                            ) : act.id === 'Programowanie' ? (
                              <RefreshCw className="h-4 w-4" />
                            ) : (
                              <ShieldCheck className="h-4 w-4" />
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
                            'w-full rounded-xl border p-3 text-left transition-colors cursor-pointer',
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
                        {activeWo.customer} · {t('Partia', 'Batch')}: {activeWo.qty} {t('szt.', 'pcs')}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3 space-y-2">
                        <div className="text-[11px] text-zinc-400">{t('Sztuki dobre (OK)', 'Good (OK)')}</div>
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setQcOk((v) => Math.max(0, v - 1))}
                            className="h-8 w-8 rounded-lg border border-zinc-700 bg-zinc-950 font-mono text-sm cursor-pointer"
                          >
                            -
                          </button>
                          <span className="font-mono text-lg font-bold text-emerald-400 tabular-nums">{qcOk}</span>
                          <button
                            type="button"
                            onClick={() => setQcOk((v) => v + 1)}
                            className="h-8 w-8 rounded-lg border border-zinc-700 bg-zinc-950 font-mono text-sm cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3 space-y-2">
                        <div className="text-[11px] text-zinc-400">{t('Braki (NOK)', 'Scrap (NOK)')}</div>
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setQcNok((v) => Math.max(0, v - 1))}
                            className="h-8 w-8 rounded-lg border border-zinc-700 bg-zinc-950 font-mono text-sm cursor-pointer"
                          >
                            -
                          </button>
                          <span className="font-mono text-lg font-bold text-rose-400 tabular-nums">{qcNok}</span>
                          <button
                            type="button"
                            onClick={() => setQcNok((v) => v + 1)}
                            className="h-8 w-8 rounded-lg border border-zinc-700 bg-zinc-950 font-mono text-sm cursor-pointer"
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
                      className="w-full rounded-xl bg-zinc-100 py-3.5 text-xs font-semibold text-zinc-950 disabled:opacity-40 cursor-pointer"
                    >
                      {t('Zatwierdź kontrolę i wystaw WZ', 'Complete QC & Issue WZ')}
                    </button>

                    {issuedWz && (
                      <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 font-mono text-xs space-y-1">
                        <div className="flex items-center justify-between text-emerald-300 font-bold">
                          <span>{issuedWz.wz}</span>
                          <CheckCircle2 className="h-4 w-4" />
                        </div>
                        <div className="text-zinc-300">
                          {issuedWz.part} · OK: {issuedWz.qtyOk} → {issuedWz.customer}
                        </div>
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
                            {ev.operator_code} · {ev.machine_code} · Op {ev.operation_num}0
                          </span>
                          <span>{ev.created_at}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-4 border-t border-zinc-800 bg-zinc-950 px-2 py-2">
              {[
                { id: 'timer', label: t('Stoper', 'Timer'), icon: Clock },
                { id: 'orders', label: t('Zlecenia', 'Orders'), icon: ListChecks },
                { id: 'qc', label: 'QC / WZ', icon: ClipboardCheck },
                { id: 'logs', label: t('Historia', 'History'), icon: FileCheck2 },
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
                      'flex flex-col items-center gap-1 py-1 rounded-lg text-[10px] font-medium cursor-pointer',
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

        {/* RIGHT PANEL: PLANNED VS ACTUAL + OPERATOR HISTORY */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="border-b border-border px-4 py-3">
              <span className="text-sm font-medium">{t('Porównanie normy z wykonaniem', 'Planned vs. Actual Time')}</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-border bg-background/50 text-[11px] text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2 font-medium">{t('Zlecenie', 'Order')}</th>
                    <th className="px-3 py-2 font-medium">{t('Detal', 'Part')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('Założono', 'Planned')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('Zarejestrowano', 'Logged')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('Postęp', 'Progress')}</th>
                    <th className="px-3.5 py-2 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono">
                  {orders.slice(0, 6).map((wo) => {
                    const planM = Number((wo.setup_min + wo.qty * wo.cycle_min).toFixed(1))
                    const actM =
                      wo.id === timer?.wo_id
                        ? Number((wo.actual_min + elapsedSec / 60).toFixed(1))
                        : Number(wo.actual_min.toFixed(1))
                    const pct = planM > 0 ? Math.round((actM / planM) * 100) : 0
                    return (
                      <tr key={wo.id} className="hover:bg-secondary/30">
                        <td className="px-3.5 py-2 font-semibold">{wo.id}</td>
                        <td className="px-3 py-2 text-muted-foreground">{wo.part_number}</td>
                        <td className="px-3 py-2 text-right">{planM} min</td>
                        <td className="px-3 py-2 text-right font-semibold">{actM} min</td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{pct}%</td>
                        <td className="px-3.5 py-2 text-right">
                          <Badge
                            variant={
                              wo.status === 'completed'
                                ? 'success'
                                : wo.status === 'running'
                                  ? 'warning'
                                  : 'outline'
                            }
                          >
                            {wo.wz_issued ? 'WZ' : wo.status}
                          </Badge>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="border-b border-border px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-medium">{t('Ostatnie meldunki z hali', 'Recent Shop-Floor Logs')}</span>
              {events.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const snap = await deleteTimeEvent({ data: { id: 'ALL' } })
                    applySnapshot(snap)
                  }}
                  className="text-xs text-muted-foreground hover:text-rose-500 cursor-pointer"
                >
                  {t('Wyczyść historię', 'Clear logs')}
                </button>
              )}
            </div>

            <div className="divide-y divide-border font-mono text-xs max-h-[280px] overflow-y-auto">
              {events.slice(0, 10).map((ev) => (
                <div key={ev.id} className="flex items-center justify-between px-4 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Badge variant="outline" className="text-[10px]">
                      {ev.operator_code}
                    </Badge>
                    <span className="font-semibold">{ev.wo_id}</span>
                    <span className="text-muted-foreground">
                      {ev.machine_code} · Op {ev.operation_num}0 · {translateActivity(ev.activity, t)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 tabular-nums">
                    {ev.source === 'offline-sync' && <Badge variant="warning">Offline Sync</Badge>}
                    <span className="font-semibold">{ev.duration_min} min</span>
                    <span className="text-muted-foreground">{ev.created_at}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const snap = await deleteTimeEvent({ data: { id: ev.id } })
                        applySnapshot(snap)
                      }}
                      className="text-muted-foreground hover:text-rose-500 cursor-pointer"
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
