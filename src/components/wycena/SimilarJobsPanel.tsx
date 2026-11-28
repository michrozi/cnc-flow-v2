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
    <section className="rounded-2xl bg-surface p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-foreground">Podobne</h2>
        {suggestion && (
          <button
            type="button"
            onClick={() => onApplySuggestion(suggestion)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary-soft px-3.5 text-xs font-medium text-primary-soft-ink transition-colors hover:opacity-85"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Zastosuj czasy</span>
          </button>
        )}
      </div>

      {suggestion && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-background px-4 py-2.5 text-xs">
          <span className="font-mono text-muted-foreground">{suggestion.usedJobs.join(', ')}</span>
          <span className="font-mono font-medium text-primary tabular-nums">
            CNC {fmtMin(suggestion.cncMinLow)}–{fmtMin(suggestion.cncMinHigh)} · PROG {fmtMin(suggestion.progMin)} · Tp-z {fmtMin(suggestion.setupMin)}
          </span>
        </div>
      )}

      {matches.length === 0 ? (
        <p className="text-xs text-muted-foreground">Brak dopasowań</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {matches.slice(0, 4).map((m) => {
            const j = m.job
            const cncToShow = j.realCncMin ?? j.quotedCncMin
            const progToShow = j.realProgMin ?? j.quotedProgMin
            const isReal = j.timesSource === 'rzeczywiste'
            return (
              <div key={j.id} className="flex gap-3 rounded-xl bg-background p-3.5 ring-1 ring-border/70">
                <div className="h-18 w-22 shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-border/60 flex items-center justify-center">
                  {j.previewUrl ? (
                    <img src={j.previewUrl} alt={j.title} className="h-full w-full object-contain" />
                  ) : (
                    <FileImage className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-foreground">
                        <span className="font-mono text-primary">{j.article}</span> {j.title}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {PART_CLASS_LABELS[j.partClass] || j.partClass} · {j.material} · {fmtKg(j.netMassKg)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-surface-high px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums">
                      {m.scorePct}%
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1">
                    {m.reasons.slice(0, 3).map((r, i) => (
                      <span key={i} className="rounded-full bg-surface px-2 py-0.5 text-[10px] text-muted-foreground">
                        {r}
                      </span>
                    ))}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                    <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                      <span className={isReal ? 'inline-flex items-center gap-1 text-[#146C2E] dark:text-emerald-400' : 'inline-flex items-center gap-1 text-[#B06000] dark:text-amber-400'}>
                        {isReal ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                        {isReal ? 'Hala' : 'Założenie'}
                      </span>
                      <span>CNC {fmtMin(cncToShow)}</span>
                      <span>PROG {fmtMin(progToShow)}</span>
                      {j.quotedPricePln !== null && <span>{fmtPln(j.quotedPricePln)}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplySingleJob(m)}
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary-soft/60"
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
