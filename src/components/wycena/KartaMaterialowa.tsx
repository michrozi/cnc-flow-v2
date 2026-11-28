import { Plus, Trash2 } from 'lucide-react'
import { fmtPl, fmtPln } from '#/lib/format'
import { equivalentRatePct } from '#/lib/pricing'
import type { PricingConvention, RoutingOp, TierBreakdown, WorkCenter } from '#/lib/pricing'
import { TierPricingTable } from './TierPricingTable'

interface KartaMaterialowaProps {
  workCenters: WorkCenter[]
  coopServices: Array<{ id: string; name: string; unit: string; price_pln: number; lead_days: number }>
  routing: RoutingOp[]
  setRouting: (ops: RoutingOp[]) => void
  programmingMin: number
  setProgrammingMin: (v: number) => void
  repeatOrder: boolean
  setRepeatOrder: (v: boolean) => void
  freeIssue: boolean
  grossMassKg: number
  matRatePlnKg: number
  setMatRatePlnKg: (v: number) => void
  cuttingPerPcPln: number
  setCuttingPerPcPln: (v: number) => void
  coopPerPcPln: number
  setCoopPerPcPln: (v: number) => void
  coopLabel: string
  setCoopLabel: (v: string) => void
  assemblyMin: number
  setAssemblyMin: (v: number) => void
  toolsPerPcPln: number
  setToolsPerPcPln: (v: number) => void
  otherPerBatchPln: number
  setOtherPerBatchPln: (v: number) => void
  convention: PricingConvention
  setConvention: (c: PricingConvention) => void
  tierRows: TierBreakdown[]
  selectedQty: number
  setSelectedQty: (q: number) => void
}

