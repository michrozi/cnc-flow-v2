import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Play,
  Square,
  Wrench,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { ArsLogo } from '#/components/ArsLogo'
import { apkAction, fetchApkState } from '#/server/arsFunctions'

export const Route = createFileRoute('/apk')({
  loader: () => fetchApkState(),
  component: StandaloneApkPage,
})

const ACTIVITIES = [
  'Produkcja',
  'Uzbrojenie',
  'Programowanie',
  'Cięcie',
  'Sprzątanie',
  'Przerwa',
  'Awaria',
] as const

const OPERATORS = ['OP-01', 'OP-02', 'OP-03'] as const

function StandaloneApkPage() {
  const data = Route.useLoaderData()
  const router = useRouter()

  const [operatorCode, setOperatorCode] = useState<string>('OP-01')
  const [selectedWoId, setSelectedWoId] = useState(data.orders[0]?.id || '')
  const [operationNum, setOperationNum] = useState(1)
  const [screen, setScreen] = useState<'praca' | 'qc' | 'usterka'>('praca')
  const [qtyOk, setQtyOk] = useState(10)
  const [qtyNok, setQtyNok] = useState(0)
  const [faultSeverity, setFaultSeverity] = useState<'moze_pracowac' | 'zatrzymac_maszyne'>('moze_pracowac')
  const [faultSymptom, setFaultSymptom] = useState('')
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [banner, setBanner] = useState<string | null>(null)

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const order = data.orders.find((o) => o.id === selectedWoId) || data.orders[0]
  const machineCode = order?.machineCode || 'M2'
  const activeTimer = data.activeTimers.find(
    (t: any) => t.operator_code === operatorCode && t.machine_code === machineCode,
  )

  const elapsedSec = activeTimer ? Math.max(0, Math.floor((nowMs - Number(activeTimer.started_at_ms)) / 1000)) : 0
  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0')
  const ss = String(elapsedSec % 60).padStart(2, '0')

  function showBanner(msg: string) {
    setBanner(msg)
    setTimeout(() => setBanner(null), 2800)
  }

  async function startActivity(activity: string) {
    if (!order) return
    await apkAction({
      data: {
        action: 'start',
        payload: { woId: order.id, operatorCode, machineCode, operationNum, activity },
      },
    })
    await router.invalidate()
    showBanner(`${activity} · ${machineCode} · OP ${operationNum}`)
  }

  async function stopActivity() {
    if (!order) return
    const res = await apkAction({
      data: {
        action: 'stop',
        payload: { woId: order.id, operatorCode, machineCode, operationNum, activity: activeTimer?.activity || 'Produkcja' },
      },
    })
    await router.invalidate()
    showBanner(`Zapisano ${res.durationMin ?? 1} min`)
  }

  async function submitQc() {
    if (!order) return
    const res = await apkAction({
      data: { action: 'qc_wz', payload: { woId: order.id, qtyOk, qtyNok } },
    })
    await router.invalidate()
    setScreen('praca')
    showBanner(`Wystawiono ${res.wzNumber}`)
  }

  async function submitFault() {
    if (!faultSymptom.trim()) return
    await apkAction({
      data: {
        action: 'fault',
        payload: { machineCode, operatorCode, severity: faultSeverity, symptom: faultSymptom.trim() },
      },
    })
    setFaultSymptom('')
    setScreen('praca')
    await router.invalidate()
    showBanner(`Zgłoszono ${machineCode}`)
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Native Material 3 Top App Bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between bg-surface px-4 border-b border-border/70">
        <div className="flex items-center gap-3">
          <ArsLogo compact className="h-5 w-auto text-foreground" />
          <div>
            <p className="text-sm font-medium leading-tight">Karta pracy</p>
            <p className="font-mono text-[11px] text-muted-foreground">{operatorCode} · {machineCode}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Operator"
            value={operatorCode}
            onChange={(e) => setOperatorCode(e.target.value)}
            className="h-9 rounded-full bg-background px-3 font-mono text-xs font-medium ring-1 ring-border"
          >
            {OPERATORS.map((op) => (
              <option key={op} value={op}>{op}</option>
            ))}
          </select>
          <Link
            to="/"
            aria-label="Pulpit"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-background text-muted-foreground ring-1 ring-border"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-4 p-4 pb-24">
        {banner && (
          <div className="rounded-full bg-foreground px-4 py-2 text-center text-xs font-medium text-background">
            {banner}
          </div>
        )}

        {/* Active Order Selector */}
        <div className="rounded-2xl bg-surface p-3.5 space-y-2">
          <select
            aria-label="Zlecenie"
            value={selectedWoId}
            onChange={(e) => setSelectedWoId(e.target.value)}
            className="h-11 w-full rounded-xl bg-background px-3 text-sm font-medium ring-1 ring-border"
          >
            {data.orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.machineCode} · {o.article} ({o.qty} szt.)
              </option>
            ))}
          </select>
          {order && (
            <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
              <span className="truncate">{order.title}</span>
              <span className="shrink-0 font-mono font-medium text-foreground">{order.qtyOk}/{order.qty} OK</span>
            </div>
          )}
        </div>

        {screen === 'praca' && (
          <>
            {/* Stopwatch Surface */}
            <div
              className={
                activeTimer
                  ? 'rounded-2xl bg-primary-soft/60 p-5 text-center'
                  : 'rounded-2xl bg-surface p-5 text-center'
              }
            >
              <p className="text-xs font-medium text-muted-foreground">
                {activeTimer ? `${activeTimer.activity} · OP ${activeTimer.operation_num}` : 'Gotowa'}
              </p>
              <p className="mt-1 font-mono text-[44px] font-medium leading-none tracking-tight tabular-nums text-foreground">
                {activeTimer ? `${mm}:${ss}` : '00:00'}
              </p>
              {activeTimer && (
                <button
                  type="button"
                  onClick={stopActivity}
                  className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#B3261E] text-sm font-medium text-white"
                >
                  <Square className="h-4 w-4 fill-current" />
                  <span>Stop</span>
                </button>
              )}
            </div>

            {/* Segmented OP 1..4 */}
            <div className="grid grid-cols-4 gap-1.5 rounded-full bg-surface p-1">
              {[1, 2, 3, 4].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setOperationNum(num)}
                  className={
                    operationNum === num
                      ? 'h-10 rounded-full bg-primary-soft font-mono text-xs font-medium text-primary-soft-ink'
                      : 'h-10 rounded-full font-mono text-xs text-muted-foreground'
                  }
                >
                  OP {num}
                </button>
              ))}
            </div>

            {/* Thumb-Zone 48px+ Material 3 Activity Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              {ACTIVITIES.map((act) => {
                const isRunning = activeTimer?.activity === act
                const isFault = act === 'Awaria'
                return (
                  <button
                    key={act}
                    type="button"
                    onClick={() => startActivity(act)}
                    className={
                      isRunning
                        ? 'flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-sm font-medium text-primary-foreground'
                        : isFault
                          ? 'col-span-2 flex h-13 items-center justify-center gap-2 rounded-2xl bg-[#FCE8E6] dark:bg-rose-950/45 text-sm font-medium text-[#B3261E] dark:text-rose-300'
                          : 'flex h-14 items-center justify-center gap-2 rounded-2xl bg-surface text-sm font-medium text-foreground active:bg-surface-high'
                    }
                  >
                    <Play className="h-4 w-4" />
                    <span>{act}</span>
                  </button>
                )
              })}
            </div>
          </>
        )}

        {screen === 'qc' && order && (
          <div className="rounded-2xl bg-surface p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-medium">Kontrola i WZ</h2>
              <span className="font-mono text-xs text-muted-foreground">{order.article} · {order.qty} szt.</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground">OK</label>
                <input
                  type="number"
                  value={qtyOk}
                  onChange={(e) => setQtyOk(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 h-14 w-full rounded-2xl bg-background text-center font-mono text-2xl font-medium ring-1 ring-border"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">NOK</label>
                <input
                  type="number"
                  value={qtyNok}
                  onChange={(e) => setQtyNok(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 h-14 w-full rounded-2xl bg-background text-center font-mono text-2xl font-medium ring-1 ring-border"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={submitQc}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-medium text-primary-foreground"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Wystaw WZ</span>
            </button>
          </div>
        )}

        {screen === 'usterka' && (
          <div className="rounded-2xl bg-surface p-5 space-y-4">
            <h2 className="text-base font-medium">Usterka · {machineCode}</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFaultSeverity('moze_pracowac')}
                className={
                  faultSeverity === 'moze_pracowac'
                    ? 'flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-[#FEF7E0] dark:bg-amber-950/50 px-3 text-xs font-medium text-[#B06000] dark:text-amber-300 ring-2 ring-[#B06000]/40'
                    : 'flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-background px-3 text-xs text-muted-foreground ring-1 ring-border'
                }
              >
                <Wrench className="h-3.5 w-3.5 shrink-0" />
                <span>Może pracować</span>
              </button>
              <button
                type="button"
                onClick={() => setFaultSeverity('zatrzymac_maszyne')}
                className={
                  faultSeverity === 'zatrzymac_maszyne'
                    ? 'flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-[#FCE8E6] dark:bg-rose-950/50 px-3 text-xs font-medium text-[#B3261E] dark:text-rose-300 ring-2 ring-[#B3261E]/40'
                    : 'flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-background px-3 text-xs text-muted-foreground ring-1 ring-border'
                }
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Zatrzymać</span>
              </button>
            </div>
            <textarea
              rows={3}
              value={faultSymptom}
              onChange={(e) => setFaultSymptom(e.target.value)}
              placeholder="Objaw usterki"
              className="w-full rounded-2xl bg-background p-3.5 text-sm ring-1 ring-border"
            />
            <button
              type="button"
              onClick={submitFault}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#B3261E] text-sm font-medium text-white"
            >
              <AlertTriangle className="h-4 w-4" />
              <span>Zgłoś</span>
            </button>
          </div>
        )}
      </main>

      {/* Material 3 Navigation Bar with Active Pill Indicator */}
      <nav className="fixed bottom-0 inset-x-0 z-20 border-t border-border/70 bg-surface pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-md grid-cols-3 py-2">
          {[
            { id: 'praca', label: 'Czas', icon: Play },
            { id: 'qc', label: 'Kontrola', icon: ClipboardCheck },
            { id: 'usterka', label: 'Usterka', icon: Wrench },
          ].map((item) => {
            const Icon = item.icon
            const active = screen === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setScreen(item.id as any)}
                className="flex flex-col items-center gap-1 text-[11px] font-medium"
              >
                <span
                  className={
                    active
                      ? 'flex h-7 w-14 items-center justify-center rounded-full bg-primary-soft text-primary-soft-ink'
                      : 'flex h-7 w-14 items-center justify-center rounded-full text-muted-foreground'
                  }
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className={active ? 'text-foreground' : 'text-muted-foreground'}>{item.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
