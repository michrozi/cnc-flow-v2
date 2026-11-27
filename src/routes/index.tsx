import { createFileRoute, Link } from '@tanstack/react-router'
import {
  AlertTriangle,
  ArrowRight,
  CheckSquare,
  Clock,
  Factory,
  Mail,
  Package,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { fmtMin, fmtPl } from '#/lib/format'
import { fetchDashboard } from '#/server/arsFunctions'

export const Route = createFileRoute('/')({
  loader: () => fetchDashboard(),
  component: PulpitPage,
})

function PulpitPage() {
  const d = Route.useLoaderData()

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Pulpit sterowania ARS Polska</h1>
          <p className="text-xs text-muted-foreground">
            Decyzje na dziś: akceptacje ofert, follow-upy w CRM, moce hali, zakupy stali i rentowność po produkcji.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/wycena"
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <span>Nowa wycena z rysunku</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/zapytania"
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <span>Otwórz CRM i reaktywację</span>
          </Link>
        </div>
      </div>

      {/* Top Executive KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Oferty do akceptacji</span>
            <CheckSquare className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {d.counts.quotesPending}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Otwarte zapytania w lejku: <span className="font-mono text-foreground">{d.counts.inquiriesOpen}</span>
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Dostępność tokarek (2×2 zm.)</span>
            <Factory className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {fmtPl(d.capacity.latheAvailMinDay, 0)} <span className="text-sm font-normal text-muted-foreground">/ {d.capacity.latheBaseMinDay} min/d</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Obecni operatorzy: <span className="font-mono text-foreground">{d.capacity.activeOperators}</span> · absencje: {d.capacity.absentOperators}
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Dostępność frezarek (7×2 zm.)</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {fmtPl(d.capacity.millAvailMinDay, 0)} <span className="text-sm font-normal text-muted-foreground">/ {d.capacity.millBaseMinDay} min/d</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Realny termin dla nowej oferty: <strong className="font-mono text-foreground">{d.rccpLeadDays} dni</strong>
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Alerty stali (−7 dni) i usterki</span>
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {d.steelAlerts.length + d.openBreakdowns.length}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Stal do zamówienia: {d.steelAlerts.length} · usterki maszyn: {d.openBreakdowns.length}
          </p>
        </div>
      </div>

      {/* Main Decision Grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left 7 cols: Approvals + Follow-ups */}
        <div className="lg:col-span-7 space-y-5">
          <section className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Oferty czekające na zatwierdzenie technologa</h2>
              <Link to="/wycena" className="text-xs font-medium text-primary hover:underline">
                Wszystkie wyceny
              </Link>
            </div>
            {d.pendingApprovals.length === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">Brak ofert oczekujących na akceptację.</p>
            ) : (
              <div className="mt-3 divide-y divide-border rounded-md border border-border">
                {d.pendingApprovals.map((q: any) => (
                  <div key={q.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground">
                        <span className="font-mono text-primary">{q.id}</span> · {q.article} — {q.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Klient <span className="font-mono">{q.client_code}</span> · partia {q.selected_qty} szt. · termin {q.lead_days} dni
                      </p>
                    </div>
                    <Link
                      to="/wycena/$id"
                      params={{ id: q.id }}
                      className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                    >
                      Sprawdź i zatwierdź
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Zapytania i follow-upy w CRM</h2>
              <Link to="/zapytania" className="text-xs font-medium text-primary hover:underline">
                Otwórz lejek CRM
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {[...d.followupsDue, ...d.inquiriesUnquoted].slice(0, 5).map((inq: any) => (
                <div key={inq.id} className="flex items-start justify-between gap-3 rounded-md border border-border bg-background p-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span className="font-mono text-xs font-semibold text-foreground">{inq.client_code}</span>
                      <span className="rounded border border-border bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {inq.stage}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-foreground">{inq.subject}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{inq.outcome_note}</p>
                  </div>
                  <Link
                    to="/zapytania"
                    className="shrink-0 rounded border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                  >
                    Obsłuż
                  </Link>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right 5 cols: Steel alerts, Breakdowns & Quoted vs Real Variance */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Pilne na hali: materiał (−7 dni) i usterki</h2>
              <Link to="/planowanie" className="text-xs font-medium text-primary hover:underline">
                Plan produkcji
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {d.steelAlerts.map((r: any) => (
                <div key={r.order.id} className="flex items-start gap-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs">
                  <Package className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                  <div>
                    <p className="font-semibold text-foreground">
                      Zamów stal {r.order.material} dla {r.order.id} ({r.order.article})
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Start produkcji za {fmtPl(r.startDay, 1)} d · czas dostawy stali {r.order.steelLeadDays} d
                    </p>
                  </div>
                </div>
              ))}
              {d.openBreakdowns.map((b: any) => (
                <div
                  key={b.id}
                  className={
                    b.severity === 'zatrzymac_maszyne'
                      ? 'flex items-start gap-2.5 rounded-md border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs'
                      : 'flex items-start gap-2.5 rounded-md border border-sky-500/40 bg-sky-500/10 p-2.5 text-xs'
                  }
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div>
                    <p className="font-semibold text-foreground">
                      Maszyna {b.machineCode} · {b.severity === 'zatrzymac_maszyne' ? 'Zatrzymana' : 'Może pracować'}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{b.symptom}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Rentowność: czas z oferty vs hala</h2>
              <Link to="/raporty" className="text-xs font-medium text-primary hover:underline">
                Pełny raport
              </Link>
            </div>
            <div className="mt-3 divide-y divide-border rounded-md border border-border text-xs">
              {d.realVarianceSummary.map((row: any) => {
                const worse = row.deltaPct > 5
                return (
                  <div key={row.article} className="flex items-center justify-between gap-2 p-2.5">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-foreground">{row.article}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Oferta {fmtMin(row.quotedCncMin)} → Hala {fmtMin(row.realCncMin)}
                      </p>
                    </div>
                    <span
                      className={
                        worse
                          ? 'inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-rose-700 dark:text-rose-300'
                          : 'inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300'
                      }
                    >
                      {worse ? <TrendingDown className="h-3 w-3" /> : <TrendingUp className="h-3 w-3" />}
                      {row.deltaPct > 0 ? `+${row.deltaPct}%` : `${row.deltaPct}%`}
                    </span>
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
