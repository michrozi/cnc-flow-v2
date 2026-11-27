import { createFileRoute } from '@tanstack/react-router'
import React, { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Lock,
  Plus,
  Power,
  RotateCcw,
  Trash2,
  Truck,
  Unlock,
  Wrench,
} from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '#/components/ui/dialog'
import { UndoToast, useDelayedBusy } from '#/components/ui/feedback'
import { Slider } from '#/components/ui/slider'
import { useAppPrefs } from '#/lib/i18n'
import { cn } from '#/lib/utils'
import {
  mutateMachine,
  mutateWorkOrder,
  resolveMachineAlert,
  runProductionSchedule,
  toggleMachineStatus,
  type DispatchRule,
  type ScheduleParams,
  type ScheduleResult,
  type WorkOrderRow,
} from '#/server/engine'

export const Route = createFileRoute('/production')({
  component: ProductionCalculatorPage,
})

const DEFAULT_PARAMS: ScheduleParams = {
  lathes: 2,
  mills: 7,
  shifts: 2,
  shift_min: 450,
  operators_per_shift: 5,
  absent_ops: 0,
  t_1to1: 5.0,
  t_1to2: 10.0,
  frozen_days: 2,
  dispatch_rule: 'manual',
  lead_buffer_days: 0,
  coop_buffer_days: 0,
}

interface PlantSliderProps {
  label: string
  unit: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
}

function PlantSlider({ label, unit, value, min, max, step = 1, onChange }: PlantSliderProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground truncate">{label}</span>
        <div className="flex items-center gap-1">
          <input
            type="number"
            value={value}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const v = parseFloat(e.target.value)
              if (!Number.isNaN(v)) onChange(Math.min(max, Math.max(min, v)))
            }}
            className="w-15 rounded border border-border bg-background px-1.5 py-0.5 text-right font-mono text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <span className="w-8 font-mono text-[11px] text-muted-foreground">{unit}</span>
        </div>
      </div>
      <Slider value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} />
    </div>
  )
}

