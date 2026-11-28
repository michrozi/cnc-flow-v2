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
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-surface text-xs text-muted-foreground">
            <tr>
              <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Ilość</th>
              <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">Tp-z + PROG</th>
              <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">Zmienne</th>
              <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">Koszt/szt.</th>
              <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">DHL</th>
              <th className="px-3.5 py-2.5 font-semibold text-right text-foreground whitespace-nowrap">
                Netto ({convention.pricingMode === 'narzut' ? 'narzut' : 'marża'})
              </th>
              <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">
                {convention.pricingMode === 'narzut' ? 'Marża' : 'Narzut'}
              </th>
              <th className="px-3.5 py-2.5 font-semibold text-right text-foreground whitespace-nowrap">Suma netto</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border font-mono text-sm tabular-nums">
            {tierRows.map((row) => {
              const isSelected = row.qty === selectedQty
              return (
                <tr
                  key={row.qty}
                  onClick={() => setSelectedQty(row.qty)}
                  className={
                    isSelected
                      ? 'cursor-pointer bg-primary-soft/55 font-semibold text-foreground'
                      : 'cursor-pointer transition-colors hover:bg-surface'
                  }
                >
                  <td className="px-3.5 py-2.5 whitespace-nowrap">{row.qty} szt.</td>
                  <td className="px-3.5 py-2.5 text-right whitespace-nowrap">{fmtPln(row.setupPerPcPln + row.progPerPcPln)}</td>
                  <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    {fmtPln(
                      row.machPerPcPln +
                        row.matPerPcPln +
                        row.cuttingPerPcPln +
                        row.coopPerPcPln +
                        row.assemblyPerPcPln +
                        row.scrapAdderPerPcPln,
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-right whitespace-nowrap">{fmtPln(row.costPerPcPln)}</td>
                  <td className="px-3.5 py-2.5 text-right whitespace-nowrap">{row.dhlBatchPln > 0 ? fmtPln(row.dhlBatchPln) : '—'}</td>
                  <td className="px-3.5 py-2.5 text-right font-semibold text-primary whitespace-nowrap">{fmtPln(row.unitNetPln)}</td>
                  <td className="px-3.5 py-2.5 text-right text-muted-foreground whitespace-nowrap">{fmtPln(row.unitNetAltModePln)}</td>
                  <td className="px-3.5 py-2.5 text-right font-semibold whitespace-nowrap">{fmtPln(row.totalNetPln)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {activeTier && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 font-mono text-xs tabular-nums text-muted-foreground">
          <span>
            {activeTier.qty} szt. · obróbka {fmtPl(activeTier.totalMachMin)} min · Tp-z {fmtPl(activeTier.totalSetupMin)} min
          </span>
          <span className="font-semibold text-foreground">
            Brutto {fmtPln(activeTier.totalGrossPln)} · {fmtPl(activeTier.totalNetPln / Math.max(0.1, convention.eurRate), 2)} EUR
          </span>
        </div>
      )}
    </div>
  )
}
