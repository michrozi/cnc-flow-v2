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
        <div className="fixed bottom-5 right-5 z-50 rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background shadow-md">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Plan</h1>

        <div className="inline-flex flex-wrap rounded-md border border-border bg-card p-1">
          {(['EDD', 'TOC', 'SPT'] as DispatchRule[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => navigate({ search: { rule: r } })}
              className={
                rule === r
                  ? 'rounded px-3.5 py-1.5 text-sm font-semibold bg-primary-soft text-primary-soft-ink'
                  : 'rounded px-3.5 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground'
              }
            >
              {r === 'EDD' ? 'Termin (EDD)' : r === 'TOC' ? 'Wąskie gardło (TOC)' : 'Najkrótsze (SPT)'}
            </button>
          ))}
        </div>
      </div>

      {/* Live Capacity Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="ui-panel p-5">
          <div className="text-sm font-medium text-muted-foreground">Tokarki</div>
          <div className="mt-2 font-mono text-[26px] font-semibold leading-none tabular-nums text-foreground">
            {data.capacity.latheAvailMinDay}
            <span className="ml-1.5 text-sm font-normal text-muted-foreground">/ {data.capacity.latheBaseMinDay} min</span>
          </div>
        </div>
        <div className="ui-panel p-5">
          <div className="text-sm font-medium text-muted-foreground">Frezarki</div>
          <div className="mt-2 font-mono text-[26px] font-semibold leading-none tabular-nums text-foreground">
            {data.capacity.millAvailMinDay}
            <span className="ml-1.5 text-sm font-normal text-muted-foreground">/ {data.capacity.millBaseMinDay} min</span>
          </div>
        </div>
        <div className="ui-panel p-5">
          <div className="text-sm font-medium text-muted-foreground">Obsługa</div>
          <div className="mt-2 font-mono text-sm font-semibold text-foreground">{data.capacity.tendingNote}</div>
          <div className="mt-1.5 text-xs text-muted-foreground">
            Postój: <span className="font-mono font-medium text-foreground">{data.capacity.stoppedMachines.join(', ') || 'brak'}</span>
          </div>
        </div>
      </div>

      {/* Production Schedule Table */}
      <section className="ui-panel overflow-hidden">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="text-[15px] font-semibold text-foreground">Zlecenia</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5 font-medium min-w-[190px]">Zlecenie</th>
                <th className="px-2.5 py-2.5 font-medium whitespace-nowrap">Maszyna</th>
                <th className="px-2.5 py-2.5 font-medium text-right whitespace-nowrap">Partia</th>
                <th className="px-2.5 py-2.5 font-medium text-center whitespace-nowrap">Obsługa</th>
                <th className="px-2.5 py-2.5 font-medium text-right whitespace-nowrap">Okno</th>
                <th className="px-2.5 py-2.5 font-medium text-right whitespace-nowrap">Zapas</th>
                <th className="px-2.5 py-2.5 font-medium whitespace-nowrap">Logistyka</th>
                <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Blokada</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.rows.map((r) => (
                <tr key={r.order.id}>
                  <td className="px-3 py-3.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary">{r.order.id}</span>
                      <span className="font-mono text-xs text-muted-foreground">{r.order.article}</span>
                    </div>
                    <p className="mt-0.5 text-sm font-medium text-foreground">{r.order.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.order.clientCode} · {r.order.material}
                    </p>
                  </td>
                  <td className="px-2.5 py-3.5 font-mono text-sm font-semibold whitespace-nowrap">{r.order.machineCode}</td>
                  <td className="px-2.5 py-3.5 text-right font-mono text-sm tabular-nums whitespace-nowrap">
                    <p>{r.order.qty} szt. ({r.order.qtyOk} OK)</p>
                    <p className="text-xs text-muted-foreground">
                      {fmtPl(r.order.cycleMin)} min · {r.totalNeedMin} min
                    </p>
                  </td>
                  <td className="px-2.5 py-3.5 text-center whitespace-nowrap">
                    <span className="ui-badge border border-border bg-surface font-mono font-semibold">
                      {r.tendingRatio}
                    </span>
                  </td>
                  <td className="px-2.5 py-3.5 text-right font-mono text-sm tabular-nums whitespace-nowrap">
                    D+{fmtPl(r.startDay, 1)} → D+{fmtPl(r.finishWithCoopDay, 1)}
                    {r.order.coopDays > 0 && (
                      <p className="text-xs text-muted-foreground">+{r.order.coopDays} d koop.</p>
                    )}
                  </td>
                  <td className="px-2.5 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                    <span
                      className={
                        r.onTime
                          ? 'ui-badge bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'ui-badge bg-rose-500/12 text-rose-700 dark:text-rose-300'
                      }
                    >
                      {r.onTime ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}
                      <span>{r.slackDays >= 0 ? `+${fmtPl(r.slackDays, 1)} d` : `${fmtPl(r.slackDays, 1)} d`}</span>
                    </span>
                  </td>
                  <td className="px-2.5 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => act('toggle_steel', { id: r.order.id }, `Stal ${r.order.id}`)}
                        className={
                          r.order.steelOrdered
                            ? 'ui-btn h-8 px-2.5 text-xs bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'ui-btn h-8 px-2.5 text-xs bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        }
                      >
                        <Package className="h-3.5 w-3.5 shrink-0" />
                        <span>{r.order.steelOrdered ? 'Stal OK' : 'Zamów stal'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => act('toggle_dhl', { id: r.order.id }, `DHL ${r.order.id}`)}
                        className={
                          r.order.dhlBooked
                            ? 'ui-btn h-8 px-2.5 text-xs bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'ui-btn ui-btn-secondary h-8 px-2.5 text-xs'
                        }
                      >
                        <Truck className="h-3.5 w-3.5 shrink-0" />
                        <span>{r.order.dhlBooked ? 'DHL OK' : 'DHL'}</span>
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => act('toggle_frozen', { id: r.order.id }, `Blokada ${r.order.id}`)}
                      className="ui-btn ui-btn-secondary h-8 px-2.5 text-xs"
                    >
                      {r.order.frozen ? <Lock className="h-3.5 w-3.5 shrink-0 text-primary" /> : <Unlock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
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
        <section className="ui-panel p-5 space-y-4">
          <h2 className="text-[15px] font-semibold text-foreground">Nieobecności</h2>
          <div className="space-y-2.5">
            {data.absences.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface px-4 py-3 text-sm">
                <div>
                  <span className="font-mono font-semibold text-foreground">{a.operatorCode}</span> · {a.kind} ({a.daysCount} d)
                  {a.note && <span className="text-muted-foreground"> · {a.note}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => act('toggle_absence', { id: a.id }, `Obecność ${a.operatorCode}`)}
                  className="ui-btn ui-btn-secondary h-8 px-3 text-xs"
                >
                  {a.active ? 'Wrócił' : 'Aktywuj'}
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={absOp} onChange={(e) => setAbsOp(e.target.value)} className="ui-input w-28 font-mono" />
            <select value={absKind} onChange={(e) => setAbsKind(e.target.value)} className="ui-select">
              <option>Urlop</option>
              <option>L4</option>
              <option>Szkolenie</option>
            </select>
            <input type="number" value={absDays} onChange={(e) => setAbsDays(Number(e.target.value) || 1)} className="ui-input w-20 font-mono" />
            <button
              type="button"
              onClick={() => act('add_absence', { operatorCode: absOp, kind: absKind, daysCount: absDays }, `Dodano ${absOp}`)}
              className="ui-btn ui-btn-primary"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>Dodaj</span>
            </button>
          </div>
        </section>

        <section className="ui-panel p-5 space-y-4">
          <h2 className="text-[15px] font-semibold text-foreground">Usterki</h2>
          <div className="space-y-2.5">
            {data.breakdowns.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface p-4 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-foreground">
                    <span className="font-mono text-primary">{b.machineCode}</span> ·{' '}
                    {b.severity === 'zatrzymac_maszyne' ? 'Zatrzymana' : 'Może pracować'}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{b.symptom}</p>
                </div>
                {b.status === 'otwarta' && (
                  <button
                    type="button"
                    onClick={() => act('resolve_breakdown', { id: b.id }, `Naprawiono ${b.machineCode}`)}
                    className="ui-btn h-8 px-3 text-xs font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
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
