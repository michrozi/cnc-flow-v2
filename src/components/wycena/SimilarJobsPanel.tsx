import { CheckCircle2, Clock, FileImage, Sparkles } from 'lucide-react'
import { fmtKg, fmtMin, fmtPln, PART_CLASS_LABELS } from '#/lib/format'
import type { EstimateSuggestion, ExplainedMatch } from '#/lib/pricing'

interface SimilarJobsPanelProps {
  matches: ExplainedMatch[]
  suggestion: EstimateSuggestion | null
  onApplySuggestion: (s: EstimateSuggestion) => void
  onApplySingleJob: (m: ExplainedMatch) => void
}

export function SimilarJobsPanel({
  matches,
  suggestion,
  onApplySuggestion,
  onApplySingleJob,
}: SimilarJobsPanelProps) {
  return (
    <section className="ui-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-foreground">Podobne</h2>
        {suggestion && (
          <button
            type="button"
            onClick={() => onApplySuggestion(suggestion)}
            className="ui-btn ui-btn-tonal"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>Zastosuj czasy</span>
          </button>
        )}
      </div>

      {suggestion && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface px-4 py-2.5 text-sm">
          <span className="font-mono text-xs text-muted-foreground">{suggestion.usedJobs.join(', ')}</span>
          <span className="font-mono font-semibold text-primary tabular-nums">
            CNC {fmtMin(suggestion.cncMinLow)}–{fmtMin(suggestion.cncMinHigh)} · PROG {fmtMin(suggestion.progMin)} · Tp-z {fmtMin(suggestion.setupMin)}
          </span>
        </div>
      )}

      {matches.length === 0 ? (
        <p className="text-sm text-muted-foreground">Brak dopasowań</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {matches.slice(0, 4).map((m) => {
            const j = m.job
            const cncToShow = j.realCncMin ?? j.quotedCncMin
            const progToShow = j.realProgMin ?? j.quotedProgMin
            const isReal = j.timesSource === 'rzeczywiste'
            return (
              <div key={j.id} className="flex flex-col sm:flex-row gap-4 rounded-lg border border-border bg-card p-4">
                <div className="h-24 w-full sm:w-28 shrink-0 overflow-hidden rounded-md border border-border bg-white flex items-center justify-center p-1">
                  {j.previewUrl ? (
                    <img src={j.previewUrl} alt={j.title} className="h-full w-full object-contain" />
                  ) : (
                    <FileImage className="h-6 w-6 text-muted-foreground" />
                  )}
                </div>

                <div className="min-w-0 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">
                          <span className="font-mono text-primary">{j.article}</span> · {j.title}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {PART_CLASS_LABELS[j.partClass] || j.partClass} · {j.material} · {fmtKg(j.netMassKg)}
                        </p>
                      </div>
                      <span className="ui-badge border border-border bg-surface font-mono font-semibold tabular-nums">
                        {m.scorePct}%
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.reasons.slice(0, 3).map((r, i) => (
                        <span key={i} className="ui-badge bg-surface text-muted-foreground">
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                    <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                      <span
                        className={
                          isReal
                            ? 'inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400'
                            : 'inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400'
                        }
                      >
                        {isReal ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <Clock className="h-3.5 w-3.5 shrink-0" />}
                        <span>{isReal ? 'Hala' : 'Założenie'}</span>
                      </span>
                      <span>CNC {fmtMin(cncToShow)}</span>
                      <span>PROG {fmtMin(progToShow)}</span>
                      {j.quotedPricePln !== null && <span>{fmtPln(j.quotedPricePln)}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplySingleJob(m)}
                      className="ui-btn ui-btn-secondary h-7 px-3 text-xs"
                    >
                      Użyj
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
