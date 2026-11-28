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
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[22px] font-medium tracking-[-0.02em] text-foreground">Pulpit</h1>
        <Link
          to="/wycena"
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Plus className="h-4 w-4" />
          <span>Nowa wycena</span>
        </Link>
      </div>

      {/* Minimal Tonal KPI Row — zero borders, zero clutter */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl bg-surface px-5 py-4">
          <div className="text-xs text-muted-foreground">Do akceptacji</div>
          <div className="mt-2 font-mono text-[26px] font-medium leading-none tabular-nums text-foreground">
            {d.counts.quotesPending}
          </div>
          <div className="mt-2 text-xs text-muted-foreground">
            Otwarte zapytania: <span className="font-mono text-foreground">{d.counts.inquiriesOpen}</span>
          </div>
        </div>

        <div className="rounded-2xl bg-surface px-5 py-4">
          <div className="text-xs text-muted-foreground">Tokarki</div>
          <div className="mt-2 font-mono text-[26px] font-medium leading-none tabular-nums text-foreground">
            {fmtPl(d.capacity.latheAvailMinDay, 0)}
            <span className="ml-1 text-xs font-normal text-muted-foreground">/ {d.capacity.latheBaseMinDay} min</span>
          </div>
          <div className="mt-2 text-xs text-muted-foreground">
            Operatorzy: <span className="font-mono text-foreground">{d.capacity.activeOperators}</span>
          </div>
        </div>

        <div className="rounded-2xl bg-surface px-5 py-4">
          <div className="text-xs text-muted-foreground">Frezarki</div>
          <div className="mt-2 font-mono text-[26px] font-medium leading-none tabular-nums text-foreground">
            {fmtPl(d.capacity.millAvailMinDay, 0)}
            <span className="ml-1 text-xs font-normal text-muted-foreground">/ {d.capacity.millBaseMinDay} min</span>
          </div>
          <div className="mt-2 text-xs text-muted-foreground">
            Termin planu: <span className="font-mono text-foreground">{d.rccpLeadDays} dni</span>
          </div>
        </div>

        <div className="rounded-2xl bg-surface px-5 py-4">
          <div className="text-xs text-muted-foreground">Alerty</div>
          <div className="mt-2 font-mono text-[26px] font-medium leading-none tabular-nums text-foreground">
            {d.steelAlerts.length + d.openBreakdowns.length}
          </div>
          <div className="mt-2 text-xs text-muted-foreground">
            Stal: <span className="font-mono text-foreground">{d.steelAlerts.length}</span> · Usterki:{' '}
            <span className="font-mono text-foreground">{d.openBreakdowns.length}</span>
          </div>
        </div>
      </div>

      {/* Main Two-Column Content */}
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-8">
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium text-foreground">Do akceptacji</h2>
              <Link to="/wycena" className="text-xs font-medium text-primary hover:underline">
                Wszystkie
              </Link>
            </div>
            <div className="divide-y divide-border/70 rounded-2xl bg-surface">
              {d.pendingApprovals.length === 0 ? (
                <p className="px-5 py-6 text-xs text-muted-foreground">Brak oczekujących ofert</p>
              ) : (
                d.pendingApprovals.map((q: any) => (
                  <div key={q.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[13.5px] font-medium text-foreground">
                        <span className="font-mono text-xs text-primary">{q.id}</span>
                        <span className="truncate">{q.article} {q.title}</span>
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        <span className="font-mono">{q.client_code}</span> · {q.selected_qty} szt. · {q.lead_days} dni
                      </div>
                    </div>
                    <Link
                      to="/wycena/$id"
                      params={{ id: q.id }}
                      className="rounded-full bg-primary-soft px-3.5 py-1.5 text-xs font-medium text-primary-soft-ink transition-colors hover:opacity-85"
                    >
                      Otwórz
                    </Link>
                  </div>
                ))
              )}
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium text-foreground">Kontakty</h2>
              <Link to="/zapytania" className="text-xs font-medium text-primary hover:underline">
                Lejek
              </Link>
            </div>
            <div className="divide-y divide-border/70 rounded-2xl bg-surface">
              {[...d.followupsDue, ...d.inquiriesUnquoted].slice(0, 5).map((inq: any) => (
                <div key={inq.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-medium text-foreground">{inq.client_code}</span>
                      <span className="rounded-full bg-surface-high px-2 py-0.5 text-[11px] text-muted-foreground">
                        {STAGE_LABEL[inq.stage] || inq.stage}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[13px] text-foreground">{inq.subject}</p>
                  </div>
                  <Link
                    to="/zapytania"
                    className="shrink-0 rounded-full px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary-soft/60"
                  >
                    Otwórz
                  </Link>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="lg:col-span-5 space-y-8">
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium text-foreground">Alerty</h2>
              <Link to="/planowanie" className="text-xs font-medium text-primary hover:underline">
                Plan
              </Link>
            </div>
            <div className="space-y-2">
              {d.steelAlerts.map((r: any) => (
                <div
                  key={r.order.id}
                  className="flex items-start gap-3 rounded-2xl bg-[#FEF7E0] dark:bg-amber-950/35 px-4 py-3 text-xs"
                >
                  <Package className="mt-0.5 h-4 w-4 shrink-0 text-[#B06000] dark:text-amber-400" />
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">
                      Stal {r.order.material} · <span className="font-mono">{r.order.id}</span>
                    </p>
                    <p className="mt-0.5 text-muted-foreground">
                      Start za {fmtPl(r.startDay, 1)} d · dostawa {r.order.steelLeadDays} d
                    </p>
                  </div>
                </div>
              ))}
              {d.openBreakdowns.map((b: any) => (
                <div
                  key={b.id}
                  className={
                    b.severity === 'zatrzymac_maszyne'
                      ? 'flex items-start gap-3 rounded-2xl bg-[#FCE8E6] dark:bg-rose-950/35 px-4 py-3 text-xs'
                      : 'flex items-start gap-3 rounded-2xl bg-surface-high px-4 py-3 text-xs'
                  }
                >
                  <AlertTriangle
                    className={
                      b.severity === 'zatrzymac_maszyne'
                        ? 'mt-0.5 h-4 w-4 shrink-0 text-[#B3261E] dark:text-rose-400'
                        : 'mt-0.5 h-4 w-4 shrink-0 text-primary'
                    }
                  />
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">
                      <span className="font-mono">{b.machineCode}</span> ·{' '}
                      {b.severity === 'zatrzymac_maszyne' ? 'Zatrzymana' : 'Może pracować'}
                    </p>
                    <p className="mt-0.5 text-muted-foreground">{b.symptom}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium text-foreground">Rentowność</h2>
              <Link to="/raporty" className="text-xs font-medium text-primary hover:underline">
                Raporty
              </Link>
            </div>
            <div className="divide-y divide-border/70 rounded-2xl bg-surface text-xs">
              {d.realVarianceSummary.map((row: any) => {
                const worse = row.deltaPct > 5
                return (
                  <div key={row.article} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="font-mono font-medium text-foreground">{row.article}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                        {fmtMin(row.quotedCncMin)} → {fmtMin(row.realCncMin)}
                      </p>
                    </div>
                    <span
                      className={
                        worse
                          ? 'inline-flex items-center gap-1 rounded-full bg-[#FCE8E6] dark:bg-rose-950/50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#B3261E] dark:text-rose-300'
                          : 'inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#146C2E] dark:text-emerald-300'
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
