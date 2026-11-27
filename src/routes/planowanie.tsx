import { createFileRoute, useRouter } from '@tanstack/react-router'
import { AlertTriangle, CheckCircle2, Lock, Package, Plus, Truck, Unlock, UserMinus } from 'lucide-react'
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
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-md border border-emerald-500/40 bg-card px-4 py-2.5 text-xs font-medium text-foreground shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Planowanie produkcji i zasobów</h1>
          <p className="text-xs text-muted-foreground">
            Moce skończone (2 tokarki = 1800 min/d · 7 frezarek = 6300 min/d), wielowarsztatowość 1:1 / 1:2 / 1:3, absencje, awarie i alerty stali −7 dni.
          </p>
        </div>

        <div className="inline-flex rounded-md border border-border bg-card p-0.5 text-xs">
          {(['EDD', 'TOC', 'SPT'] as DispatchRule[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => navigate({ search: { rule: r } })}
              className={
                rule === r
                  ? 'rounded px-3 py-1.5 font-semibold bg-primary text-primary-foreground'
                  : 'rounded px-3 py-1.5 text-muted-foreground hover:text-foreground'
              }
            >
              {r === 'EDD' ? 'Priorytet terminu (EDD)' : r === 'TOC' ? 'Wąskie gardło (TOC)' : 'Najkrótsze (SPT)'}
            </button>
          ))}
        </div>
      </div>

      {/* Live Capacity Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Tokarki CNC (2 zm. × 7,5 h)</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {data.capacity.latheAvailMinDay}{' '}
            <span className="text-sm font-normal text-muted-foreground">/ {data.capacity.latheBaseMinDay} min/d</span>
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Frezarki CNC (2 zm. × 7,5 h)</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {data.capacity.millAvailMinDay}{' '}
            <span className="text-sm font-normal text-muted-foreground">/ {data.capacity.millBaseMinDay} min/d</span>
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Obsługa wielostanowiskowa</p>
          <p className="mt-1 text-xs font-semibold text-foreground">{data.capacity.tendingNote}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Wyłączone maszyny: <span className="font-mono text-foreground">{data.capacity.stoppedMachines.join(', ') || 'brak'}</span>
          </p>
        </div>
      </div>

      {/* Main Production Schedule Table */}
      <section className="rounded-lg border border-border bg-card overflow-hidden">
        <div className="border-b border-border px-4 py-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Harmonogram zleceń produkcyjnych</h2>
          <span className="text-xs text-muted-foreground">
            Strefa zamrożona chroni bieżące zlecenia przed przestawianiem
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Zlecenie i detal</th>
                <th className="px-3 py-2 font-medium">Maszyna</th>
                <th className="px-3 py-2 font-medium text-right">Ilość / cykl</th>
                <th className="px-3 py-2 font-medium text-center">Obsługa</th>
                <th className="px-3 py-2 font-medium text-right">Start → Koniec</th>
                <th className="px-3 py-2 font-medium text-right">Termin / zapas</th>
                <th className="px-3 py-2 font-medium">Stal (−7d) i kurier</th>
                <th className="px-3 py-2 font-medium text-right">Blokada</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.rows.map((r) => (
                <tr key={r.order.id} className="bg-card">
                  <td className="px-3 py-2.5">
                    <p className="font-mono font-semibold text-primary">
                      {r.order.id} · {r.order.article}
                    </p>
                    <p className="text-foreground">{r.order.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Klient {r.order.clientCode} · {r.order.material}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 font-mono font-semibold">{r.order.machineCode}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    <p>{r.order.qty} szt. ({r.order.qtyOk} OK)</p>
                    <p className="text-[11px] text-muted-foreground">
                      Tj {fmtPl(r.order.cycleMin)} min · suma {r.totalNeedMin} min
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold">
                      {r.tendingRatio}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    D+{fmtPl(r.startDay, 1)} → D+{fmtPl(r.finishWithCoopDay, 1)}
                    {r.order.coopDays > 0 && (
                      <p className="text-[10px] text-muted-foreground">+{r.order.coopDays} d kooperacja</p>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    <span
                      className={
                        r.onTime
                          ? 'inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-300'
                          : 'inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-rose-700 dark:text-rose-300'
                      }
                    >
                      {r.onTime ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                      {r.slackDays >= 0 ? `+${fmtPl(r.slackDays, 1)} d` : `${fmtPl(r.slackDays, 1)} d`}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => act('toggle_steel', { id: r.order.id }, `Zaktualizowano status stali dla ${r.order.id}.`)}
                        className={
                          r.order.steelOrdered
                            ? 'inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] text-emerald-700 dark:text-emerald-300'
                            : 'inline-flex items-center gap-1 rounded border border-amber-500/50 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300'
                        }
                      >
                        <Package className="h-3 w-3" />
                        <span>{r.order.steelOrdered ? 'Stal zamówiona' : 'Zamów stal'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => act('toggle_dhl', { id: r.order.id }, `Zaktualizowano zlecenie kuriera DHL dla ${r.order.id}.`)}
                        className={
                          r.order.dhlBooked
                            ? 'inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] text-emerald-700 dark:text-emerald-300'
                            : 'inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground'
                        }
                      >
                        <Truck className="h-3 w-3" />
                        <span>{r.order.dhlBooked ? 'DHL zamówiony' : 'Zamów DHL'}</span>
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => act('toggle_frozen', { id: r.order.id }, `Przełączono strefę zamrożoną dla ${r.order.id}.`)}
                      className="inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-1 text-[11px] hover:bg-muted"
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

      {/* Variables: Employee Absences & Machine Breakdowns */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <UserMinus className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Absencje i urlopy operatorów</h2>
          </div>
          <div className="space-y-2">
            {data.absences.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded border border-border bg-background px-3 py-2 text-xs">
                <div>
                  <span className="font-mono font-semibold text-foreground">{a.operatorCode}</span> · {a.kind} ({a.daysCount} dni)
                  {a.note && <span className="text-muted-foreground"> — {a.note}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => act('toggle_absence', { id: a.id }, `Zaktualizowano obecność ${a.operatorCode}.`)}
                  className="rounded border border-border bg-card px-2 py-1 text-[11px] hover:bg-muted"
                >
                  {a.active ? 'Wrócił do pracy' : 'Aktywuj absencję'}
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <input value={absOp} onChange={(e) => setAbsOp(e.target.value)} className="w-24 rounded border border-input bg-background px-2 py-1 font-mono" />
            <select value={absKind} onChange={(e) => setAbsKind(e.target.value)} className="rounded border border-input bg-background px-2 py-1">
              <option>Urlop</option>
              <option>L4 / chorobowe</option>
              <option>Szkolenie</option>
            </select>
            <input type="number" value={absDays} onChange={(e) => setAbsDays(Number(e.target.value) || 1)} className="w-16 rounded border border-input bg-background px-2 py-1 font-mono" />
            <button
              type="button"
              onClick={() => act('add_absence', { operatorCode: absOp, kind: absKind, daysCount: absDays }, `Dodano absencję ${absOp} — przeliczono moce hali.`)}
              className="inline-flex items-center gap-1 rounded bg-primary px-3 py-1 font-semibold text-primary-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Dodaj</span>
            </button>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            <h2 className="text-sm font-semibold text-foreground">Zgłoszenia usterek i przestoje maszyn</h2>
          </div>
          <div className="space-y-2">
            {data.breakdowns.map((b) => (
              <div key={b.id} className="flex items-start justify-between gap-2 rounded border border-border bg-background p-3 text-xs">
                <div>
                  <p className="font-semibold text-foreground">
                    <span className="font-mono text-primary">{b.machineCode}</span> ·{' '}
                    {b.severity === 'zatrzymac_maszyne' ? 'Zatrzymać maszynę' : 'Może pracować'} ({b.status})
                  </p>
                  <p className="mt-0.5 text-muted-foreground">{b.symptom}</p>
                </div>
                {b.status === 'otwarta' && (
                  <button
                    type="button"
                    onClick={() => act('resolve_breakdown', { id: b.id }, `Zamknięto zgłoszenie ${b.machineCode} — maszyna wraca do planu.`)}
                    className="shrink-0 rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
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
