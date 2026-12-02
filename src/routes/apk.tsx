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
import { fmtPl } from '#/lib/format'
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
    if (res.ok === false) {
      showBanner(res.error || 'Nie zapisano czasu')
      return
    }
    showBanner(`Zapisano ${fmtPl(res.durationMin ?? 0, 1)} min`)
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
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-card px-4">
        <div className="flex items-center gap-3">
          <ArsLogo className="h-6 w-auto text-foreground" />
          <div className="border-l border-border pl-3">
            <p className="text-sm font-semibold leading-tight">Karta pracy</p>
            <p className="font-mono text-xs text-muted-foreground">{operatorCode} · {machineCode}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Operator"
            value={operatorCode}
            onChange={(e) => setOperatorCode(e.target.value)}
            className="ui-select font-mono font-semibold"
          >
            {OPERATORS.map((op) => (
              <option key={op} value={op}>{op}</option>
            ))}
          </select>
          <Link
            to="/"
            aria-label="Pulpit"
            className="ui-icon-btn"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-4 p-4 pb-24">
        {banner && (
          <div className="rounded-md bg-foreground px-4 py-2.5 text-center text-sm font-medium text-background">
            {banner}
          </div>
        )}

        {/* Active Order Selector */}
        <div className="ui-panel p-4 space-y-2.5">
          <select
            aria-label="Zlecenie"
            value={selectedWoId}
            onChange={(e) => setSelectedWoId(e.target.value)}
            className="ui-select h-11 w-full font-medium"
          >
            {data.orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.machineCode} · {o.article} ({o.qty} szt.)
              </option>
            ))}
          </select>
          {order && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="truncate">{order.title}</span>
              <span className="shrink-0 font-mono font-semibold text-foreground">{order.qtyOk}/{order.qty} OK</span>
            </div>
          )}
        </div>

        {screen === 'praca' && (
          <>
            <div
              className={
                activeTimer
                  ? 'rounded-lg border-2 border-primary bg-primary-soft/50 p-5 text-center'
                  : 'ui-panel p-5 text-center'
              }
            >
              <p className="text-sm font-medium text-muted-foreground">
                {activeTimer ? `${activeTimer.activity} · OP ${activeTimer.operation_num}` : 'Gotowa'}
              </p>
              <p className="mt-1 font-mono text-[42px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                {activeTimer ? `${mm}:${ss}` : '00:00'}
              </p>
              {activeTimer && (
                <button
                  type="button"
                  onClick={stopActivity}
                  className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-rose-600 text-sm font-semibold text-white"
                >
                  <Square className="h-4 w-4 fill-current" />
                  <span>Stop</span>
                </button>
              )}
            </div>

            {/* OP 1..4 */}
            <div className="grid grid-cols-4 gap-2 rounded-lg border border-border bg-card p-1">
              {[1, 2, 3, 4].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setOperationNum(num)}
                  className={
                    operationNum === num
                      ? 'h-10 rounded-md bg-primary-soft font-mono text-sm font-semibold text-primary-soft-ink'
                      : 'h-10 rounded-md font-mono text-sm font-medium text-muted-foreground hover:text-foreground'
                  }
                >
                  OP {num}
                </button>
              ))}
            </div>

            {/* 48px+ Activity Buttons */}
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
                        ? 'flex h-13 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground'
                        : isFault
                          ? 'col-span-2 flex h-13 items-center justify-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 text-sm font-semibold text-rose-700 dark:text-rose-300'
                          : 'flex h-13 items-center justify-center gap-2 rounded-lg border border-border bg-card text-sm font-medium text-foreground active:bg-surface'
                    }
                  >
                    <Play className="h-4 w-4 shrink-0" />
                    <span>{act}</span>
                  </button>
                )
              })}
            </div>
          </>
        )}

        {screen === 'qc' && order && (
          <div className="ui-panel p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Kontrola i WZ</h2>
              <span className="font-mono text-xs text-muted-foreground">{order.article} · {order.qty} szt.</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground">OK</label>
                <input
                  type="number"
                  value={qtyOk}
                  onChange={(e) => setQtyOk(Math.max(0, Number(e.target.value) || 0))}
                  className="ui-input mt-1 h-14 w-full text-center font-mono text-2xl font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground">NOK</label>
                <input
                  type="number"
                  value={qtyNok}
                  onChange={(e) => setQtyNok(Math.max(0, Number(e.target.value) || 0))}
                  className="ui-input mt-1 h-14 w-full text-center font-mono text-2xl font-semibold"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={submitQc}
              className="ui-btn ui-btn-primary h-12 w-full text-sm font-semibold"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Wystaw WZ</span>
            </button>
          </div>
        )}

        {screen === 'usterka' && (
          <div className="ui-panel p-5 space-y-4">
            <h2 className="text-base font-semibold">Usterka · {machineCode}</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFaultSeverity('moze_pracowac')}
                className={
                  faultSeverity === 'moze_pracowac'
                    ? 'flex h-12 items-center justify-center gap-1.5 rounded-md border-2 border-amber-600 bg-amber-500/12 px-3 text-sm font-semibold text-amber-800 dark:text-amber-300'
                    : 'flex h-12 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm text-muted-foreground'
                }
              >
                <Wrench className="h-4 w-4 shrink-0" />
                <span>Może pracować</span>
              </button>
              <button
                type="button"
                onClick={() => setFaultSeverity('zatrzymac_maszyne')}
                className={
                  faultSeverity === 'zatrzymac_maszyne'
                    ? 'flex h-12 items-center justify-center gap-1.5 rounded-md border-2 border-rose-600 bg-rose-500/12 px-3 text-sm font-semibold text-rose-700 dark:text-rose-300'
                    : 'flex h-12 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm text-muted-foreground'
                }
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Zatrzymać</span>
              </button>
            </div>
            <textarea
              rows={3}
              value={faultSymptom}
              onChange={(e) => setFaultSymptom(e.target.value)}
              placeholder="Objaw usterki"
              className="w-full rounded-md border border-input bg-card p-3 text-sm focus:outline-2 focus:outline-ring"
            />
            <button
              type="button"
              onClick={submitFault}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-rose-600 text-sm font-semibold text-white"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Zgłoś</span>
            </button>
          </div>
        )}
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-20 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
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
                className="flex flex-col items-center gap-1 text-xs font-medium"
              >
                <span
                  className={
                    active
                      ? 'flex h-7 w-14 items-center justify-center rounded-md bg-primary-soft text-primary-soft-ink'
                      : 'flex h-7 w-14 items-center justify-center rounded-md text-muted-foreground'
                  }
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className={active ? 'font-semibold text-foreground' : 'text-muted-foreground'}>{item.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