export function KartaMaterialowa(p: KartaMaterialowaProps) {
  const eq = equivalentRatePct(p.convention.pricingMode, p.convention.ratePct)

  function updateOp(id: string, patch: Partial<RoutingOp>) {
    p.setRouting(p.routing.map((op) => (op.id === id ? { ...op, ...patch } : op)))
  }

  function addOperation() {
    const wc = p.workCenters[0]
    const nextStep = (p.routing[p.routing.length - 1]?.stepNo || 0) + 10
    p.setRouting([
      ...p.routing,
      {
        id: `op-${Date.now()}`,
        stepNo: nextStep,
        name: 'Operacja',
        workCenterId: wc?.id || 'wc-mill',
        workCenterName: wc?.name || 'Frezarki CNC',
        ratePlnH: wc?.ratePlnH || 240,
        setupMin: 20,
        cycleMin: 3,
      },
    ])
  }

  return (
    <section className="rounded-2xl bg-surface p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-foreground">Kalkulacja</h2>
        <button
          type="button"
          onClick={addOperation}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-background px-3.5 text-xs font-medium text-foreground ring-1 ring-border transition-colors hover:bg-surface-high"
        >
          <Plus className="h-3.5 w-3.5 text-primary" />
          <span>Operacja</span>
        </button>
      </div>

      {/* Operation Routing Table */}
      <div className="overflow-x-auto rounded-xl bg-background ring-1 ring-border/70">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border/70 text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5 font-medium">Krok</th>
              <th className="px-3 py-2.5 font-medium">Operacja</th>
              <th className="px-3 py-2.5 font-medium">Gniazdo</th>
              <th className="px-3 py-2.5 font-medium text-right">zł/h</th>
              <th className="px-3 py-2.5 font-medium text-right">Tp-z</th>
              <th className="px-3 py-2.5 font-medium text-right">Tj</th>
              <th className="px-3 py-2.5 font-medium text-right">Koszt/szt.</th>
              <th className="px-2 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {p.routing.map((op) => (
              <tr key={op.id}>
                <td className="px-3 py-2 font-mono text-muted-foreground">Op {op.stepNo}</td>
                <td className="px-3 py-2">
                  <input
                    type="text"
                    value={op.name}
                    onChange={(e) => updateOp(op.id, { name: e.target.value })}
                    className="h-8 w-full min-w-[160px] rounded-lg bg-surface px-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </td>
                <td className="px-3 py-2">
                  <select
                    value={op.workCenterId}
                    onChange={(e) => {
                      const wc = p.workCenters.find((w) => w.id === e.target.value)
                      if (wc) updateOp(op.id, { workCenterId: wc.id, workCenterName: wc.name, ratePlnH: wc.ratePlnH })
                    }}
                    className="h-8 rounded-lg bg-surface px-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    {p.workCenters.map((wc) => (
                      <option key={wc.id} value={wc.id}>{wc.name}</option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2 text-right">
                  <input
                    type="number"
                    value={op.ratePlnH}
                    onChange={(e) => updateOp(op.id, { ratePlnH: Math.max(0, Number(e.target.value) || 0) })}
                    className="h-8 w-20 rounded-lg bg-surface px-2 text-right font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </td>
                <td className="px-3 py-2 text-right">
                  <input
                    type="number"
                    value={op.setupMin}
                    onChange={(e) => updateOp(op.id, { setupMin: Math.max(0, Number(e.target.value) || 0) })}
                    className="h-8 w-16 rounded-lg bg-surface px-2 text-right font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </td>
                <td className="px-3 py-2 text-right">
                  <input
                    type="number"
                    step="0.1"
                    value={op.cycleMin}
                    onChange={(e) => updateOp(op.id, { cycleMin: Math.max(0, Number(e.target.value) || 0) })}
                    className="h-8 w-16 rounded-lg bg-surface px-2 text-right font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {fmtPln((op.cycleMin / 60) * op.ratePlnH)}
                </td>
                <td className="px-2 py-2 text-right">
                  {p.routing.length > 1 && (
                    <button
                      type="button"
                      onClick={() => p.setRouting(p.routing.filter((x) => x.id !== op.id))}
                      aria-label="Usuń"
                      className="rounded-full p-1 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Cost Drivers */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-background p-3.5 space-y-2.5 ring-1 ring-border/70">
          <p className="text-xs font-medium text-foreground">Programowanie</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Czas [min]</span>
            <input
              type="number"
              value={p.programmingMin}
              onChange={(e) => p.setProgrammingMin(Math.max(0, Number(e.target.value) || 0))}
              className="h-8 w-20 rounded-lg bg-surface px-2 text-right font-mono text-xs tabular-nums"
            />
          </div>
          <select
            value={p.convention.progAmortMode}
            onChange={(e) =>
              p.setConvention({ ...p.convention, progAmortMode: e.target.value as 'raz_na_rysunek' | 'na_partie' })
            }
            className="h-8 w-full rounded-lg bg-surface px-2 text-xs"
          >
            <option value="raz_na_rysunek">Raz na rysunek</option>
            <option value="na_partie">Na każdą partię</option>
          </select>
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={p.repeatOrder}
              onChange={(e) => p.setRepeatOrder(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-primary"
            />
            <span>Powtórzenie (0 zł)</span>
          </label>
        </div>

        <div className="rounded-xl bg-background p-3.5 space-y-2.5 ring-1 ring-border/70">
          <p className="text-xs font-medium text-foreground">Materiał</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Stal [zł/kg]</span>
            <input
              type="number"
              step="0.5"
              disabled={p.freeIssue}
              value={p.matRatePlnKg}
              onChange={(e) => p.setMatRatePlnKg(Math.max(0, Number(e.target.value) || 0))}
              className="h-8 w-20 rounded-lg bg-surface px-2 text-right font-mono text-xs tabular-nums disabled:opacity-45"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Przygotówka</span>
            <span className="font-mono text-xs font-medium tabular-nums">
              {p.freeIssue ? '0,00 zł' : fmtPln(p.grossMassKg * p.matRatePlnKg)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Cięcie [zł]</span>
            <input
              type="number"
              step="0.5"
              value={p.cuttingPerPcPln}
              onChange={(e) => p.setCuttingPerPcPln(Math.max(0, Number(e.target.value) || 0))}
              className="h-8 w-20 rounded-lg bg-surface px-2 text-right font-mono text-xs tabular-nums"
            />
          </div>
        </div>

        <div className="rounded-xl bg-background p-3.5 space-y-2.5 ring-1 ring-border/70">
          <p className="text-xs font-medium text-foreground">Kooperacja</p>
          <select
            value=""
            onChange={(e) => {
              const svc = p.coopServices.find((s) => s.id === e.target.value)
              if (svc) {
                p.setCoopLabel(svc.name)
                p.setCoopPerPcPln(svc.unit === 'kg' ? Number((svc.price_pln * Math.max(0.2, p.grossMassKg)).toFixed(2)) : svc.price_pln)
              }
            }}
            className="h-8 w-full rounded-lg bg-surface px-2 text-xs"
          >
            <option value="">Wybierz usługę</option>
            {p.coopServices.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {fmtPl(s.price_pln, 2)} zł/{s.unit}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Usługa"
            value={p.coopLabel}
            onChange={(e) => p.setCoopLabel(e.target.value)}
            className="h-8 w-full rounded-lg bg-surface px-2.5 text-xs"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Koszt [zł/szt.]</span>
            <input
              type="number"
              step="1"
              value={p.coopPerPcPln}
              onChange={(e) => p.setCoopPerPcPln(Math.max(0, Number(e.target.value) || 0))}
              className="h-8 w-20 rounded-lg bg-surface px-2 text-right font-mono text-xs tabular-nums"
            />
          </div>
        </div>

        <div className="rounded-xl bg-background p-3.5 space-y-2.5 ring-1 ring-border/70">
          <p className="text-xs font-medium text-foreground">Pozostałe</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Montaż [min]</span>
            <input
              type="number"
              value={p.assemblyMin}
              onChange={(e) => p.setAssemblyMin(Math.max(0, Number(e.target.value) || 0))}
              className="h-8 w-20 rounded-lg bg-surface px-2 text-right font-mono text-xs tabular-nums"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Narzędzia [zł]</span>
            <input
              type="number"
              step="0.5"
              value={p.toolsPerPcPln}
              onChange={(e) => p.setToolsPerPcPln(Math.max(0, Number(e.target.value) || 0))}
              className="h-8 w-20 rounded-lg bg-surface px-2 text-right font-mono text-xs tabular-nums"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Partia [zł]</span>
            <input
              type="number"
              step="5"
              value={p.otherPerBatchPln}
              onChange={(e) => p.setOtherPerBatchPln(Math.max(0, Number(e.target.value) || 0))}
              className="h-8 w-20 rounded-lg bg-surface px-2 text-right font-mono text-xs tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Pricing Convention Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-high px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex rounded-full bg-background p-0.5 text-xs ring-1 ring-border/70">
            <button
              type="button"
              onClick={() => p.setConvention({ ...p.convention, pricingMode: 'narzut' })}
              className={
                p.convention.pricingMode === 'narzut'
                  ? 'rounded-full bg-primary px-3 py-1 font-medium text-primary-foreground'
                  : 'rounded-full px-3 py-1 text-muted-foreground hover:text-foreground'
              }
            >
              Narzut
            </button>
            <button
              type="button"
              onClick={() => p.setConvention({ ...p.convention, pricingMode: 'marza' })}
              className={
                p.convention.pricingMode === 'marza'
                  ? 'rounded-full bg-primary px-3 py-1 font-medium text-primary-foreground'
                  : 'rounded-full px-3 py-1 text-muted-foreground hover:text-foreground'
              }
            >
              Marża
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <input
              type="number"
              aria-label="Stawka %"
              value={p.convention.ratePct}
              onChange={(e) =>
                p.setConvention({ ...p.convention, ratePct: Math.max(0, Math.min(85, Number(e.target.value) || 0)) })
              }
              className="h-8 w-16 rounded-lg bg-background px-2 text-right font-mono tabular-nums ring-1 ring-border/70"
            />
            <span className="text-muted-foreground">%</span>
            <span className="font-mono text-[11px] text-muted-foreground">
              ({eq.altMode === 'narzut' ? 'narzut' : 'marża'} {fmtPl(eq.altPct, 1)}%)
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Braki</span>
            <input
              type="number"
              step="0.5"
              value={p.convention.scrapPct}
              onChange={(e) =>
                p.setConvention({ ...p.convention, scrapPct: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })
              }
              className="h-8 w-14 rounded-lg bg-background px-2 text-right font-mono tabular-nums ring-1 ring-border/70"
            />
            <span className="text-muted-foreground">%</span>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={p.convention.includeDhl}
            onChange={(e) => p.setConvention({ ...p.convention, includeDhl: e.target.checked })}
            className="h-4 w-4 rounded accent-primary"
          />
          <span>DHL</span>
        </label>
      </div>

      <TierPricingTable
        convention={p.convention}
        tierRows={p.tierRows}
        selectedQty={p.selectedQty}
        setSelectedQty={p.setSelectedQty}
      />
    </section>
  )
}
