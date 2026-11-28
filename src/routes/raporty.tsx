import { createFileRoute } from '@tanstack/react-router'
import { Download, TrendingDown, TrendingUp } from 'lucide-react'
import { fmtMin, fmtPct, fmtPln } from '#/lib/format'
import { fetchReports } from '#/server/arsFunctions'

export const Route = createFileRoute('/raporty')({
  loader: () => fetchReports(),
  component: RaportyPage,
})

function RaportyPage() {
  const data = Route.useLoaderData()
  const wzOrders = data.orders.filter((o) => o.qcVerified || o.wzNumber)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Raporty</h1>
        <div className="flex flex-wrap gap-2">
          <a href="/api/comarch/export.xml" className="ui-btn ui-btn-primary">
            <Download className="h-4 w-4 shrink-0" />
            <span>WZ (XML)</span>
          </a>
          <a href="/api/comarch/export.csv" className="ui-btn ui-btn-secondary">
            <Download className="h-4 w-4 shrink-0" />
            <span>WZ (CSV)</span>
          </a>
        </div>
      </div>

      {/* 1. Quoted vs Actual Profitability */}
      <section className="ui-panel overflow-hidden">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="text-[15px] font-semibold text-foreground">Oferta vs hala</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium min-w-[260px]">Detal</th>
                <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Ilość</th>
                <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Cena</th>
                <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">CNC</th>
                <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">PROG</th>
                <th className="px-4 py-2.5 font-medium text-right whitespace-nowrap">Wynik</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono text-sm tabular-nums">
              {data.comparisonJobs.map((j) => {
                const delta =
                  j.quotedCncMin && j.realCncMin
                    ? Math.round(((j.realCncMin - j.quotedCncMin) / j.quotedCncMin) * 100)
                    : null
                const isBad = delta !== null && delta > 10
                return (
                  <tr key={j.id}>
                    <td className="px-4 py-3 font-sans">
                      <span className="font-mono font-semibold text-primary">{j.article}</span>{' '}
                      <span className="text-foreground">{j.title}</span>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">{j.qty} szt.</td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">{fmtPln(j.quotedPricePln)}</td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      {fmtMin(j.quotedCncMin)} → <strong className="font-semibold text-foreground">{fmtMin(j.realCncMin)}</strong>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      {fmtMin(j.quotedProgMin)} → <strong className="font-semibold text-foreground">{fmtMin(j.realProgMin)}</strong>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {delta === null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <span
                          className={
                            isBad
                              ? 'ui-badge bg-rose-500/12 text-rose-700 dark:text-rose-300'
                              : 'ui-badge bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          }
                        >
                          {isBad ? <TrendingDown className="h-3.5 w-3.5 shrink-0" /> : <TrendingUp className="h-3.5 w-3.5 shrink-0" />}
                          <span>{isBad ? `NIE OK (+${delta}%)` : `OK (${delta > 0 ? `+${delta}` : delta}%)`}</span>
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Operator Productivity */}
      <section className="ui-panel overflow-hidden">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="text-[15px] font-semibold text-foreground">Operatorzy</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Operator</th>
                <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Produkcja</th>
                <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Uzbrojenie</th>
                <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Programowanie</th>
                <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Cięcie</th>
                <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Sprzątanie</th>
                <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Awaria</th>
                <th className="px-4 py-2.5 font-medium text-right whitespace-nowrap">Udział</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono text-sm tabular-nums">
              {data.operators.map((op) => (
                <tr key={op.operatorCode}>
                  <td className="px-4 py-3 font-semibold text-foreground">{op.operatorCode}</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">{op.productionMin} min</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">{op.setupMin} min</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">{op.programmingMin} min</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">{op.cuttingMin} min</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">{op.cleaningMin} min</td>
                  <td className={`px-3 py-3 text-right whitespace-nowrap ${op.breakdownMin > 0 ? 'font-medium text-rose-700 dark:text-rose-300' : 'text-muted-foreground'}`}>
                    {op.breakdownMin} min
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-primary whitespace-nowrap">{fmtPct(op.valueAddPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. OEE + Pareto + WZ */}
      <div className="grid gap-6 xl:grid-cols-12">
        <section className="xl:col-span-7 ui-panel overflow-hidden">
          <div className="border-b border-border px-5 py-3.5">
            <h2 className="text-[15px] font-semibold text-foreground">OEE maszyn</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Maszyna</th>
                  <th className="px-3 py-2.5 font-medium text-right" title="Dostępność">Dostępność</th>
                  <th className="px-3 py-2.5 font-medium text-right" title="Wydajność">Wydajność</th>
                  <th className="px-3 py-2.5 font-medium text-right" title="Jakość">Jakość</th>
                  <th className="px-3 py-2.5 font-semibold text-right text-foreground">OEE</th>
                  <th className="px-4 py-2.5 font-medium text-right">TEEP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono text-sm tabular-nums">
                {data.machines.map((m) => {
                  const idle = m.oeePct === 0
                  return (
                    <tr key={m.machineCode} className={idle ? 'text-muted-foreground/75' : ''}>
                      <td className="px-4 py-2.5 font-semibold text-foreground whitespace-nowrap">
                        {m.machineCode}{' '}
                        <span className="font-sans text-xs font-normal text-muted-foreground">{m.workCenterType}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right">{idle ? '—' : fmtPct(m.availabilityPct)}</td>
                      <td className="px-3 py-2.5 text-right">{idle ? '—' : fmtPct(m.performancePct)}</td>
                      <td className="px-3 py-2.5 text-right">{idle ? '—' : fmtPct(m.qualityPct)}</td>
                      <td className={`px-3 py-2.5 text-right font-semibold ${idle ? 'text-muted-foreground' : 'text-primary'}`}>
                        {idle ? '—' : fmtPct(m.oeePct)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-muted-foreground">{idle ? '—' : fmtPct(m.teepPct)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-5 ui-panel p-5 space-y-5">
          <div className="space-y-3.5">
            <h2 className="text-[15px] font-semibold text-foreground">Straty czasu</h2>
            <div className="space-y-3">
              {data.lossesPareto.map((l) => (
                <div key={l.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-foreground">{l.category}</span>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {l.minutes} min · {fmtPct(l.pct)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded bg-surface">
                    <div className="h-full rounded bg-primary" style={{ width: `${Math.min(100, l.pct)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-border pt-4 space-y-2.5">
            <h2 className="text-[15px] font-semibold text-foreground">Dokumenty WZ ({wzOrders.length})</h2>
            <div className="space-y-2">
              {wzOrders.map((o) => (
                <div key={o.id} className="flex items-center justify-between rounded-md border border-border bg-surface px-3.5 py-2.5 font-mono text-xs">
                  <span className="font-semibold text-foreground">{o.wzNumber || o.id} · {o.article}</span>
                  <span>OK {o.qtyOk} / NOK {o.qtyNok}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
