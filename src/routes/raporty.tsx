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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Raporty: rentowność, produktywność, OEE i Comarch WZ</h1>
          <p className="text-xs text-muted-foreground">
            Porównanie oferty z kartą pracownika, raport miesięczny operatorów, wskaźnik OEE maszyn i eksport WZ do Comarch ERP (przed KSeF).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/comarch/export.xml"
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Eksport Comarch WZ · XML</span>
          </a>
          <a
            href="/api/comarch/export.csv"
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Eksport Comarch WZ · CSV</span>
          </a>
        </div>
      </div>

      {/* 1. Quoted vs Actual Profitability Comparison (from real Porównanie czasów + closed APK orders) */}
      <section className="rounded-lg border border-border bg-card overflow-hidden">
        <div className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">Analiza powykonawcza: Oferta vs Hala</h2>
          <p className="text-xs text-muted-foreground">
            Weryfikacja czy sprzedany detal był opłacalny. Wyniki automatycznie zasilają bazę wiedzy przy kolejnych wycenach.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Indeks i nazwa</th>
                <th className="px-3 py-2 font-medium text-right">Ilość</th>
                <th className="px-3 py-2 font-medium text-right">Cena z oferty</th>
                <th className="px-3 py-2 font-medium text-right">CNC oferta → hala</th>
                <th className="px-3 py-2 font-medium text-right">PROG oferta → hala</th>
                <th className="px-3 py-2 font-medium text-right">Ocena rentowności</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono tabular-nums">
              {data.comparisonJobs.map((j) => {
                const delta =
                  j.quotedCncMin && j.realCncMin
                    ? Math.round(((j.realCncMin - j.quotedCncMin) / j.quotedCncMin) * 100)
                    : null
                const isBad = delta !== null && delta > 10
                return (
                  <tr key={j.id} className="bg-card">
                    <td className="px-3 py-2.5 font-sans">
                      <span className="font-mono font-semibold text-primary">{j.article}</span> · {j.title}
                      <p className="text-[11px] text-muted-foreground">{j.notes}</p>
                    </td>
                    <td className="px-3 py-2.5 text-right">{j.qty} szt.</td>
                    <td className="px-3 py-2.5 text-right">{fmtPln(j.quotedPricePln)}</td>
                    <td className="px-3 py-2.5 text-right">
                      {fmtMin(j.quotedCncMin)} → <strong>{fmtMin(j.realCncMin)}</strong>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {fmtMin(j.quotedProgMin)} → <strong>{fmtMin(j.realProgMin)}</strong>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {delta === null ? (
                        <span className="text-muted-foreground">Brak normy ofertowej</span>
                      ) : (
                        <span
                          className={
                            isBad
                              ? 'inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-rose-700 dark:text-rose-300'
                              : 'inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-300'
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

      {/* 2. Monthly Operator Productivity Report */}
      <section className="rounded-lg border border-border bg-card overflow-hidden">
        <div className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">Raport produktywności operatorów</h2>
          <p className="text-xs text-muted-foreground">
            Podział zarejestrowanego czasu z kart pracy APK na produkcję, programowanie, uzbrojenie, cięcie, sprzątanie i przestoje.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Operator</th>
                <th className="px-3 py-2 font-medium text-right">Produkcja</th>
                <th className="px-3 py-2 font-medium text-right">Uzbrojenie</th>
                <th className="px-3 py-2 font-medium text-right">Programowanie</th>
                <th className="px-3 py-2 font-medium text-right">Cięcie</th>
                <th className="px-3 py-2 font-medium text-right">Sprzątanie</th>
                <th className="px-3 py-2 font-medium text-right">Awaria / przestój</th>
                <th className="px-3 py-2 font-medium text-right">Udział produkcji</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono tabular-nums">
              {data.operators.map((op) => (
                <tr key={op.operatorCode} className="bg-card">
                  <td className="px-3 py-2.5 font-semibold text-foreground">{op.operatorCode}</td>
                  <td className="px-3 py-2.5 text-right">{op.productionMin} min</td>
                  <td className="px-3 py-2.5 text-right">{op.setupMin} min</td>
                  <td className="px-3 py-2.5 text-right">{op.programmingMin} min</td>
                  <td className="px-3 py-2.5 text-right">{op.cuttingMin} min</td>
                  <td className="px-3 py-2.5 text-right">{op.cleaningMin} min</td>
                  <td className="px-3 py-2.5 text-right text-rose-700 dark:text-rose-300">{op.breakdownMin} min</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-primary">{fmtPct(op.valueAddPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Per-Machine OEE (A x P x Q separated from TEEP) + Losses Pareto */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-lg border border-border bg-card overflow-hidden">
          <div className="border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">OEE maszyn</h2>
            <p className="text-xs text-muted-foreground">
              Dostępność × Wydajność × Jakość osobno dla każdej maszyny. TEEP pokazuje wykorzystanie pełnego czasu 2 zmian.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Maszyna</th>
                  <th className="px-3 py-2 font-medium text-right" title="Dostępność (A) = czas pracy / zaplanowany czas produkcji">Dostępność</th>
                  <th className="px-3 py-2 font-medium text-right" title="Wydajność (P) = idealny czas cyklu × ilość / czas pracy">Wydajność</th>
                  <th className="px-3 py-2 font-medium text-right" title="Jakość (Q) = sztuki zgodne OK / wszystkie sztuki">Jakość</th>
                  <th className="px-3 py-2 font-semibold text-right text-foreground" title="OEE = Dostępność × Wydajność × Jakość">OEE</th>
                  <th className="px-3 py-2 font-medium text-right" title="TEEP = wykorzystanie pełnych 2 zmian (900 min/dzień)">TEEP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono tabular-nums">
                {data.machines.map((m) => (
                  <tr key={m.machineCode} className="bg-card">
                    <td className="px-3 py-2 font-semibold text-foreground">
                      {m.machineCode} <span className="font-sans font-normal text-muted-foreground">· {m.workCenterType}</span>
                    </td>
                    <td className="px-3 py-2 text-right">{fmtPct(m.availabilityPct)}</td>
                    <td className="px-3 py-2 text-right">{fmtPct(m.performancePct)}</td>
                    <td className="px-3 py-2 text-right">{fmtPct(m.qualityPct)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-primary">{fmtPct(m.oeePct)}</td>
                    <td className="px-3 py-2 text-right text-muted-foreground">{fmtPct(m.teepPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-lg border border-border bg-card p-4 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Straty czasu na hali (Pareto)</h2>
          <div className="space-y-2.5">
            {data.lossesPareto.map((l) => (
              <div key={l.category} className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-foreground">{l.category}</span>
                  <span className="font-mono text-muted-foreground tabular-nums">
                    {l.minutes} min ({fmtPct(l.pct)})
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded bg-muted">
                  <div className="h-full bg-primary" style={{ width: `${Math.min(100, l.pct)}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-border pt-3">
            <p className="text-xs font-semibold text-foreground">Dokumenty WZ gotowe do Comarch ERP ({wzOrders.length})</p>
            <div className="mt-2 space-y-1.5 text-xs">
              {wzOrders.map((o) => (
                <div key={o.id} className="flex justify-between rounded border border-border bg-background px-2.5 py-1.5 font-mono">
                  <span>{o.wzNumber || o.id} · {o.article}</span>
                  <span>OK: {o.qtyOk} / NOK: {o.qtyNok}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
