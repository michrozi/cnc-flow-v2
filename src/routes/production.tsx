import { createFileRoute } from '@tanstack/react-router'
import React, { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Plus,
  Power,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '#/components/ui/dialog'
import { Slider } from '#/components/ui/slider'
import { useAppPrefs } from '#/lib/i18n'
import { cn } from '#/lib/utils'
import {
  mutateMachine,
  mutateWorkOrder,
  runProductionSchedule,
  toggleMachineStatus,
  type ScheduleParams,
  type ScheduleResult,
} from '#/server/engine'

export const Route = createFileRoute('/production')({
  component: ProductionCalculatorPage,
})

const DEFAULT_PARAMS: ScheduleParams = {
  lathes: 2,
  mills: 7,
  shifts: 2,
  shift_min: 450,
  oee_pct: 85,
  operators_per_shift: 4,
  absent_ops: 0,
  t_1to1: 2.0,
  t_1to2: 8.0,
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
            className="w-15 rounded border border-border bg-background px-1.5 py-0.5 text-right font-mono text-xs tabular-nums focus:outline-none focus:ring-1 focus:ring-ring"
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
  const [editMap, setEditMap] = useState<Record<string, { qty: string; cycle: string }>>({})

  const [addMachOpen, setAddMachOpen] = useState<boolean>(false)
  const [machId, setMachId] = useState<string>('LSR-1')
  const [machType, setMachType] = useState<string>('laser')
  const [machLabel, setMachLabel] = useState<string>('Laser Fiber 6kW')
  const [machAxes, setMachAxes] = useState<string>('3000x1500')

  const [addOpen, setAddOpen] = useState<boolean>(false)
  const [newPart, setNewPart] = useState<string>('DWG-6640-FLANGE')
  const [newAcct, setNewAcct] = useState<string>('ACCT-312')
  const [newMat, setNewMat] = useState<string>('1.4571')
  const [newType, setNewType] = useState<string>('lathe')
  const [newQty, setNewQty] = useState<number>(45)
  const [newSetup, setNewSetup] = useState<number>(40)
  const [newCycle, setNewCycle] = useState<number>(6.5)
  const [newLead, setNewLead] = useState<number>(5)
  const [newCoop, setNewCoop] = useState<number>(0)

  const refreshSchedule = useCallback(async (nextParams: ScheduleParams) => {
    setBusy(true)
    try {
      const res = await runProductionSchedule({ data: nextParams })
      setSchedule(res)
      const nextEdits: Record<string, { qty: string; cycle: string }> = {}
      for (const wo of res.work_orders) {
        nextEdits[wo.id] = { qty: String(wo.qty), cycle: String(wo.cycle_min) }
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
    if (Number.isNaN(q) || Number.isNaN(c) || q <= 0 || c <= 0) return
    await mutateWorkOrder({ data: { action: 'update', woId, qty: q, cycleMin: c } })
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
        },
      })
      setAddOpen(false)
      await refreshSchedule(params)
    } finally {
      setBusy(false)
    }
  }

  const urgentPoCount = schedule?.work_orders.filter((w) => w.po_urgent).length ?? 0

  return (
    <div className="mx-auto max-w-[1380px] space-y-5">
      {/* Quiet Top Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-3.5">
        <div className="flex items-baseline gap-3">
          <h1 className="text-base font-semibold tracking-tight">{t('Harmonogram hali CNC', 'Production Schedule')}</h1>
          {schedule && (
            <span className="font-mono text-xs text-muted-foreground">
              {t('Czas realizacji portfela', 'Queue Lead Time')}: {schedule.horizon_days} {t('dni', 'days')}
            </span>
          )}
        </div>

        {schedule && (
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="text-muted-foreground">{t('Zdolność maszyny / dobę', 'Spindle / Day')}: </span>
              <span className="font-mono font-medium">{schedule.eff_day_min} min</span>
            </div>
            <div>
              <span className="text-muted-foreground">{t('Obciążenie obsady', 'Operator Load')}: </span>
              <span className="font-mono font-medium">{schedule.op_load_pct}%</span>
            </div>
            {urgentPoCount > 0 && (
              <Badge variant="warning">
                {urgentPoCount} {t('pilne zamówienia stali', 'urgent material POs')}
              </Badge>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN: CAPACITY CONTROLS */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-lg border border-border bg-card p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <span className="text-sm font-medium">{t('Zdolność produkcyjna i obsada', 'Capacity & Staffing')}</span>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2"
                onClick={() => setParams(DEFAULT_PARAMS)}
                title={t('Przywróć domyślne', 'Reset defaults')}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="space-y-3.5">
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
                label={t('Liczba zmian', 'Shifts / Day')}
                unit="×"
                value={params.shifts}
                min={1}
                max={3}
                onChange={(v) => updateParam('shifts', v)}
              />
              <PlantSlider
                label={t('Czas zmiany', 'Shift Length')}
                unit="min"
                value={params.shift_min}
                min={360}
                max={540}
                step={15}
                onChange={(v) => updateParam('shift_min', v)}
              />
              <PlantSlider
                label={t('Wydajność OEE', 'Efficiency (OEE)')}
                unit="%"
                value={params.oee_pct}
                min={45}
                max={100}
                step={1}
                onChange={(v) => updateParam('oee_pct', v)}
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
                label={t('Nieobecności / urlopy', 'Absent Operators')}
                unit="os"
                value={params.absent_ops}
                min={0}
                max={6}
                onChange={(v) => updateParam('absent_ops', v)}
              />
              <PlantSlider
                label={t('Obsługa 1:1 (cykl do)', '1:1 Dedicated Cycle ≤')}
                unit="min"
                value={params.t_1to1}
                min={0.5}
                max={6.0}
                step={0.5}
                onChange={(v) => updateParam('t_1to1', v)}
              />
              <PlantSlider
                label={t('Obsługa 1:2 (cykl do)', '1:2 Shared Cycle <')}
                unit="min"
                value={params.t_1to2}
                min={3.0}
                max={25.0}
                step={0.5}
                onChange={(v) => updateParam('t_1to2', v)}
              />
              <PlantSlider
                label={t('Opóźnienie dostawy surowca', 'Material Delivery Delay')}
                unit="d"
                value={params.lead_buffer_days}
                min={0}
                max={10}
                onChange={(v) => updateParam('lead_buffer_days', v)}
              />
              <PlantSlider
                label={t('Opóźnienie usług zewn. (lakiernia)', 'External Coating / Heat Delay')}
                unit="d"
                value={params.coop_buffer_days}
                min={0}
                max={10}
                onChange={(v) => updateParam('coop_buffer_days', v)}
              />
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: MACHINE TIMELINE + WORK ORDERS */}
        <div className="space-y-4 lg:col-span-8">
          {/* Machine Timeline */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium">{t('Obciążenie parku maszynowego', 'Machine Utilization')}</span>
                <span className="text-xs text-muted-foreground hidden sm:inline">
                  {t('Ikona zasilania włącza / wyłącza serwis', 'Power icon toggles maintenance')}
                </span>
              </div>

              <Dialog open={addMachOpen} onOpenChange={setAddMachOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="h-7 text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('Dodaj maszynę', 'Add Machine')}</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md space-y-4 text-xs">
                  <DialogTitle className="text-sm font-medium">
                    {t('Dodaj dowolną maszynę do hali', 'Add Machine / Workstation')}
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
                        <span className="text-muted-foreground">{t('Kod gniazda (np. LSR-1)', 'Machine Code')}</span>
                        <input
                          value={machId}
                          onChange={(e) => setMachId(e.target.value)}
                          required
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Rodzaj procesu', 'Process Type')}</span>
                        <select
                          value={machType}
                          onChange={(e) => setMachType(e.target.value)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5"
                        >
                          <option value="laser">{t('Laser / Piła / Waterjet', 'Laser / Saw / Waterjet')}</option>
                          <option value="press_brake">{t('Prasa krawędziowa (gięcie)', 'Press Brake (Bending)')}</option>
                          <option value="welding">{t('Spawalnia MIG/TIG / Montaż', 'Welding / Assembly')}</option>
                          <option value="grinder">{t('Szlifierka / EDM', 'Grinder / Wire EDM')}</option>
                          <option value="mill">{t('Frezarka CNC', 'CNC Mill')}</option>
                          <option value="lathe">{t('Tokarka CNC', 'CNC Lathe')}</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Nazwa maszyny', 'Machine Label')}</span>
                        <input
                          value={machLabel}
                          onChange={(e) => setMachLabel(e.target.value)}
                          required
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Pole robocze / Osie', 'Work Envelope')}</span>
                        <input
                          value={machAxes}
                          onChange={(e) => setMachAxes(e.target.value)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono"
                        />
                      </label>
                    </div>
                    <div className="flex justify-end pt-1">
                      <Button type="submit" size="sm" disabled={busy}>
                        {t('Zapisz maszynę', 'Save Machine')}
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
                      'grid grid-cols-12 items-center gap-2 rounded-md border border-border bg-background px-2.5 py-2',
                      !m.online && 'opacity-50',
                    )}
                  >
                    <div className="col-span-4 sm:col-span-3 flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        disabled={!isDbBacked || busy}
                        onClick={() => void handleToggleMachine(m.id)}
                        className={cn(
                          'inline-flex h-6 w-6 items-center justify-center rounded border text-[10px] shrink-0 transition-colors',
                          m.online
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                            : 'border-rose-500/40 bg-rose-500/10 text-rose-500',
                          isDbBacked && 'cursor-pointer hover:opacity-80',
                        )}
                      >
                        <Power className="h-3 w-3" />
                      </button>
                      <div className="truncate">
                        <div className="font-mono text-xs font-semibold">{m.id}</div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {m.online ? m.label : t('Serwis', 'Maintenance')}
                        </div>
                      </div>
                    </div>

                    <div className="col-span-5 sm:col-span-7">
                      <div className="relative h-6 w-full overflow-hidden rounded border border-border bg-secondary/40">
                        {m.online &&
                          m.blocks.map((b, idx) => {
                            const leftPct = Math.min(98, (b.start_min / cap) * 100)
                            const widthPct = Math.max(3, Math.min(100 - leftPct, (b.duration_min / cap) * 100))
                            return (
                              <div
                                key={`${b.wo_id}-${idx}`}
                                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                                title={`${b.wo_id} (${b.part_number}) · ${b.duration_min} min`}
                                className={cn(
                                  'absolute top-0.5 bottom-0.5 flex items-center overflow-hidden rounded-sm px-1.5 font-mono text-[10px] font-medium whitespace-nowrap border',
                                  b.status === 'running'
                                    ? 'bg-emerald-500/25 border-emerald-500/50 text-foreground'
                                    : 'bg-primary/85 border-primary text-primary-foreground',
                                )}
                              >
                                {b.wo_id}
                              </div>
                            )
                          })}
                      </div>
                    </div>

                    <div className="col-span-3 sm:col-span-2 flex items-center justify-end gap-1.5 font-mono tabular-nums">
                      <div className="text-right">
                        <div className="text-xs font-semibold">{m.online ? `${m.util_pct}%` : 'OFF'}</div>
                        <div className="text-[10px] text-muted-foreground">{m.booked_min}m</div>
                      </div>
                      {isDbBacked && (
                        <button
                          type="button"
                          onClick={async () => {
                            await mutateMachine({ data: { action: 'delete', id: m.id } })
                            await refreshSchedule(params)
                          }}
                          className="p-0.5 text-muted-foreground hover:text-rose-500 cursor-pointer"
                          title={t('Usuń maszynę', 'Delete machine')}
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

          {/* Work Orders Queue */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium">{t('Kolejka zleceń produkcyjnych', 'Work Order Queue')}</span>
                {(schedule?.work_orders.length ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await mutateWorkOrder({ data: { action: 'delete', woId: '*' } })
                      await refreshSchedule(params)
                    }}
                    className="text-xs text-muted-foreground hover:text-rose-500 cursor-pointer"
                  >
                    {t('Wyczyść kolejkę', 'Clear all')}
                  </button>
                )}
              </div>

              <Dialog open={addOpen} onOpenChange={setAddOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="h-7 text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('Dodaj zlecenie', 'New Order')}</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md space-y-4">
                  <DialogTitle className="text-sm font-medium">
                    {t('Nowe zlecenie produkcyjne', 'New Work Order')}
                  </DialogTitle>
                  <form onSubmit={(e) => void handleCreateOrder(e)} className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Nr rysunku', 'Drawing No.')}</span>
                        <input
                          value={newPart}
                          onChange={(e) => setNewPart(e.target.value)}
                          required
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Klient', 'Account')}</span>
                        <input
                          value={newAcct}
                          onChange={(e) => setNewAcct(e.target.value)}
                          required
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Materiał', 'Material')}</span>
                        <input
                          value={newMat}
                          onChange={(e) => setNewMat(e.target.value)}
                          required
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Typ maszyny', 'Machine Type')}</span>
                        <select
                          value={newType}
                          onChange={(e) => setNewType(e.target.value)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5"
                        >
                          <option value="mill">{t('Frezarka CNC', 'CNC Mill')}</option>
                          <option value="lathe">{t('Tokarka CNC', 'CNC Lathe')}</option>
                          <option value="laser">{t('Laser / Piła / Waterjet', 'Laser / Saw / Waterjet')}</option>
                          <option value="press_brake">{t('Prasa krawędziowa (gięcie)', 'Press Brake')}</option>
                          <option value="welding">{t('Spawalnia / Montaż', 'Welding / Assembly')}</option>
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
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Uzbrojenie (min)', 'Setup (min)')}</span>
                        <input
                          type="number"
                          min={5}
                          value={newSetup}
                          onChange={(e) => setNewSetup(parseFloat(e.target.value) || 15)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono"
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
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-muted-foreground">{t('Dostawa stali (dni)', 'Material Lead (d)')}</span>
                        <input
                          type="number"
                          min={1}
                          value={newLead}
                          onChange={(e) => setNewLead(parseInt(e.target.value, 10) || 3)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono"
                        />
                      </label>
                      <label className="space-y-1 col-span-2">
                        <span className="text-muted-foreground">{t('Kooperacja zewnętrzna (dni)', 'External Process (days)')}</span>
                        <input
                          type="number"
                          min={0}
                          value={newCoop}
                          onChange={(e) => setNewCoop(parseInt(e.target.value, 10) || 0)}
                          className="w-full rounded border border-border bg-background px-2.5 py-1.5 font-mono"
                        />
                      </label>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <Button type="submit" size="sm" disabled={busy}>
                        {t('Dodaj do planu', 'Add to Schedule')}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-background/50 text-[11px] text-muted-foreground">
                  <tr>
                    <th className="px-2.5 py-2 font-medium">{t('Kolejność', 'Order')}</th>
                    <th className="px-2.5 py-2 font-medium">{t('Zlecenie', 'Work Order')}</th>
                    <th className="px-2 py-2 font-medium">{t('Maszyna', 'Machine')}</th>
                    <th className="px-2 py-2 text-right font-medium">{t('Ilość', 'Qty')}</th>
                    <th className="px-2 py-2 text-right font-medium">{t('Cykl', 'Cycle')}</th>
                    <th className="px-2 py-2 text-center font-medium">{t('Obsada', 'Tending')}</th>
                    <th className="px-2 py-2 text-right font-medium">{t('Czas', 'Total')}</th>
                    <th className="px-2.5 py-2 font-medium">{t('Materiał', 'Material PO')}</th>
                    <th className="px-2.5 py-2 text-right font-medium">{t('Wysyłka', 'Ship')}</th>
                    <th className="px-2 py-2 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono tabular-nums">
                  {schedule?.work_orders.map((wo, idx) => {
                    const edit = editMap[wo.id] ?? { qty: String(wo.qty), cycle: String(wo.cycle_min) }
                    const isDone = wo.status === 'completed'
                    return (
                      <tr key={wo.id} className={cn('hover:bg-secondary/30', isDone && 'opacity-55')}>
                        <td className="px-2.5 py-2">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0 || busy}
                              onClick={async () => {
                                await mutateWorkOrder({ data: { action: 'reorder', woId: wo.id, direction: 'up' } })
                                await refreshSchedule(params)
                              }}
                              className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-25 cursor-pointer"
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
                              className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-25 cursor-pointer"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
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
                            className="w-14 rounded border border-border bg-background px-1.5 py-0.5 text-right text-xs"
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
                            className="w-14 rounded border border-border bg-background px-1.5 py-0.5 text-right text-xs"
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

                        <td className="px-2 py-2 text-right">{isDone ? '0m' : `${wo.effective_min}m`}</td>

                        <td className="px-2.5 py-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await mutateWorkOrder({ data: { action: 'toggle_po', woId: wo.id } })
                              await refreshSchedule(params)
                            }}
                            className={cn(
                              'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] transition-colors cursor-pointer',
                              wo.steel_ordered
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : wo.po_urgent
                                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                  : 'border-border bg-background text-muted-foreground',
                            )}
                          >
                            {wo.steel_ordered ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>{t('Zamówiono', 'Ordered')}</span>
                              </>
                            ) : (
                              <>
                                <AlertCircle className="h-3 w-3" />
                                <span>D{wo.po_deadline_day >= 0 ? `+${wo.po_deadline_day}` : wo.po_deadline_day}</span>
                              </>
                            )}
                          </button>
                        </td>

                        <td className="px-2.5 py-2 text-right font-semibold">
                          {isDone ? (
                            <Badge variant="success">WZ</Badge>
                          ) : (
                            <span>
                              +{wo.ship_day}d{wo.coop_days > 0 ? '*' : ''}
                            </span>
                          )}
                        </td>

                        <td className="px-2 py-2 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await mutateWorkOrder({ data: { action: 'delete', woId: wo.id } })
                              await refreshSchedule(params)
                            }}
                            className="rounded p-1 text-muted-foreground hover:text-rose-500 cursor-pointer"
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
    </div>
  )
}