function ProductionCalculatorPage() {
  const { t } = useAppPrefs()

  const [params, setParams] = useState<ScheduleParams>(DEFAULT_PARAMS)
  const [schedule, setSchedule] = useState<ScheduleResult | null>(null)
  const [busy, setBusy] = useState<boolean>(false)
  const showBusy = useDelayedBusy(busy)
  const [editMap, setEditMap] = useState<Record<string, { qty: string; cycle: string; due: string }>>({})
  const [deletedOrderBackup, setDeletedOrderBackup] = useState<WorkOrderRow | null>(null)

  const [addMachOpen, setAddMachOpen] = useState<boolean>(false)
  const [machId, setMachId] = useState<string>('LSR-1')
  const [machType, setMachType] = useState<string>('laser')
  const [machLabel, setMachLabel] = useState<string>('Laser Fiber 6kW')
  const [machAxes, setMachAxes] = useState<string>('3000x1500')
  const [machPmHours, setMachPmHours] = useState<number>(450)

  const [addOpen, setAddOpen] = useState<boolean>(false)
  const [newPart, setNewPart] = useState<string>('RYS-6640-KOLNIERZ')
  const [newAcct, setNewAcct] = useState<string>('KTR-312')
  const [newMat, setNewMat] = useState<string>('1.4571')
  const [newType, setNewType] = useState<string>('lathe')
  const [newQty, setNewQty] = useState<number>(45)
  const [newSetup, setNewSetup] = useState<number>(40)
  const [newCycle, setNewCycle] = useState<number>(6.5)
  const [newLead, setNewLead] = useState<number>(7)
  const [newCoop, setNewCoop] = useState<number>(0)
  const [newDue, setNewDue] = useState<number>(9)

  const refreshSchedule = useCallback(async (nextParams: ScheduleParams) => {
    setBusy(true)
    try {
      const res = await runProductionSchedule({ data: nextParams })
      setSchedule(res)
      const nextEdits: Record<string, { qty: string; cycle: string; due: string }> = {}
      for (const wo of res.work_orders) {
        nextEdits[wo.id] = {
          qty: String(wo.qty),
          cycle: String(wo.cycle_min),
          due: String(wo.due_days),
        }
      }
      setEditMap(nextEdits)
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void refreshSchedule(params)
    }, 90)
    return () => window.clearTimeout(handle)
  }, [params, refreshSchedule])

  const updateParam = <K extends keyof ScheduleParams>(key: K, val: ScheduleParams[K]) => {
    setParams((prev) => ({ ...prev, [key]: val }))
  }

  const handleToggleMachine = async (machineId: string) => {
    const existsInDb = schedule?.db_machines.some((m) => m.id === machineId)
    if (!existsInDb) return
    setBusy(true)
    try {
      await toggleMachineStatus({ data: { machineId } })
      await refreshSchedule(params)
    } finally {
      setBusy(false)
    }
  }

  const handleCommitInline = async (woId: string) => {
    const buf = editMap[woId]
    if (!buf) return
    const q = parseInt(buf.qty, 10)
    const c = parseFloat(buf.cycle)
    const d = parseInt(buf.due, 10)
    if (Number.isNaN(q) || Number.isNaN(c) || q <= 0 || c <= 0) return
    await mutateWorkOrder({
      data: {
        action: 'update',
        woId,
        qty: q,
        cycleMin: c,
        dueDays: Number.isNaN(d) ? undefined : Math.max(1, d),
      },
    })
    await refreshSchedule(params)
  }

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await mutateWorkOrder({
        data: {
          action: 'create',
          partNumber: newPart,
          customer: newAcct,
          material: newMat,
          machineType: newType,
          qty: newQty,
          setupMin: newSetup,
          cycleMin: newCycle,
          steelLeadDays: newLead,
          coopDays: newCoop,
          dueDays: newDue,
        },
      })
      setAddOpen(false)
      await refreshSchedule(params)
    } finally {
      setBusy(false)
    }
  }

  const urgentPoCount = schedule?.work_orders.filter((w) => w.po_urgent).length ?? 0
  const pfAlertCount = schedule?.maintenance_alerts.length ?? 0

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* Top Operational Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-3.5">
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="text-base font-semibold tracking-tight">
            {t('Planowanie zdolności, materiałów i utrzymania ruchu', 'Capacity, MRP & Maintenance Schedule')}
          </h1>
          {schedule && (
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {t('Horyzont kolejki', 'Queue Horizon')}: {schedule.horizon_days} {t('dni rob.', 'work days')}
            </span>
          )}
        </div>

        {schedule && (
          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <div className="rounded border border-border bg-card px-2.5 py-1">
              <span className="text-muted-foreground">{t('Tokarki / dobę', 'Lathes / day')}: </span>
              <span className="font-mono font-semibold">{schedule.lathe_pool_day_min} min</span>
            </div>
            <div className="rounded border border-border bg-card px-2.5 py-1">
              <span className="text-muted-foreground">{t('Frezarki / dobę', 'Mills / day')}: </span>
              <span className="font-mono font-semibold">{schedule.mill_pool_day_min} min</span>
            </div>
            <div className="rounded border border-border bg-card px-2.5 py-1">
              <span className="text-muted-foreground">{t('Obsada zmiany', 'Staff Load')}: </span>
              <span className="font-mono font-semibold">{schedule.op_load_pct}%</span>
            </div>
            {urgentPoCount > 0 && (
              <Badge variant="destructive" className="gap-1">
                <AlertCircle className="h-3 w-3" />
                <span>
                  {urgentPoCount} {t('zamówienia stali (-7d)', 'urgent steel POs')}
                </span>
              </Badge>
            )}
            {pfAlertCount > 0 && (
              <Badge variant="warning" className="gap-1">
                <AlertTriangle className="h-3 w-3" />
                <span>
                  {pfAlertCount} {t('sygnały P-F maszyn', 'P-F machine warnings')}
                </span>
              </Badge>
            )}
            {showBusy && <Badge variant="outline">{t('Przeliczanie...', 'Solving...')}</Badge>}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN: MPS/MRP CAPACITY & STAFFING CONTROLS */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-lg border border-border bg-card p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <span className="text-sm font-medium">{t('Parametry zmian, obsady i buforów', 'Shifts, Staffing & MRP Buffers')}</span>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2"
                onClick={() => setParams(DEFAULT_PARAMS)}
                title={t('Przywróć wartości bazowe', 'Reset defaults')}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>

            {/* Dispatching Algorithm Selector */}
            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground block">
                {t('Algorytm kolejkowania zleceń (MPS)', 'Dispatching Rule (MPS)')}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'manual', label: t('Priorytet ręczny', 'Manual Priority') },
                    { id: 'edd', label: t('Najbliższy termin (EDD)', 'Earliest Due (EDD)') },
                    { id: 'bottleneck', label: t('Wąskie gardło (TOC)', 'Bottleneck (TOC)') },
                    { id: 'spt', label: t('Najkrótsza partia (SPT)', 'Shortest Job (SPT)') },
                  ] as const
                ).map((rule) => (
                  <button
                    key={rule.id}
                    type="button"
                    onClick={() => updateParam('dispatch_rule', rule.id)}
                    className={cn(
                      'rounded-md border px-2.5 py-1.5 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      params.dispatch_rule === rule.id
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {rule.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3.5 border-t border-border pt-3">
              <PlantSlider
                label={t('Tokarki CNC', 'CNC Lathes')}
                unit="szt"
                value={params.lathes}
                min={1}
                max={6}
                onChange={(v) => updateParam('lathes', v)}
              />
              <PlantSlider
                label={t('Frezarki CNC', 'CNC Mills')}
                unit="szt"
                value={params.mills}
                min={1}
                max={12}
                onChange={(v) => updateParam('mills', v)}
              />
              <PlantSlider
                label={t('Liczba zmian / dobę', 'Shifts / Day')}
                unit="×"
                value={params.shifts}
                min={1}
                max={3}
                onChange={(v) => updateParam('shifts', v)}
              />
              <PlantSlider
                label={t('Efektywny czas zmiany', 'Net Shift Minutes')}
                unit="min"
                value={params.shift_min}
                min={360}
                max={540}
                step={15}
                onChange={(v) => updateParam('shift_min', v)}
              />
              <PlantSlider
                label={t('Operatorzy na zmianie', 'Operators / Shift')}
                unit="os"
                value={params.operators_per_shift}
                min={1}
                max={10}
                onChange={(v) => updateParam('operators_per_shift', v)}
              />
              <PlantSlider
                label={t('Urlopy i absencje chorobowe', 'Vacations & Sick Leave')}
                unit="os"
                value={params.absent_ops}
                min={0}
                max={6}
                onChange={(v) => updateParam('absent_ops', v)}
              />
              <PlantSlider
                label={t('Obsługa 1:1 (cykl ≤)', '1:1 Tending (cycle ≤)')}
                unit="min"
                value={params.t_1to1}
                min={1.0}
                max={8.0}
                step={0.5}
                onChange={(v) => updateParam('t_1to1', v)}
              />
              <PlantSlider
                label={t('Obsługa 1:2 (cykl ≤, powyżej 1:3)', '1:2 Tending (cycle ≤, else 1:3)')}
                unit="min"
                value={params.t_1to2}
                min={5.0}
                max={25.0}
                step={0.5}
                onChange={(v) => updateParam('t_1to2', v)}
              />
              <PlantSlider
                label={t('Strefa zamrożona planu', 'Frozen Zone Horizon')}
                unit="dni"
                value={params.frozen_days}
                min={0}
                max={7}
                step={1}
                onChange={(v) => updateParam('frozen_days', v)}
              />
              <PlantSlider
                label={t('Poślizg dostawy stali', 'Material Lead Buffer')}
                unit="dni"
                value={params.lead_buffer_days}
                min={0}
                max={10}
                onChange={(v) => updateParam('lead_buffer_days', v)}
              />
              <PlantSlider
                label={t('Poślizg kooperacji (cynk / RAL)', 'Coating / Heat Buffer')}
                unit="dni"
                value={params.coop_buffer_days}
                min={0}
                max={10}
                onChange={(v) => updateParam('coop_buffer_days', v)}
              />
            </div>
          </div>

          {/* Open P-F Early-Warning Alerts Card (mfg-predictive-maintenance) */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">{t('Wczesne sygnały P-F z hali', 'P-F Early Machine Warnings')}</span>
              </div>
              <Badge variant="outline" className="font-mono">
                {pfAlertCount}
              </Badge>
            </div>

            {pfAlertCount === 0 ? (
              <div className="text-xs text-muted-foreground">
                {t('Brak otwartych zgłoszeń usterek z terminali operatorskich.', 'No open abnormality tags reported from shop-floor terminals.')}
              </div>
            ) : (
              <div className="space-y-2">
                {schedule?.maintenance_alerts.map((al) => (
                  <div
                    key={al.id}
                    className={cn(
                      'rounded-md border border-l-4 p-2.5 text-xs space-y-1.5',
                      al.severity === 'red'
                        ? 'border-rose-500/40 border-l-rose-500 bg-rose-500/10'
                        : 'border-amber-500/40 border-l-amber-500 bg-amber-500/10',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 font-mono">
                      <span className="font-semibold">
                        {al.machine_id} · {al.id} ({al.operator_code})
                      </span>
                      <span>
                        {t('Okno P-F', 'P-F window')}: {al.pf_window_hours}h
                      </span>
                    </div>
                    <div className="text-foreground">{al.symptom}</div>
                    <div className="flex justify-end">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-6 px-2 text-[11px]"
                        onClick={async () => {
                          await resolveMachineAlert({ data: { alertId: al.id } })
                          await refreshSchedule(params)
                        }}
                      >
                        <Check className="h-3 w-3" />
                        <span>{t('Potwierdź usunięcie usterki', 'Mark Resolved')}</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: MACHINE TIMELINE + WORK ORDERS */}
        <div className="space-y-4 lg:col-span-8">
          {/* Machine Timeline + Spindle Hours TBM Counter */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-sm font-medium">{t('Obciążenie maszyn i liczniki przeglądów TBM', 'Machine Load & TBM Service Counters')}</span>
              </div>

              <Dialog open={addMachOpen} onOpenChange={setAddMachOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="h-7 text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('Dodaj gniazdo', 'Add Workstation')}</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md space-y-4 text-xs">
                  <DialogTitle className="text-sm font-medium">
                    {t('Nowe gniazdo produkcyjne', 'New Workstation')}
                  </DialogTitle>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault()
                      setBusy(true)
                      try {
                        await mutateMachine({
                          data: {
                            action: 'create',
                            id: machId,
                            machineType: machType,
                            label: machLabel,
                            axes: machAxes,
                            pmIntervalHours: machPmHours,
                          },
                        })
                        setAddMachOpen(false)
                        await refreshSchedule(params)
                      } finally {
                        setBusy(false)
                      }
                    }}
                    className="space-y-3"
                  >
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Kod gniazda', 'Code')}</span>
                        <input
                          value={machId}
                          onChange={(e) => setMachId(e.target.value)}
                          required
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Grupa technologiczna', 'Process Group')}</span>
                        <select
                          value={machType}
                          onChange={(e) => setMachType(e.target.value)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <option value="laser">{t('Laser / Piła', 'Laser / Saw')}</option>
                          <option value="press_brake">{t('Prasa krawędziowa', 'Press Brake')}</option>
                          <option value="welding">{t('Spawalnia TIG/MAG / Lakiernia', 'Welding / Coating')}</option>
                          <option value="grinder">{t('Szlifierka / EDM', 'Grinder / EDM')}</option>
                          <option value="mill">{t('Frezarka CNC', 'CNC Mill')}</option>
                          <option value="lathe">{t('Tokarka CNC', 'CNC Lathe')}</option>
                        </select>
                      </label>
                      <label className="space-y-1 col-span-2">
                        <span className="text-muted-foreground">{t('Nazwa stanowiska', 'Workstation Name')}</span>
                        <input
                          value={machLabel}
                          onChange={(e) => setMachLabel(e.target.value)}
                          required
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Pole robocze', 'Envelope')}</span>
                        <input
                          value={machAxes}
                          onChange={(e) => setMachAxes(e.target.value)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Interwał przeglądu TBM (h)', 'PM Interval (h)')}</span>
                        <input
                          type="number"
                          min={50}
                          value={machPmHours}
                          onChange={(e) => setMachPmHours(parseInt(e.target.value, 10) || 400)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                    </div>
                    <div className="flex justify-end pt-1">
                      <Button type="submit" size="sm" disabled={busy}>
                        {t('Dodaj stanowisko', 'Save Workstation')}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>

            <div className="space-y-2">
              {schedule?.machines.map((m) => {
                const isDbBacked = schedule.db_machines.some((dm) => dm.id === m.id)
                const cap = Math.max(1, schedule.horizon_cap_min)
                return (
                  <div
                    key={m.id}
                    className={cn(
                      'grid grid-cols-12 items-center gap-2 rounded-md border bg-background px-2.5 py-2',
                      m.health_state === 'offline'
                        ? 'border-dashed border-rose-500/50 opacity-65'
                        : m.health_state === 'pf_warning'
                          ? 'border-l-4 border-amber-500/50 border-l-amber-500'
                          : 'border-border',
                    )}
                  >
                    <div className="col-span-5 sm:col-span-4 flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        disabled={!isDbBacked || busy}
                        onClick={() => void handleToggleMachine(m.id)}
                        title={m.online ? t('Przełącz w tryb serwisowy', 'Set to Maintenance') : t('Przywróć do pracy', 'Bring Online')}
                        className={cn(
                          'inline-flex h-6 w-6 items-center justify-center rounded border text-[10px] shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          m.online
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'border-rose-500/50 bg-rose-500/15 text-rose-600 dark:text-rose-400',
                        )}
                      >
                        <Power className="h-3 w-3" />
                      </button>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold">{m.id}</span>
                          {m.health_state === 'pf_warning' && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.2 font-mono text-[10px] text-amber-700 dark:text-amber-300">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              P-F
                            </span>
                          )}
                          {m.health_state === 'pm_due' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await mutateMachine({ data: { action: 'reset_pm', id: m.id } })
                                await refreshSchedule(params)
                              }}
                              title={t('Zatwierdź wykonanie przeglądu TBM', 'Confirm PM Service Completed')}
                              className="inline-flex items-center gap-0.5 rounded bg-secondary px-1.5 py-0.2 font-mono text-[10px] text-foreground hover:bg-accent"
                            >
                              TBM {m.pm_due_pct}%
                            </button>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {m.online
                            ? `${m.label} · ${m.run_hours}/${m.pm_interval_hours}h`
                            : t('Wyłączona — Serwis / Awaria', 'Offline — Maintenance')}
                        </div>
                      </div>
                    </div>

                    <div className="col-span-4 sm:col-span-6">
                      <div className="relative h-6 w-full overflow-hidden rounded border border-border bg-secondary/40">
                        {m.online &&
                          m.blocks.map((b, idx) => {
                            const leftPct = Math.min(98, (b.start_min / cap) * 100)
                            const widthPct = Math.max(4, Math.min(100 - leftPct, (b.duration_min / cap) * 100))
                            return (
                              <div
                                key={`${b.wo_id}-${idx}`}
                                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                                title={`${b.wo_id} (${b.part_number}) · ${b.duration_min} min`}
                                className={cn(
                                  'absolute top-0.5 bottom-0.5 flex items-center gap-1 overflow-hidden rounded-sm px-1.5 font-mono text-[10px] font-medium whitespace-nowrap border',
                                  b.status === 'running'
                                    ? 'bg-emerald-500/25 border-emerald-500/60 text-foreground'
                                    : b.frozen
                                      ? 'bg-secondary border-foreground/40 text-foreground'
                                      : 'bg-primary text-primary-foreground border-primary',
                                )}
                              >
                                {b.frozen && <Lock className="h-2.5 w-2.5 shrink-0" />}
                                <span>{b.wo_id}</span>
                              </div>
                            )
                          })}
                      </div>
                    </div>

                    <div className="col-span-3 sm:col-span-2 flex items-center justify-end gap-1.5 font-mono tabular-nums">
                      <div className="text-right">
                        <div className="text-xs font-semibold">{m.online ? `${m.util_pct}%` : 'SERWIS'}</div>
                        <div className="text-[10px] text-muted-foreground">{m.booked_min}m</div>
                      </div>
                      {isDbBacked && (
                        <button
                          type="button"
                          onClick={async () => {
                            await mutateMachine({ data: { action: 'delete', id: m.id } })
                            await refreshSchedule(params)
                          }}
                          className="rounded p-0.5 text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          title={t('Usuń gniazdo', 'Remove workstation')}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Work Orders Queue with Frozen Zone, -7d Steel PO & DHL Courier */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium">{t('Kolejka zleceń produkcyjnych (MRP / Hala)', 'Production Work Orders')}</span>
              </div>

              <Dialog open={addOpen} onOpenChange={setAddOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="h-7 text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('Nowe zlecenie', 'Add Work Order')}</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md space-y-4">
                  <DialogTitle className="text-sm font-medium">
                    {t('Dodaj zlecenie do harmonogramu', 'Add Work Order to Schedule')}
                  </DialogTitle>
                  <form onSubmit={(e) => void handleCreateOrder(e)} className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Indeks / Nr rys.', 'Drawing No.')}</span>
                        <input
                          value={newPart}
                          onChange={(e) => setNewPart(e.target.value)}
                          required
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Kod kontrahenta', 'Contractor Code')}</span>
                        <input
                          value={newAcct}
                          onChange={(e) => setNewAcct(e.target.value)}
                          required
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Materiał', 'Alloy Grade')}</span>
                        <input
                          value={newMat}
                          onChange={(e) => setNewMat(e.target.value)}
                          required
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Gniazdo główne', 'Workstation Group')}</span>
                        <select
                          value={newType}
                          onChange={(e) => setNewType(e.target.value)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <option value="mill">{t('Frezarka CNC', 'CNC Mill')}</option>
                          <option value="lathe">{t('Tokarka CNC', 'CNC Lathe')}</option>
                          <option value="laser">{t('Laser / Piła', 'Laser / Saw')}</option>
                          <option value="press_brake">{t('Prasa krawędziowa', 'Press Brake')}</option>
                          <option value="welding">{t('Spawalnia TIG/MAG', 'Welding')}</option>
                          <option value="grinder">{t('Szlifierka / EDM', 'Grinder / EDM')}</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Ilość (szt.)', 'Qty (pcs)')}</span>
                        <input
                          type="number"
                          min={1}
                          value={newQty}
                          onChange={(e) => setNewQty(parseInt(e.target.value, 10) || 1)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Uzbrojenie (min)', 'Setup (min)')}</span>
                        <input
                          type="number"
                          min={5}
                          value={newSetup}
                          onChange={(e) => setNewSetup(parseFloat(e.target.value) || 15)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Cykl / szt. (min)', 'Cycle / pc (min)')}</span>
                        <input
                          type="number"
                          step="0.1"
                          min={0.2}
                          value={newCycle}
                          onChange={(e) => setNewCycle(parseFloat(e.target.value) || 1)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Termin klienta (dni)', 'Customer Due (d)')}</span>
                        <input
                          type="number"
                          min={1}
                          value={newDue}
                          onChange={(e) => setNewDue(parseInt(e.target.value, 10) || 7)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Wyprzedzenie stali (dni)', 'Steel Lead (d)')}</span>
                        <input
                          type="number"
                          min={1}
                          value={newLead}
                          onChange={(e) => setNewLead(parseInt(e.target.value, 10) || 7)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Kooperacja zewn. (dni)', 'Coating / Heat (d)')}</span>
                        <input
                          type="number"
                          min={0}
                          value={newCoop}
                          onChange={(e) => setNewCoop(parseInt(e.target.value, 10) || 0)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <Button type="submit" size="sm" disabled={busy}>
                        {t('Zapisz zlecenie', 'Add Work Order')}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-background/60 text-[11px] text-muted-foreground">
                  <tr>
                    <th className="px-2 py-2 font-medium">{t('Poz.', 'Seq')}</th>
                    <th className="px-2.5 py-2 font-medium">{t('Zlecenie', 'Order')}</th>
                    <th className="px-2 py-2 font-medium">{t('Gniazdo', 'Mach.')}</th>
                    <th className="px-2 py-2 text-right font-medium">{t('Szt.', 'Qty')}</th>
                    <th className="px-2 py-2 text-right font-medium">{t('Cykl', 'Cycle')}</th>
                    <th className="px-2 py-2 text-center font-medium">{t('Obsada', 'Ratio')}</th>
                    <th className="px-2 py-2 font-medium">{t('Stal (-7d)', 'Steel PO')}</th>
                    <th className="px-2 py-2 font-medium">{t('Kurier', 'DHL')}</th>
                    <th className="px-2.5 py-2 text-right font-medium">{t('Spływ / Termin', 'Ship / Due')}</th>
                    <th className="px-2 py-2 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono tabular-nums">
                  {schedule?.work_orders.map((wo, idx) => {
                    const edit = editMap[wo.id] ?? {
                      qty: String(wo.qty),
                      cycle: String(wo.cycle_min),
                      due: String(wo.due_days),
                    }
                    const isDone = wo.status === 'completed'
                    return (
                      <tr key={wo.id} className={cn('transition-colors hover:bg-secondary/30', isDone && 'opacity-55')}>
                        <td className="px-2 py-2">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              title={
                                wo.frozen
                                  ? t('Odblokuj ze strefy zamrożonej', 'Unfreeze order')
                                  : t('Zablokuj w strefie zamrożonej', 'Freeze order')
                              }
                              onClick={async () => {
                                await mutateWorkOrder({ data: { action: 'toggle_frozen', woId: wo.id } })
                                await refreshSchedule(params)
                              }}
                              className={cn(
                                'rounded p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                wo.frozen ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {wo.frozen ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                            </button>
                            {params.dispatch_rule === 'manual' && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0 || busy}
                                  onClick={async () => {
                                    await mutateWorkOrder({ data: { action: 'reorder', woId: wo.id, direction: 'up' } })
                                    await refreshSchedule(params)
                                  }}
                                  className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-25"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === schedule.work_orders.length - 1 || busy}
                                  onClick={async () => {
                                    await mutateWorkOrder({ data: { action: 'reorder', woId: wo.id, direction: 'down' } })
                                    await refreshSchedule(params)
                                  }}
                                  className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-25"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>

                        <td className="px-2.5 py-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold">{wo.id}</span>
                            <span className="text-[10px] text-muted-foreground">{wo.customer}</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {wo.part_number} · {wo.material}
                          </div>
                        </td>

                        <td className="px-2 py-2">
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {wo.assigned_machine}
                          </Badge>
                        </td>

                        <td className="px-2 py-2 text-right">
                          <input
                            type="number"
                            min={1}
                            disabled={isDone}
                            value={edit.qty}
                            onChange={(e) =>
                              setEditMap((prev) => ({
                                ...prev,
                                [wo.id]: { ...edit, qty: e.target.value },
                              }))
                            }
                            onBlur={() => void handleCommitInline(wo.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleCommitInline(wo.id)
                            }}
                            className="w-13 rounded border border-border bg-background px-1.5 py-0.5 text-right text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        </td>

                        <td className="px-2 py-2 text-right">
                          <input
                            type="number"
                            step="0.1"
                            min={0.2}
                            disabled={isDone}
                            value={edit.cycle}
                            onChange={(e) =>
                              setEditMap((prev) => ({
                                ...prev,
                                [wo.id]: { ...edit, cycle: e.target.value },
                              }))
                            }
                            onBlur={() => void handleCommitInline(wo.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleCommitInline(wo.id)
                            }}
                            className="w-13 rounded border border-border bg-background px-1.5 py-0.5 text-right text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        </td>

                        <td className="px-2 py-2 text-center">
                          <Badge
                            variant={wo.ratio_label === '1:1' ? 'warning' : 'secondary'}
                            className="font-mono text-[10px]"
                          >
                            {wo.ratio_label}
                          </Badge>
                        </td>

                        <td className="px-2 py-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await mutateWorkOrder({ data: { action: 'toggle_po', woId: wo.id } })
                              await refreshSchedule(params)
                            }}
                            className={cn(
                              'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                              wo.steel_ordered
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : wo.po_urgent
                                  ? 'border-dashed border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-medium'
                                  : 'border-border bg-background text-muted-foreground',
                            )}
                          >
                            {wo.steel_ordered ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>{t('Zamów.', 'Ordered')}</span>
                              </>
                            ) : (
                              <>
                                <AlertCircle className="h-3 w-3" />
                                <span>D{wo.po_deadline_day >= 0 ? `+${wo.po_deadline_day}` : wo.po_deadline_day}</span>
                              </>
                            )}
                          </button>
                        </td>

                        <td className="px-2 py-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await mutateWorkOrder({ data: { action: 'toggle_dhl', woId: wo.id } })
                              await refreshSchedule(params)
                            }}
                            className={cn(
                              'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                              wo.dhl_booked
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-border bg-background text-muted-foreground hover:text-foreground',
                            )}
                          >
                            <Truck className="h-3 w-3" />
                            <span>{wo.dhl_booked ? 'OK' : `D+${Math.max(1, wo.dhl_deadline_day)}`}</span>
                          </button>
                        </td>

                        <td className="px-2.5 py-2 text-right">
                          {isDone ? (
                            <Badge variant="success">WZ</Badge>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <span
                                className={cn(
                                  'font-semibold',
                                  wo.late_vs_due && 'text-rose-600 dark:text-rose-400 underline decoration-dashed',
                                )}
                              >
                                +{wo.ship_day}d
                              </span>
                              <span className="text-muted-foreground">/</span>
                              <input
                                type="number"
                                min={1}
                                value={edit.due}
                                title={t('Wymagany termin dostawy (dni)', 'Due days')}
                                onChange={(e) =>
                                  setEditMap((prev) => ({
                                    ...prev,
                                    [wo.id]: { ...edit, due: e.target.value },
                                  }))
                                }
                                onBlur={() => void handleCommitInline(wo.id)}
                                className="w-10 rounded border border-border bg-background px-1 py-0.5 text-right text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              />
                            </div>
                          )}
                        </td>

                        <td className="px-2 py-2 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              setDeletedOrderBackup(wo)
                              await mutateWorkOrder({ data: { action: 'delete', woId: wo.id } })
                              await refreshSchedule(params)
                            }}
                            className="rounded p-1 text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            title={t('Usuń zlecenie', 'Remove order')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <UndoToast
        message={
          deletedOrderBackup
            ? t(`Usunięto zlecenie ${deletedOrderBackup.id}`, `Removed ${deletedOrderBackup.id}`)
            : null
        }
        undoLabel={t('Cofnij', 'Undo')}
        onUndo={
          deletedOrderBackup
            ? () => {
                const backup = deletedOrderBackup
                void (async () => {
                  await mutateWorkOrder({ data: { action: 'restore', order: backup } })
                  await refreshSchedule(params)
                })()
              }
            : undefined
        }
        onDismiss={() => setDeletedOrderBackup(null)}
      />
    </div>
  )
}
