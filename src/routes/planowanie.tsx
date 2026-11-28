import { createFileRoute, useRouter } from '@tanstack/react-router'
import { AlertTriangle, CheckCircle2, Lock, Package, Plus, Truck, Unlock } from 'lucide-react'
import { useState } from 'react'
import { fmtPl } from '#/lib/format'
import type { DispatchRule } from '#/lib/planner'
import { fetchPlanning, mutatePlanning } from '#/server/arsFunctions'

export const Route = createFileRoute('/planowanie')({
  validateSearch: (s: Record<string, unknown>) => ({
    rule: (s.rule === 'TOC' || s.rule === 'SPT' ? s.rule : 'EDD') as DispatchRule,
  }),
  loaderDeps: ({ search }) => ({ rule: search.rule }),
  loader: ({ deps }) => fetchPlanning({ data: { rule: deps.rule } }),
  component: PlanowaniePage,
})

function PlanowaniePage() {
  const data = Route.useLoaderData()
  const { rule } = Route.useSearch()
  const router = useRouter()
  const navigate = Route.useNavigate()

  const [absOp, setAbsOp] = useState('OP-05')
  const [absKind, setAbsKind] = useState('Urlop')
  const [absDays, setAbsDays] = useState(2)
  const [toast, setToast] = useState<string | null>(null)

  function notify(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }

  async function act(action: string, payload: any, msg: string) {
    await mutatePlanning({ data: { action, payload } })
    await router.invalidate()
    notify(msg)
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background shadow-md">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-medium tracking-[-0.02em] text-foreground">Plan</h1>

        <div className="inline-flex rounded-full bg-surface p-1 text-xs">
          {(['EDD', 'TOC', 'SPT'] as DispatchRule[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => navigate({ search: { rule: r } })}
              className={
                rule === r
                  ? 'rounded-full bg-primary-soft px-3.5 py-1.5 font-medium text-primary-soft-ink'
                  : 'rounded-full px-3.5 py-1.5 text-muted-foreground transition-colors hover:text-foreground'
              }
            >
              {r === 'EDD' ? 'Termin (EDD)' : r === 'TOC' ? 'Wąskie gardło (TOC)' : 'Najkrótsze (SPT)'}
            </button>
          ))}
        </div>
      </div>

      {/* Live Capacity Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-surface px-5 py-4">
          <div className="text-xs text-muted-foreground">Tokarki</div>
          <div className="mt-2 font-mono text-[24px] font-medium leading-none tabular-nums text-foreground">
            {data.capacity.latheAvailMinDay}
            <span className="ml-1 text-xs font-normal text-muted-foreground">/ {data.capacity.latheBaseMinDay} min</span>
          </div>
        </div>
        <div className="rounded-2xl bg-surface px-5 py-4">
          <div className="text-xs text-muted-foreground">Frezarki</div>
          <div className="mt-2 font-mono text-[24px] font-medium leading-none tabular-nums text-foreground">
            {data.capacity.millAvailMinDay}
            <span className="ml-1 text-xs font-normal text-muted-foreground">/ {data.capacity.millBaseMinDay} min</span>
          </div>
        </div>
        <div className="rounded-2xl bg-surface px-5 py-4">
          <div className="text-xs text-muted-foreground">Obsługa</div>
          <div className="mt-2 font-mono text-xs font-medium text-foreground">{data.capacity.tendingNote}</div>
          <div className="mt-1.5 text-xs text-muted-foreground">
            Postój: <span className="font-mono text-foreground">{data.capacity.stoppedMachines.join(', ') || 'brak'}</span>
          </div>
        </div>
      </div>

      {/* Production Schedule Table */}
      <section className="rounded-2xl bg-surface p-5 space-y-3">
        <h2 className="text-sm font-medium text-foreground">Zlecenia</h2>
        <div className="overflow-x-auto rounded-xl bg-background ring-1 ring-border/70">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border/70 text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5 font-medium">Zlecenie</th>
                <th className="px-3 py-2.5 font-medium">Maszyna</th>
                <th className="px-3 py-2.5 font-medium text-right">Partia</th>
                <th className="px-3 py-2.5 font-medium text-center">Obsługa</th>
                <th className="px-3 py-2.5 font-medium text-right">Okno</th>
                <th className="px-3 py-2.5 font-medium text-right">Zapas</th>
                <th className="px-3 py-2.5 font-medium">Logistyka</th>
                <th className="px-3.5 py-2.5 font-medium text-right">Blokada</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {data.rows.map((r) => (
                <tr key={r.order.id}>
                  <td className="px-3.5 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-medium text-primary">{r.order.id}</span>
                      <span className="font-mono text-muted-foreground">{r.order.article}</span>
                    </div>
                    <p className="mt-0.5 text-foreground">{r.order.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {r.order.clientCode} · {r.order.material}
                    </p>
                  </td>
                  <td className="px-3 py-3 font-mono font-medium">{r.order.machineCode}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                    <p>{r.order.qty} szt. ({r.order.qtyOk} OK)</p>
                    <p className="text-[11px] text-muted-foreground">
                      {fmtPl(r.order.cycleMin)} min · {r.totalNeedMin} min
                    </p>
                  </td>
                  <td className="px-3 py-3 text-center whitespace-nowrap">
                    <span className="rounded-full bg-surface-high px-2.5 py-0.5 font-mono text-[11px] font-medium">
                      {r.tendingRatio}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                    D+{fmtPl(r.startDay, 1)} → D+{fmtPl(r.finishWithCoopDay, 1)}
                    {r.order.coopDays > 0 && (
                      <p className="text-[10px] text-muted-foreground">+{r.order.coopDays} d koop.</p>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                    <span
                      className={
                        r.onTime
                          ? 'inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#E6F4EA] dark:bg-emerald-950/50 px-2.5 py-0.5 text-[#146C2E] dark:text-emerald-300'
                          : 'inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#FCE8E6] dark:bg-rose-950/50 px-2.5 py-0.5 text-[#B3261E] dark:text-rose-300'
                      }
                    >
                      {r.onTime ? <CheckCircle2 className="h-3 w-3 shrink-0" /> : <AlertTriangle className="h-3 w-3 shrink-0" />}
                      {r.slackDays >= 0 ? `+${fmtPl(r.slackDays, 1)} d` : `${fmtPl(r.slackDays, 1)} d`}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => act('toggle_steel', { id: r.order.id }, `Stal ${r.order.id}`)}
                        className={
                          r.order.steelOrdered
                            ? 'inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/50 px-2.5 py-1 text-[11px] font-medium text-[#146C2E] dark:text-emerald-300'
                            : 'inline-flex items-center gap-1 rounded-full bg-[#FEF7E0] dark:bg-amber-950/50 px-2.5 py-1 text-[11px] font-medium text-[#B06000] dark:text-amber-300'
                        }
                      >
                        <Package className="h-3 w-3" />
                        <span>{r.order.steelOrdered ? 'Stal OK' : 'Zamów stal'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => act('toggle_dhl', { id: r.order.id }, `DHL ${r.order.id}`)}
                        className={
                          r.order.dhlBooked
                            ? 'inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/50 px-2.5 py-1 text-[11px] font-medium text-[#146C2E] dark:text-emerald-300'
                            : 'inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground'
                        }
                      >
                        <Truck className="h-3 w-3" />
                        <span>{r.order.dhlBooked ? 'DHL OK' : 'DHL'}</span>
                      </button>
                    </div>
                  </td>
                  <td className="px-3.5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => act('toggle_frozen', { id: r.order.id }, `Blokada ${r.order.id}`)}
                      className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[11px] text-foreground hover:bg-surface-high"
                    >
                      {r.order.frozen ? <Lock className="h-3 w-3 text-primary" /> : <Unlock className="h-3 w-3 text-muted-foreground" />}
                      <span>{r.order.frozen ? 'Zamrożone' : 'Luźne'}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Absences & Breakdowns */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl bg-surface p-5 space-y-3.5">
          <h2 className="text-sm font-medium text-foreground">Nieobecności</h2>
          <div className="space-y-2">
            {data.absences.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-xl bg-background px-3.5 py-2.5 text-xs ring-1 ring-border/70">
                <div>
                  <span className="font-mono font-medium text-foreground">{a.operatorCode}</span> · {a.kind} ({a.daysCount} d)
                  {a.note && <span className="text-muted-foreground"> · {a.note}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => act('toggle_absence', { id: a.id }, `Obecność ${a.operatorCode}`)}
                  className="rounded-full bg-surface px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-surface-high"
                >
                  {a.active ? 'Wrócił' : 'Aktywuj'}
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <input value={absOp} onChange={(e) => setAbsOp(e.target.value)} className="h-8 w-24 rounded-xl bg-background px-2.5 font-mono ring-1 ring-border" />
            <select value={absKind} onChange={(e) => setAbsKind(e.target.value)} className="h-8 rounded-xl bg-background px-2.5 ring-1 ring-border">
              <option>Urlop</option>
              <option>L4</option>
              <option>Szkolenie</option>
            </select>
            <input type="number" value={absDays} onChange={(e) => setAbsDays(Number(e.target.value) || 1)} className="h-8 w-16 rounded-xl bg-background px-2.5 font-mono ring-1 ring-border" />
            <button
              type="button"
              onClick={() => act('add_absence', { operatorCode: absOp, kind: absKind, daysCount: absDays }, `Dodano ${absOp}`)}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-primary px-3.5 font-medium text-primary-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Dodaj</span>
            </button>
          </div>
        </section>

        <section className="rounded-2xl bg-surface p-5 space-y-3.5">
          <h2 className="text-sm font-medium text-foreground">Usterki</h2>
          <div className="space-y-2">
            {data.breakdowns.map((b) => (
              <div key={b.id} className="flex items-start justify-between gap-2 rounded-xl bg-background p-3.5 text-xs ring-1 ring-border/70">
                <div>
                  <p className="font-medium text-foreground">
                    <span className="font-mono text-primary">{b.machineCode}</span> ·{' '}
                    {b.severity === 'zatrzymac_maszyne' ? 'Zatrzymana' : 'Może pracować'}
                  </p>
                  <p className="mt-0.5 text-muted-foreground">{b.symptom}</p>
                </div>
                {b.status === 'otwarta' && (
                  <button
                    type="button"
                    onClick={() => act('resolve_breakdown', { id: b.id }, `Naprawiono ${b.machineCode}`)}
                    className="shrink-0 rounded-full bg-[#E6F4EA] dark:bg-emerald-950/50 px-3 py-1 text-[11px] font-medium text-[#146C2E] dark:text-emerald-300"
                  >
                    Naprawiono
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
