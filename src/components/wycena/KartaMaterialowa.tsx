import { Plus, Trash2 } from 'lucide-react'
import { fmtPl, fmtPln } from '#/lib/format'
import { equivalentRatePct } from '#/lib/pricing'
import type { PricingConvention, RoutingOp, TierBreakdown, WorkCenter } from '#/lib/pricing'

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
  const activeTier = p.tierRows.find((r) => r.qty === p.selectedQty) || p.tierRows[0]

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
        name: 'Kolejna operacja obróbcza',
        workCenterId: wc?.id || 'wc-mill',
        workCenterName: wc?.name || 'Frezarki CNC',
        ratePlnH: wc?.ratePlnH || 240,
        setupMin: 20,
        cycleMin: 3,
      },
    ])
  }

  return (
    <section className="rounded-lg border border-border bg-card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">Karta materiałowa i marszruta</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Odzwierciedlenie arkusza kosztorysowego: operacje na dowolnych gniazdach, przygotówka brutto, kooperacja i zmienna konwencja cenowa.
          </p>
        </div>
        <button
          type="button"
          onClick={addOperation}
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Plus className="h-3.5 w-3.5 text-primary" />
          <span>Dodaj krok operacji</span>
        </button>
      </div>

      {/* Operation Routing Table */}
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-2.5 py-2 font-medium">Krok</th>
              <th className="px-2.5 py-2 font-medium">Operacja</th>
              <th className="px-2.5 py-2 font-medium">Gniazdo maszyn</th>
              <th className="px-2.5 py-2 font-medium text-right">Stawka zł/h</th>
              <th className="px-2.5 py-2 font-medium text-right">Uzbrojenie Tp-z min</th>
              <th className="px-2.5 py-2 font-medium text-right">Cykl Tj min/szt.</th>
              <th className="px-2.5 py-2 font-medium text-right">Koszt/szt.</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {p.routing.map((op) => {
              const machCost = (op.cycleMin / 60) * op.ratePlnH
              return (
                <tr key={op.id} className="bg-card">
                  <td className="px-2.5 py-2 font-mono text-muted-foreground">Op {op.stepNo}</td>
                  <td className="px-2.5 py-2">
                    <input
                      type="text"
                      value={op.name}
                      onChange={(e) => updateOp(op.id, { name: e.target.value })}
                      className="w-full min-w-[160px] rounded border border-input bg-background px-2 py-1 text-xs focus-visible:outline-2 focus-visible:outline-ring"
                    />
                  </td>
                  <td className="px-2.5 py-2">
                    <select
                      value={op.workCenterId}
                      onChange={(e) => {
                        const wc = p.workCenters.find((w) => w.id === e.target.value)
                        if (wc) updateOp(op.id, { workCenterId: wc.id, workCenterName: wc.name, ratePlnH: wc.ratePlnH })
                      }}
                      className="rounded border border-input bg-background px-2 py-1 text-xs focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {p.workCenters.map((wc) => (
                        <option key={wc.id} value={wc.id}>
                          {wc.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2.5 py-2 text-right">
                    <input
                      type="number"
                      value={op.ratePlnH}
                      onChange={(e) => updateOp(op.id, { ratePlnH: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-20 rounded border border-input bg-background px-2 py-1 text-right font-mono tabular-nums focus-visible:outline-2 focus-visible:outline-ring"
                    />
                  </td>
                  <td className="px-2.5 py-2 text-right">
                    <input
                      type="number"
                      value={op.setupMin}
                      onChange={(e) => updateOp(op.id, { setupMin: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-18 rounded border border-input bg-background px-2 py-1 text-right font-mono tabular-nums focus-visible:outline-2 focus-visible:outline-ring"
                    />
                  </td>
                  <td className="px-2.5 py-2 text-right">
                    <input
                      type="number"
                      step="0.1"
                      value={op.cycleMin}
                      onChange={(e) => updateOp(op.id, { cycleMin: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-18 rounded border border-input bg-background px-2 py-1 text-right font-mono tabular-nums focus-visible:outline-2 focus-visible:outline-ring"
                    />
                  </td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">{fmtPln(machCost)}</td>
                  <td className="px-2 py-2 text-right">
                    {p.routing.length > 1 && (
                      <button
                        type="button"
                        onClick={() => p.setRouting(p.routing.filter((x) => x.id !== op.id))}
                        aria-label="Usuń operację"
                        className="rounded p-1 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Remaining Karta Materiałowa Rows: Programming, Material, Cutting, Co-op, Assembly, Tools, Other */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md border border-border bg-background p-3 space-y-2">
          <p className="text-xs font-semibold text-foreground">Programowanie CNC</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Czas min</span>
            <input
              type="number"
              value={p.programmingMin}
              onChange={(e) => p.setProgrammingMin(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 rounded border border-input bg-card px-2 py-1 text-right font-mono text-xs tabular-nums"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Rozliczanie</span>
            <select
              value={p.convention.progAmortMode}
              onChange={(e) =>
                p.setConvention({ ...p.convention, progAmortMode: e.target.value as 'raz_na_rysunek' | 'na_partie' })
              }
              className="rounded border border-input bg-card px-2 py-1 text-xs"
            >
              <option value="raz_na_rysunek">Raz na rysunek</option>
              <option value="na_partie">Na każdą partię</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={p.repeatOrder}
              onChange={(e) => p.setRepeatOrder(e.target.checked)}
              className="rounded border-input accent-primary"
            />
            <span>Powtórzenie z bazy — program 0 zł</span>
          </label>
        </div>

        <div className="rounded-md border border-border bg-background p-3 space-y-2">
          <p className="text-xs font-semibold text-foreground">Materiał i cięcie</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Cena stali zł/kg</span>
            <input
              type="number"
              step="0.5"
              disabled={p.freeIssue}
              value={p.matRatePlnKg}
              onChange={(e) => p.setMatRatePlnKg(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 rounded border border-input bg-card px-2 py-1 text-right font-mono text-xs tabular-nums disabled:opacity-50"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Koszt z przygotówki</span>
            <span className="font-mono text-xs font-semibold tabular-nums">
              {p.freeIssue ? '0,00 zł (powierzony)' : fmtPln(p.grossMassKg * p.matRatePlnKg)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Cięcie zł/szt.</span>
            <input
              type="number"
              step="0.5"
              value={p.cuttingPerPcPln}
              onChange={(e) => p.setCuttingPerPcPln(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 rounded border border-input bg-card px-2 py-1 text-right font-mono text-xs tabular-nums"
            />
          </div>
        </div>

        <div className="rounded-md border border-border bg-background p-3 space-y-2">
          <p className="text-xs font-semibold text-foreground">Usługi zewnętrzne i kooperacja</p>
          <select
            value=""
            onChange={(e) => {
              const svc = p.coopServices.find((s) => s.id === e.target.value)
              if (svc) {
                p.setCoopLabel(svc.name)
                p.setCoopPerPcPln(svc.unit === 'kg' ? Number((svc.price_pln * Math.max(0.2, p.grossMassKg)).toFixed(2)) : svc.price_pln)
              }
            }}
            className="w-full rounded border border-input bg-card px-2 py-1 text-xs"
          >
            <option value="">Wstaw z cennika kooperacji...</option>
            {p.coopServices.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} — {fmtPl(s.price_pln, 2)} zł/{s.unit}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Opis: malowanie, cynk, hartowanie..."
            value={p.coopLabel}
            onChange={(e) => p.setCoopLabel(e.target.value)}
            className="w-full rounded border border-input bg-card px-2 py-1 text-xs"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Kooperacja zł/szt.</span>
            <input
              type="number"
              step="1"
              value={p.coopPerPcPln}
              onChange={(e) => p.setCoopPerPcPln(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 rounded border border-input bg-card px-2 py-1 text-right font-mono text-xs tabular-nums"
            />
          </div>
        </div>

        <div className="rounded-md border border-border bg-background p-3 space-y-2">
          <p className="text-xs font-semibold text-foreground">Montaż, narzędzia i inne</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Montaż min/szt.</span>
            <input
              type="number"
              value={p.assemblyMin}
              onChange={(e) => p.setAssemblyMin(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 rounded border border-input bg-card px-2 py-1 text-right font-mono text-xs tabular-nums"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Narzędzia zł/szt.</span>
            <input
              type="number"
              step="0.5"
              value={p.toolsPerPcPln}
              onChange={(e) => p.setToolsPerPcPln(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 rounded border border-input bg-card px-2 py-1 text-right font-mono text-xs tabular-nums"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Inne na partię zł</span>
            <input
              type="number"
              step="5"
              value={p.otherPerBatchPln}
              onChange={(e) => p.setOtherPerBatchPln(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 rounded border border-input bg-card px-2 py-1 text-right font-mono text-xs tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Variable Pricing Convention Strip (Narzut vs Marża + Scrap + DHL) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/40 p-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-md border border-border bg-card p-0.5 text-xs">
            <button
              type="button"
              onClick={() => p.setConvention({ ...p.convention, pricingMode: 'narzut' })}
              className={
                p.convention.pricingMode === 'narzut'
                  ? 'rounded px-2.5 py-1 font-semibold bg-primary text-primary-foreground'
                  : 'rounded px-2.5 py-1 text-muted-foreground hover:text-foreground'
              }
            >
              Narzut od kosztu
            </button>
            <button
              type="button"
              onClick={() => p.setConvention({ ...p.convention, pricingMode: 'marza' })}
              className={
                p.convention.pricingMode === 'marza'
                  ? 'rounded px-2.5 py-1 font-semibold bg-primary text-primary-foreground'
                  : 'rounded px-2.5 py-1 text-muted-foreground hover:text-foreground'
              }
            >
              Marża od ceny
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Stawka %</span>
            <input
              type="number"
              value={p.convention.ratePct}
              onChange={(e) =>
                p.setConvention({ ...p.convention, ratePct: Math.max(0, Math.min(85, Number(e.target.value) || 0)) })
              }
              className="w-16 rounded border border-input bg-card px-2 py-1 text-right font-mono tabular-nums"
            />
            <span className="text-[11px] text-muted-foreground">
              odpowiednik: {eq.altMode === 'narzut' ? 'narzut' : 'marża'} {fmtPl(eq.altPct, 1)}%
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Braki %</span>
            <input
              type="number"
              step="0.5"
              value={p.convention.scrapPct}
              onChange={(e) =>
                p.setConvention({ ...p.convention, scrapPct: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })
              }
              className="w-14 rounded border border-input bg-card px-2 py-1 text-right font-mono tabular-nums"
            />
            <span className="text-[11px] text-muted-foreground">tylko na obróbkę i materiał</span>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-foreground">
          <input
            type="checkbox"
            checked={p.convention.includeDhl}
            onChange={(e) => p.setConvention({ ...p.convention, includeDhl: e.target.checked })}
            className="rounded border-input accent-primary"
          />
          <span>Dolicz kuriera DHL wg wagi partii</span>
        </label>
      </div>

      {/* Quantity Tiers Pricing Table with Side-by-Side Comparison */}
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Ilość szt.</th>
              <th className="px-3 py-2 font-medium text-right">Tp-z + PROG / szt.</th>
              <th className="px-3 py-2 font-medium text-right">Obróbka + materiał</th>
              <th className="px-3 py-2 font-medium text-right">Koszt całk. / szt.</th>
              <th className="px-3 py-2 font-medium text-right">DHL partia</th>
              <th className="px-3 py-2 font-semibold text-right text-foreground">
                Cena netto ({p.convention.pricingMode === 'narzut' ? 'narzut' : 'marża'})
              </th>
              <th className="px-3 py-2 font-medium text-right">
                Porównanie ({p.convention.pricingMode === 'narzut' ? 'marża' : 'narzut'})
              </th>
              <th className="px-3 py-2 font-semibold text-right text-foreground">Wartość partii netto</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border font-mono tabular-nums">
            {p.tierRows.map((row) => {
              const isSelected = row.qty === p.selectedQty
              return (
                <tr
                  key={row.qty}
                  onClick={() => p.setSelectedQty(row.qty)}
                  className={
                    isSelected
                      ? 'cursor-pointer bg-primary/10 font-semibold text-foreground'
                      : 'cursor-pointer bg-card transition-colors hover:bg-muted/40'
                  }
                >
                  <td className="px-3 py-2">{row.qty} szt.</td>
                  <td className="px-3 py-2 text-right">{fmtPln(row.setupPerPcPln + row.progPerPcPln)}</td>
                  <td className="px-3 py-2 text-right">
                    {fmtPln(row.machPerPcPln + row.matPerPcPln + row.cuttingPerPcPln + row.coopPerPcPln + row.assemblyPerPcPln + row.scrapAdderPerPcPln)}
                  </td>
                  <td className="px-3 py-2 text-right">{fmtPln(row.costPerPcPln)}</td>
                  <td className="px-3 py-2 text-right">{row.dhlBatchPln > 0 ? fmtPln(row.dhlBatchPln) : '—'}</td>
                  <td className="px-3 py-2 text-right text-primary">{fmtPln(row.unitNetPln)}</td>
                  <td className="px-3 py-2 text-right text-muted-foreground">{fmtPln(row.unitNetAltModePln)}</td>
                  <td className="px-3 py-2 text-right">{fmtPln(row.totalNetPln)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {activeTier && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Wybrany próg <strong className="text-foreground">{activeTier.qty} szt.</strong> · czas obróbki partii{' '}
            <strong className="font-mono text-foreground">{fmtPl(activeTier.totalMachMin)} min</strong> + przezbrojenie{' '}
            <strong className="font-mono text-foreground">{fmtPl(activeTier.totalSetupMin)} min</strong>
          </span>
          <span className="font-mono text-foreground">
            Brutto z VAT {p.convention.vatPct}%: <strong>{fmtPln(activeTier.totalGrossPln)}</strong> (≈{' '}
            {fmtPl(activeTier.totalNetPln / Math.max(0.1, p.convention.eurRate), 2)} EUR netto)
          </span>
        </div>
      )}
    </section>
  )
}
