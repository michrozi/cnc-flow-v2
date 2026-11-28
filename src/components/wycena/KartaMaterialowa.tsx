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
    <section className="ui-panel p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-foreground">Kalkulacja</h2>
        <button type="button" onClick={addOperation} className="ui-btn ui-btn-secondary">
          <Plus className="h-4 w-4 shrink-0 text-primary" />
          <span>Operacja</span>
        </button>
      </div>

      {/* Operation Routing Table — wide non-clipping Operacja column */}
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-surface text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5 font-medium whitespace-nowrap">Krok</th>
              <th className="px-3 py-2.5 font-medium w-[36%] min-w-[260px]">Operacja</th>
              <th className="px-3 py-2.5 font-medium min-w-[250px]">Gniazdo</th>
              <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">zł/h</th>
              <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Tp-z [min]</th>
              <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Tj [min]</th>
              <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Koszt/szt.</th>
              <th className="px-2 py-2.5 w-9" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {p.routing.map((op) => (
              <tr key={op.id}>
                <td className="px-3 py-2.5 font-mono text-xs text-muted-foreground whitespace-nowrap">Op {op.stepNo}</td>
                <td className="px-3 py-2.5">
                  <input
                    type="text"
                    value={op.name}
                    onChange={(e) => updateOp(op.id, { name: e.target.value })}
                    className="ui-input w-full"
                  />
                </td>
                <td className="px-3 py-2.5">
                  <select
                    value={op.workCenterId}
                    onChange={(e) => {
                      const wc = p.workCenters.find((w) => w.id === e.target.value)
                      if (wc) updateOp(op.id, { workCenterId: wc.id, workCenterName: wc.name, ratePlnH: wc.ratePlnH })
                    }}
                    className="ui-select w-full"
                  >
                    {p.workCenters.map((wc) => (
                      <option key={wc.id} value={wc.id}>{wc.name}</option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <input
                    type="number"
                    value={op.ratePlnH}
                    onChange={(e) => updateOp(op.id, { ratePlnH: Math.max(0, Number(e.target.value) || 0) })}
                    className="ui-input w-20 text-right font-mono tabular-nums"
                  />
                </td>
                <td className="px-3 py-2.5 text-right">
                  <input
                    type="number"
                    value={op.setupMin}
                    onChange={(e) => updateOp(op.id, { setupMin: Math.max(0, Number(e.target.value) || 0) })}
                    className="ui-input w-18 text-right font-mono tabular-nums"
                  />
                </td>
                <td className="px-3 py-2.5 text-right">
                  <input
                    type="number"
                    step="0.1"
                    value={op.cycleMin}
                    onChange={(e) => updateOp(op.id, { cycleMin: Math.max(0, Number(e.target.value) || 0) })}
                    className="ui-input w-18 text-right font-mono tabular-nums"
                  />
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-sm font-medium tabular-nums whitespace-nowrap">
                  {fmtPln((op.cycleMin / 60) * op.ratePlnH)}
                </td>
                <td className="px-2 py-2.5 text-right">
                  {p.routing.length > 1 && (
                    <button
                      type="button"
                      onClick={() => p.setRouting(p.routing.filter((x) => x.id !== op.id))}
                      aria-label="Usuń"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-surface hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Cost Drivers */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-md border border-border bg-card p-4 space-y-3">
          <p className="text-sm font-semibold text-foreground">Programowanie</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">Czas [min]</span>
            <input
              type="number"
              value={p.programmingMin}
              onChange={(e) => p.setProgrammingMin(Math.max(0, Number(e.target.value) || 0))}
              className="ui-input w-24 text-right font-mono tabular-nums"
            />
          </div>
          <select
            value={p.convention.progAmortMode}
            onChange={(e) =>
              p.setConvention({ ...p.convention, progAmortMode: e.target.value as 'raz_na_rysunek' | 'na_partie' })
            }
            className="ui-select w-full"
          >
            <option value="raz_na_rysunek">Raz na rysunek</option>
            <option value="na_partie">Na każdą partię</option>
          </select>
          <label className="inline-flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={p.repeatOrder}
              onChange={(e) => p.setRepeatOrder(e.target.checked)}
              className="h-4 w-4 rounded accent-primary"
            />
            <span>Powtórzenie (0 zł)</span>
          </label>
        </div>

        <div className="rounded-md border border-border bg-card p-4 space-y-3">
          <p className="text-sm font-semibold text-foreground">Materiał</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">Stal [zł/kg]</span>
            <input
              type="number"
              step="0.5"
              disabled={p.freeIssue}
              value={p.matRatePlnKg}
              onChange={(e) => p.setMatRatePlnKg(Math.max(0, Number(e.target.value) || 0))}
              className="ui-input w-24 text-right font-mono tabular-nums"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">Przygotówka</span>
            <span className="font-mono text-sm font-semibold tabular-nums">
              {p.freeIssue ? '0,00 zł' : fmtPln(p.grossMassKg * p.matRatePlnKg)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">Cięcie [zł]</span>
            <input
              type="number"
              step="0.5"
              value={p.cuttingPerPcPln}
              onChange={(e) => p.setCuttingPerPcPln(Math.max(0, Number(e.target.value) || 0))}
              className="ui-input w-24 text-right font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="rounded-md border border-border bg-card p-4 space-y-3">
          <p className="text-sm font-semibold text-foreground">Kooperacja</p>
          <select
            value=""
            onChange={(e) => {
              const svc = p.coopServices.find((s) => s.id === e.target.value)
              if (svc) {
                p.setCoopLabel(svc.name)
                p.setCoopPerPcPln(svc.unit === 'kg' ? Number((svc.price_pln * Math.max(0.2, p.grossMassKg)).toFixed(2)) : svc.price_pln)
              }
            }}
            className="ui-select w-full"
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
            className="ui-input w-full"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">Koszt [zł/szt.]</span>
            <input
              type="number"
              step="1"
              value={p.coopPerPcPln}
              onChange={(e) => p.setCoopPerPcPln(Math.max(0, Number(e.target.value) || 0))}
              className="ui-input w-24 text-right font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="rounded-md border border-border bg-card p-4 space-y-3">
          <p className="text-sm font-semibold text-foreground">Pozostałe</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">Montaż [min]</span>
            <input
              type="number"
              value={p.assemblyMin}
              onChange={(e) => p.setAssemblyMin(Math.max(0, Number(e.target.value) || 0))}
              className="ui-input w-24 text-right font-mono tabular-nums"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">Narzędzia [zł]</span>
            <input
              type="number"
              step="0.5"
              value={p.toolsPerPcPln}
              onChange={(e) => p.setToolsPerPcPln(Math.max(0, Number(e.target.value) || 0))}
              className="ui-input w-24 text-right font-mono tabular-nums"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">Partia [zł]</span>
            <input
              type="number"
              step="5"
              value={p.otherPerBatchPln}
              onChange={(e) => p.setOtherPerBatchPln(Math.max(0, Number(e.target.value) || 0))}
              className="ui-input w-24 text-right font-mono tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Pricing Convention Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex rounded-md border border-border bg-card p-0.5">
            <button
              type="button"
              onClick={() => p.setConvention({ ...p.convention, pricingMode: 'narzut' })}
              className={
                p.convention.pricingMode === 'narzut'
                  ? 'rounded px-3 py-1.5 text-sm font-semibold bg-primary text-primary-foreground'
                  : 'rounded px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground'
              }
            >
              Narzut
            </button>
            <button
              type="button"
              onClick={() => p.setConvention({ ...p.convention, pricingMode: 'marza' })}
              className={
                p.convention.pricingMode === 'marza'
                  ? 'rounded px-3 py-1.5 text-sm font-semibold bg-primary text-primary-foreground'
                  : 'rounded px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground'
              }
            >
              Marża
            </button>
          </div>

          <div className="flex items-center gap-2 text-sm">
            <input
              type="number"
              aria-label="Stawka %"
              value={p.convention.ratePct}
              onChange={(e) =>
                p.setConvention({ ...p.convention, ratePct: Math.max(0, Math.min(85, Number(e.target.value) || 0)) })
              }
              className="ui-input w-20 text-right font-mono tabular-nums"
            />
            <span className="text-muted-foreground">%</span>
            <span className="font-mono text-xs text-muted-foreground">
              ({eq.altMode === 'narzut' ? 'narzut' : 'marża'} {fmtPl(eq.altPct, 1)}%)
            </span>
          </div>

          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Braki</span>
            <input
              type="number"
              step="0.5"
              value={p.convention.scrapPct}
              onChange={(e) =>
                p.setConvention({ ...p.convention, scrapPct: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })
              }
              className="ui-input w-18 text-right font-mono tabular-nums"
            />
            <span className="text-muted-foreground">%</span>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-sm font-medium text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={p.convention.includeDhl}
            onChange={(e) => p.setConvention({ ...p.convention, includeDhl: e.target.checked })}
            className="h-4 w-4 rounded accent-primary"
          />
          <span>Kurier DHL</span>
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
