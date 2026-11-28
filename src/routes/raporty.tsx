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
        <h1 className="text-[22px] font-medium tracking-[-0.02em] text-foreground">Raporty</h1>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/comarch/export.xml"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground transition-colors hover:opacity-90"
          >
            <Download className="h-3.5 w-3.5" />
            <span>WZ (XML)</span>
          </a>
          <a
            href="/api/comarch/export.csv"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-4 text-xs font-medium text-foreground ring-1 ring-border/70 transition-colors hover:bg-surface-high"
          >
            <Download className="h-3.5 w-3.5" />
            <span>WZ (CSV)</span>
          </a>
        </div>
      </div>

      {/* 1. Quoted vs Actual Profitability */}
      <section className="rounded-2xl bg-surface p-5 space-y-3">
        <h2 className="text-sm font-medium text-foreground">Oferta vs hala</h2>
        <div className="overflow-x-auto rounded-xl bg-background ring-1 ring-border/70">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border/70 text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5 font-medium">Detal</th>
                <th className="px-3 py-2.5 font-medium text-right">Ilość</th>
                <th className="px-3 py-2.5 font-medium text-right">Cena</th>
                <th className="px-3 py-2.5 font-medium text-right">CNC</th>
                <th className="px-3 py-2.5 font-medium text-right">PROG</th>
                <th className="px-3.5 py-2.5 font-medium text-right">Wynik</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 font-mono tabular-nums">
              {data.comparisonJobs.map((j) => {
                const delta =
                  j.quotedCncMin && j.realCncMin
                    ? Math.round(((j.realCncMin - j.quotedCncMin) / j.quotedCncMin) * 100)
                    : null
                const isBad = delta !== null && delta > 10
                return (
                  <tr key={j.id}>
                    <td className="px-3.5 py-3 font-sans">
                      <span className="font-mono font-medium text-primary">{j.article}</span>{' '}
                      <span className="text-foreground">{j.title}</span>
                    </td>
                    <td className="px-3 py-3 text-right">{j.qty} szt.</td>
                    <td className="px-3 py-3 text-right">{fmtPln(j.quotedPricePln)}</td>
                    <td className="px-3 py-3 text-right">
                      {fmtMin(j.quotedCncMin)} → <strong className="font-medium text-foreground">{fmtMin(j.realCncMin)}</strong>
                    </td>
                    <td className="px-3 py-3 text-right">
                      {fmtMin(j.quotedProgMin)} → <strong className="font-medium text-foreground">{fmtMin(j.realProgMin)}</strong>
                    </td>
                    <td className="px-3.5 py-3 text-right">
                      {delta === null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <span
                          className={
                            isBad
                              ? 'inline-flex items-center gap-1 rounded-full bg-[#FCE8E6] dark:bg-rose-950/50 px-2.5 py-0.5 text-[#B3261E] dark:text-rose-300'
                              : 'inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/50 px-2.5 py-0.5 text-[#146C2E] dark:text-emerald-300'
                          }
                        >
                          {isBad ? <TrendingDown className="h-3 w-3" /> : <TrendingUp className="h-3 w-3" />}
                          {isBad ? `NIE OK (+${delta}%)` : `OK (${delta > 0 ? `+${delta}` : delta}%)`}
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
      <section className="rounded-2xl bg-surface p-5 space-y-3">
        <h2 className="text-sm font-medium text-foreground">Operatorzy</h2>
        <div className="overflow-x-auto rounded-xl bg-background ring-1 ring-border/70">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border/70 text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5 font-medium">Operator</th>
                <th className="px-3 py-2.5 font-medium text-right">Produkcja</th>
                <th className="px-3 py-2.5 font-medium text-right">Uzbrojenie</th>
                <th className="px-3 py-2.5 font-medium text-right">Programowanie</th>
                <th className="px-3 py-2.5 font-medium text-right">Cięcie</th>
                <th className="px-3 py-2.5 font-medium text-right">Sprzątanie</th>
                <th className="px-3 py-2.5 font-medium text-right">Awaria</th>
                <th className="px-3.5 py-2.5 font-medium text-right">Udział</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 font-mono tabular-nums">
              {data.operators.map((op) => (
                <tr key={op.operatorCode}>
                  <td className="px-3.5 py-3 font-medium text-foreground">{op.operatorCode}</td>
                  <td className="px-3 py-3 text-right">{op.productionMin} min</td>
                  <td className="px-3 py-3 text-right">{op.setupMin} min</td>
                  <td className="px-3 py-3 text-right">{op.programmingMin} min</td>
                  <td className="px-3 py-3 text-right">{op.cuttingMin} min</td>
                  <td className="px-3 py-3 text-right">{op.cleaningMin} min</td>
                  <td className={`px-3 py-3 text-right ${op.breakdownMin > 0 ? 'text-[#B3261E] dark:text-rose-300' : 'text-muted-foreground'}`}>
                    {op.breakdownMin} min
                  </td>
                  <td className="px-3.5 py-3 text-right font-medium text-primary">{fmtPct(op.valueAddPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. OEE + Pareto + WZ */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-2xl bg-surface p-5 space-y-3">
          <h2 className="text-sm font-medium text-foreground">OEE maszyn</h2>
          <div className="overflow-x-auto rounded-xl bg-background ring-1 ring-border/70">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border/70 text-muted-foreground">
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">Maszyna</th>
                  <th className="px-3 py-2.5 font-medium text-right" title="Dostępność (A)">A</th>
                  <th className="px-3 py-2.5 font-medium text-right" title="Wydajność (P)">P</th>
                  <th className="px-3 py-2.5 font-medium text-right" title="Jakość (Q)">Q</th>
                  <th className="px-3 py-2.5 font-medium text-right text-foreground">OEE</th>
                  <th className="px-3.5 py-2.5 font-medium text-right">TEEP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 font-mono tabular-nums">
                {data.machines.map((m) => {
                  const idle = m.oeePct === 0
                  return (
                    <tr key={m.machineCode} className={idle ? 'text-muted-foreground/70' : ''}>
                      <td className="px-3.5 py-2.5 font-medium text-foreground">
                        {m.machineCode}{' '}
                        <span className="font-sans font-normal text-muted-foreground">{m.workCenterType}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right">{idle ? '—' : fmtPct(m.availabilityPct)}</td>
                      <td className="px-3 py-2.5 text-right">{idle ? '—' : fmtPct(m.performancePct)}</td>
                      <td className="px-3 py-2.5 text-right">{idle ? '—' : fmtPct(m.qualityPct)}</td>
                      <td className={`px-3 py-2.5 text-right font-medium ${idle ? 'text-muted-foreground' : 'text-primary'}`}>
                        {idle ? '—' : fmtPct(m.oeePct)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right text-muted-foreground">{idle ? '—' : fmtPct(m.teepPct)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl bg-surface p-5 space-y-5">
          <div className="space-y-3">
            <h2 className="text-sm font-medium text-foreground">Straty czasu</h2>
            <div className="space-y-3">
              {data.lossesPareto.map((l) => (
                <div key={l.category} className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-foreground">{l.category}</span>
                    <span className="font-mono text-muted-foreground tabular-nums">
                      {l.minutes} min · {fmtPct(l.pct)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-high">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, l.pct)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-border/60 pt-4 space-y-2">
            <h2 className="text-sm font-medium text-foreground">Dokumenty WZ ({wzOrders.length})</h2>
            <div className="space-y-1.5 text-xs">
              {wzOrders.map((o) => (
                <div key={o.id} className="flex justify-between rounded-xl bg-background px-3 py-2 font-mono ring-1 ring-border/70">
                  <span>{o.wzNumber || o.id} · {o.article}</span>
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
