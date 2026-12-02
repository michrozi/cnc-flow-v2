import { createFileRoute, Link } from '@tanstack/react-router'
import { AlertTriangle, Package, Plus, TrendingDown, TrendingUp } from 'lucide-react'
import { fmtMin, fmtPl } from '#/lib/format'
import { fetchDashboard } from '#/server/arsFunctions'

export const Route = createFileRoute('/')({
  loader: () => fetchDashboard(),
  component: PulpitPage,
})

const STAGE_LABEL: Record<string, string> = {
  nowe: 'Nowe',
  wycena: 'Wycena',
  do_akceptacji: 'Akceptacja',
  wyslane: 'Wysłane',
  wygrane: 'Wygrane',
  przegrane: 'Przegrane',
}

function PulpitPage() {
  const d = Route.useLoaderData()

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Pulpit</h1>
        <Link to="/wycena" className="ui-btn ui-btn-primary">
          <Plus className="h-4 w-4 shrink-0" />
          <span>Nowa wycena</span>
        </Link>
      </div>

      {/* KPI Strip — 14px labels, 28px figures, uniform 8px crisp panels */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="ui-panel p-5">
          <div className="text-sm font-medium text-muted-foreground">Do akceptacji</div>
          <div className="mt-2 font-mono text-[28px] font-semibold leading-none tabular-nums text-foreground">
            {d.counts.quotesPending}
          </div>
          <div className="mt-2.5 text-xs text-muted-foreground">
            Otwarte zapytania: <span className="font-mono font-medium text-foreground">{d.counts.inquiriesOpen}</span>
          </div>
        </div>

        <div className="ui-panel p-5">
          <div className="text-sm font-medium text-muted-foreground">Tokarki</div>
          <div className="mt-2 font-mono text-[28px] font-semibold leading-none tabular-nums text-foreground">
            {fmtPl(d.capacity.latheAvailMinDay, 0)}
            <span className="ml-1.5 text-sm font-normal text-muted-foreground">/ {d.capacity.latheBaseMinDay} min</span>
          </div>
          <div className="mt-2.5 text-xs text-muted-foreground">
            Operatorzy: <span className="font-mono font-medium text-foreground">{d.capacity.activeOperators}</span>
          </div>
        </div>

        <div className="ui-panel p-5">
          <div className="text-sm font-medium text-muted-foreground">Frezarki</div>
          <div className="mt-2 font-mono text-[28px] font-semibold leading-none tabular-nums text-foreground">
            {fmtPl(d.capacity.millAvailMinDay, 0)}
            <span className="ml-1.5 text-sm font-normal text-muted-foreground">/ {d.capacity.millBaseMinDay} min</span>
          </div>
          <div className="mt-2.5 text-xs text-muted-foreground">
            Termin planu: <span className="font-mono font-medium text-foreground">{d.rccpLeadDays} dni</span>
          </div>
        </div>

        <div className="ui-panel p-5">
          <div className="text-sm font-medium text-muted-foreground">Alerty</div>
          <div className="mt-2 font-mono text-[28px] font-semibold leading-none tabular-nums text-foreground">
            {d.steelAlerts.length + d.openBreakdowns.length}
          </div>
          <div className="mt-2.5 text-xs text-muted-foreground">
            Stal: <span className="font-mono font-medium text-foreground">{d.steelAlerts.length}</span> · Usterki:{' '}
            <span className="font-mono font-medium text-foreground">{d.openBreakdowns.length}</span>
          </div>
        </div>
      </div>

      {/* Main Responsive Split */}
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7 space-y-6">
          <section className="ui-panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <h2 className="text-[15px] font-semibold text-foreground">Do akceptacji</h2>
              <Link to="/wycena" className="text-sm font-medium text-primary hover:underline">
                Wszystkie
              </Link>
            </div>
            <div className="divide-y divide-border">
              {d.pendingApprovals.length === 0 ? (
                <p className="px-5 py-6 text-sm text-muted-foreground">Brak oczekujących ofert</p>
              ) : (
                d.pendingApprovals.map((q: any) => (
                  <div key={q.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                        <span className="font-mono text-primary">{q.id}</span>
                        <span>{q.article} — {q.title}</span>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        <span className="font-mono font-medium text-foreground">{q.client_code}</span> · {q.selected_qty} szt. · {q.lead_days} dni
                      </div>
                    </div>
                    <Link
                      to="/wycena/$id"
                      params={{ id: q.id }}
                      className="ui-btn ui-btn-tonal px-3.5 text-xs font-semibold"
                    >
                      Otwórz
                    </Link>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="ui-panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <h2 className="text-[15px] font-semibold text-foreground">Kontakty</h2>
              <Link to="/zapytania" className="text-sm font-medium text-primary hover:underline">
                Zapytania
              </Link>
            </div>
            <div className="divide-y divide-border">
              {[...d.followupsDue, ...d.inquiriesUnquoted].slice(0, 5).map((inq: any) => (
                <div key={inq.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary">{inq.client_code}</span>
                      <span className="ui-badge bg-surface text-muted-foreground">
                        {STAGE_LABEL[inq.stage] || inq.stage}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-foreground">{inq.subject}</p>
                  </div>
                  <Link to="/zapytania" className="ui-btn ui-btn-secondary px-3.5 text-xs">
                    Otwórz
                  </Link>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="xl:col-span-5 space-y-6">
          <section className="ui-panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <h2 className="text-[15px] font-semibold text-foreground">Alerty</h2>
              <Link to="/planowanie" search={{ rule: 'EDD' }} className="text-sm font-medium text-primary hover:underline">
                Plan
              </Link>
            </div>
            <div className="divide-y divide-border">
              {d.steelAlerts.map((r: any) => (
                <div key={r.order.id} className="flex items-center gap-3.5 px-5 py-3.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-amber-500/12 text-amber-700 dark:text-amber-400">
                    <Package className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">
                      Stal {r.order.material} · <span className="font-mono">{r.order.id}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Start za {fmtPl(r.startDay, 1)} d · dostawa {r.order.steelLeadDays} d
                    </p>
                  </div>
                </div>
              ))}
              {d.openBreakdowns.map((b: any) => {
                const critical = b.severity === 'zatrzymac_maszyne'
                return (
                  <div key={b.id} className="flex items-center gap-3.5 px-5 py-3.5">
                    <div
                      className={
                        critical
                          ? 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-rose-500/12 text-rose-700 dark:text-rose-400'
                          : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-soft-ink'
                      }
                    >
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">
                        <span className="font-mono font-semibold">{b.machineCode}</span> ·{' '}
                        {critical ? 'Zatrzymana' : 'Może pracować'}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{b.symptom}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="ui-panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <h2 className="text-[15px] font-semibold text-foreground">Rentowność</h2>
              <Link to="/raporty" className="text-sm font-medium text-primary hover:underline">
                Raporty
              </Link>
            </div>
            <div className="divide-y divide-border">
              {d.realVarianceSummary.map((row: any) => {
                const worse = row.deltaPct > 5
                return (
                  <div key={row.article} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-medium text-foreground">{row.article}</p>
                      <p className="mt-0.5 font-mono text-xs text-muted-foreground tabular-nums">
                        {fmtMin(row.quotedCncMin)} → {fmtMin(row.realCncMin)}
                      </p>
                    </div>
                    <span
                      className={
                        worse
                          ? 'ui-badge font-mono bg-rose-500/12 text-rose-700 dark:text-rose-300'
                          : 'ui-badge font-mono bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      }
                    >
                      {worse ? <TrendingDown className="h-3.5 w-3.5 shrink-0" /> : <TrendingUp className="h-3.5 w-3.5 shrink-0" />}
                      <span>{row.deltaPct > 0 ? `+${row.deltaPct}%` : `${row.deltaPct}%`}</span>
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
