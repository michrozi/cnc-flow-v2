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

const OPERATORS = [
  { code: 'OP-01', pin: '1111' },
  { code: 'OP-02', pin: '2222' },
  { code: 'OP-03', pin: '3333' },
]

function StandaloneApkPage() {
  const data = Route.useLoaderData()
  const router = useRouter()

  const [operatorCode, setOperatorCode] = useState('OP-01')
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
    setTimeout(() => setBanner(null), 3000)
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
    showBanner(`Start: ${activity} · ${machineCode} · Op ${operationNum}`)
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
    showBanner(`Zapisano ${res.durationMin ?? 1} min na karcie pracy.`)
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
    showBanner(`Zgłoszono usterkę maszyny ${machineCode}.`)
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Compact Mobile App Top Bar — strictly operator terminal, zero owner tables */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-card px-4 py-3">
        <div className="flex items-center gap-2.5">
          <ArsLogo compact className="h-6 w-auto text-foreground" />
          <div>
            <p className="text-xs font-semibold leading-tight">Karta pracy APK</p>
            <p className="font-mono text-[11px] text-muted-foreground">{operatorCode} · {machineCode}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Operator"
            value={operatorCode}
            onChange={(e) => setOperatorCode(e.target.value)}
            className="rounded-md border border-input bg-background px-2 py-1 font-mono text-xs font-semibold"
          >
            {OPERATORS.map((op) => (
              <option key={op.code} value={op.code}>
                {op.code}
              </option>
            ))}
          </select>
          <Link
            to="/"
            aria-label="Powrót do panelu biura"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-4 p-4 pb-24">
        {banner && (
          <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            {banner}
          </div>
        )}

        {/* Active Work Order Selector */}
        <div className="rounded-lg border border-border bg-card p-3 space-y-2">
          <label htmlFor="apk-wo" className="text-xs font-medium text-muted-foreground">
            Aktywne zlecenie na maszynie
          </label>
          <select
            id="apk-wo"
            value={selectedWoId}
            onChange={(e) => setSelectedWoId(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm font-semibold"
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
            {/* Live Timer Banner */}
            <div
              className={
                activeTimer
                  ? 'rounded-lg border-2 border-primary bg-primary/10 p-4 text-center'
                  : 'rounded-lg border border-border bg-card p-4 text-center'
              }
            >
              <p className="text-xs font-medium text-muted-foreground">
                {activeTimer ? `Trwa: ${activeTimer.activity} · Operacja ${activeTimer.operation_num}` : 'Maszyna gotowa — wybierz czynność'}
              </p>
              <p className="mt-1 font-mono text-4xl font-bold tabular-nums text-foreground">
                {activeTimer ? `${mm}:${ss}` : '00:00'}
              </p>
              {activeTimer && (
                <button
                  type="button"
                  onClick={stopActivity}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md bg-rose-600 py-3 text-sm font-semibold text-white"
                >
                  <Square className="h-4 w-4 fill-current" />
                  <span>STOP — Zapisz czas</span>
                </button>
              )}
            </div>

            {/* Operation 1..4 Selector */}
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setOperationNum(num)}
                  className={
                    operationNum === num
                      ? 'rounded-md bg-primary py-2.5 font-mono text-xs font-bold text-primary-foreground'
                      : 'rounded-md border border-border bg-card py-2.5 font-mono text-xs font-semibold text-foreground'
                  }
                >
                  OP {num}
                </button>
              ))}
            </div>

            {/* Big Thumb-Zone Activity Buttons matching Karta pracy pracownika */}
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
                        ? 'flex items-center justify-center gap-2 rounded-lg border-2 border-primary bg-primary py-4 text-sm font-bold text-primary-foreground'
                        : isFault
                          ? 'flex items-center justify-center gap-2 rounded-lg border border-rose-500/50 bg-rose-500/10 py-4 text-sm font-semibold text-rose-700 dark:text-rose-300'
                          : 'flex items-center justify-center gap-2 rounded-lg border border-border bg-card py-4 text-sm font-semibold text-foreground'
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
          <div className="rounded-lg border border-border bg-card p-4 space-y-4">
            <h2 className="text-base font-semibold">Kontrola jakości i wydanie WZ</h2>
            <p className="text-xs text-muted-foreground">
              Zlecenie {order.id} · {order.article} · zamówiono {order.qty} szt.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground">Sztuki zgodne OK</label>
                <input
                  type="number"
                  value={qtyOk}
                  onChange={(e) => setQtyOk(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-3 text-center font-mono text-xl font-bold"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Niezgodne NOK</label>
                <input
                  type="number"
                  value={qtyNok}
                  onChange={(e) => setQtyNok(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-3 text-center font-mono text-xl font-bold"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={submitQc}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3.5 text-sm font-semibold text-primary-foreground"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Zatwierdź kontrolę i wystaw WZ</span>
            </button>
          </div>
        )}

        {screen === 'usterka' && (
          <div className="rounded-lg border border-border bg-card p-4 space-y-4">
            <h2 className="text-base font-semibold">Zgłoszenie usterki maszyny {machineCode}</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFaultSeverity('moze_pracowac')}
                className={
                  faultSeverity === 'moze_pracowac'
                    ? 'flex items-center justify-center gap-1.5 rounded-lg border-2 border-amber-500 bg-amber-500/15 p-3 text-xs font-semibold text-foreground'
                    : 'flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background p-3 text-xs text-muted-foreground'
                }
              >
                <Wrench className="h-3.5 w-3.5 shrink-0" />
                <span>Usterka – może pracować</span>
              </button>
              <button
                type="button"
                onClick={() => setFaultSeverity('zatrzymac_maszyne')}
                className={
                  faultSeverity === 'zatrzymac_maszyne'
                    ? 'flex items-center justify-center gap-1.5 rounded-lg border-2 border-rose-500 bg-rose-500/15 p-3 text-xs font-semibold text-foreground'
                    : 'flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background p-3 text-xs text-muted-foreground'
                }
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Usterka – zatrzymać maszynę</span>
              </button>
            </div>
            <textarea
              rows={3}
              value={faultSymptom}
              onChange={(e) => setFaultSymptom(e.target.value)}
              placeholder="Opisz objaw: drgania wrzeciona, wyciek chłodziwa, błąd osi..."
              className="w-full rounded-md border border-input bg-background p-3 text-sm"
            />
            <button
              type="button"
              onClick={submitFault}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600 py-3.5 text-sm font-semibold text-white"
            >
              <AlertTriangle className="h-4 w-4" />
              <span>Wyślij zgłoszenie do planisty</span>
            </button>
          </div>
        )}
      </main>

      {/* Bottom Mobile Navigation Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-20 border-t border-border bg-card">
        <div className="mx-auto grid max-w-md grid-cols-3">
          <button
            type="button"
            onClick={() => setScreen('praca')}
            className={`flex flex-col items-center gap-1 py-3 text-xs font-medium ${screen === 'praca' ? 'text-primary' : 'text-muted-foreground'}`}
          >
            <Play className="h-4 w-4" />
            <span>Czas pracy</span>
          </button>
          <button
            type="button"
            onClick={() => setScreen('qc')}
            className={`flex flex-col items-center gap-1 py-3 text-xs font-medium ${screen === 'qc' ? 'text-primary' : 'text-muted-foreground'}`}
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>Kontrola i WZ</span>
          </button>
          <button
            type="button"
            onClick={() => setScreen('usterka')}
            className={`flex flex-col items-center gap-1 py-3 text-xs font-medium ${screen === 'usterka' ? 'text-primary' : 'text-muted-foreground'}`}
          >
            <Wrench className="h-4 w-4" />
            <span>Usterka</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
