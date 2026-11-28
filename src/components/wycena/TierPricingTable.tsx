import { fmtPl, fmtPln } from '#/lib/format'
import type { PricingConvention, TierBreakdown } from '#/lib/pricing'

interface TierPricingTableProps {
  convention: PricingConvention
  tierRows: TierBreakdown[]
  selectedQty: number
  setSelectedQty: (q: number) => void
}

export function TierPricingTable({
  convention,
  tierRows,
  selectedQty,
  setSelectedQty,
}: TierPricingTableProps) {
  const activeTier = tierRows.find((r) => r.qty === selectedQty) || tierRows[0]

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl bg-background ring-1 ring-border/70">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border/70 text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5 font-medium">Ilość</th>
              <th className="px-3 py-2.5 font-medium text-right">Tp-z + PROG</th>
              <th className="px-3 py-2.5 font-medium text-right">Zmienne</th>
              <th className="px-3 py-2.5 font-medium text-right">Koszt/szt.</th>
              <th className="px-3 py-2.5 font-medium text-right">DHL</th>
              <th className="px-3 py-2.5 font-medium text-right text-foreground">
                Netto ({convention.pricingMode === 'narzut' ? 'narzut' : 'marża'})
              </th>
              <th className="px-3 py-2.5 font-medium text-right">
                {convention.pricingMode === 'narzut' ? 'Marża' : 'Narzut'}
              </th>
              <th className="px-3 py-2.5 font-medium text-right text-foreground">Suma netto</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60 font-mono tabular-nums">
            {tierRows.map((row) => {
              const isSelected = row.qty === selectedQty
              return (
                <tr
                  key={row.qty}
                  onClick={() => setSelectedQty(row.qty)}
                  className={
                    isSelected
                      ? 'cursor-pointer bg-primary-soft/55 font-medium text-foreground'
                      : 'cursor-pointer transition-colors hover:bg-surface'
                  }
                >
                  <td className="px-3 py-2.5">{row.qty} szt.</td>
                  <td className="px-3 py-2.5 text-right">{fmtPln(row.setupPerPcPln + row.progPerPcPln)}</td>
                  <td className="px-3 py-2.5 text-right">
                    {fmtPln(
                      row.machPerPcPln +
                        row.matPerPcPln +
                        row.cuttingPerPcPln +
                        row.coopPerPcPln +
                        row.assemblyPerPcPln +
                        row.scrapAdderPerPcPln,
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">{fmtPln(row.costPerPcPln)}</td>
                  <td className="px-3 py-2.5 text-right">{row.dhlBatchPln > 0 ? fmtPln(row.dhlBatchPln) : '—'}</td>
                  <td className="px-3 py-2.5 text-right text-primary">{fmtPln(row.unitNetPln)}</td>
                  <td className="px-3 py-2.5 text-right text-muted-foreground">{fmtPln(row.unitNetAltModePln)}</td>
                  <td className="px-3 py-2.5 text-right">{fmtPln(row.totalNetPln)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {activeTier && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground font-mono tabular-nums">
          <span>
            {activeTier.qty} szt. · obróbka {fmtPl(activeTier.totalMachMin)} min · Tp-z {fmtPl(activeTier.totalSetupMin)} min
          </span>
          <span className="text-foreground">
            Brutto {fmtPln(activeTier.totalGrossPln)} · {fmtPl(activeTier.totalNetPln / Math.max(0.1, convention.eurRate), 2)} EUR
          </span>
        </div>
      )}
    </div>
  )
}
