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
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Ilość szt.</th>
              <th className="px-3 py-2 font-medium text-right">Tp-z + PROG / szt.</th>
              <th className="px-3 py-2 font-medium text-right">Obróbka + materiał</th>
              <th className="px-3 py-2 font-medium text-right">Koszt całk. / szt.</th>
              <th className="px-3 py-2 font-medium text-right">DHL partia</th>
              <th className="px-3 py-2 font-semibold text-right text-foreground">
                Cena netto · {convention.pricingMode === 'narzut' ? 'narzut' : 'marża'}
              </th>
              <th className="px-3 py-2 font-medium text-right">
                Porównanie · {convention.pricingMode === 'narzut' ? 'marża' : 'narzut'}
              </th>
              <th className="px-3 py-2 font-semibold text-right text-foreground">Wartość partii netto</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border font-mono tabular-nums">
            {tierRows.map((row) => {
              const isSelected = row.qty === selectedQty
              return (
                <tr
                  key={row.qty}
                  onClick={() => setSelectedQty(row.qty)}
                  className={
                    isSelected
                      ? 'cursor-pointer bg-primary/10 font-semibold text-foreground'
                      : 'cursor-pointer bg-card transition-colors hover:bg-muted/40'
                  }
                >
                  <td className="px-3 py-2">{row.qty} szt.</td>
                  <td className="px-3 py-2 text-right">{fmtPln(row.setupPerPcPln + row.progPerPcPln)}</td>
                  <td className="px-3 py-2 text-right">
                    {fmtPln(
                      row.machPerPcPln +
                        row.matPerPcPln +
                        row.cuttingPerPcPln +
                        row.coopPerPcPln +
                        row.assemblyPerPcPln +
                        row.scrapAdderPerPcPln,
                    )}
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
            Brutto z VAT {convention.vatPct}%: <strong>{fmtPln(activeTier.totalGrossPln)}</strong> · ≈{' '}
            {fmtPl(activeTier.totalNetPln / Math.max(0.1, convention.eurRate), 2)} EUR netto
          </span>
        </div>
      )}
    </div>
  )
}
