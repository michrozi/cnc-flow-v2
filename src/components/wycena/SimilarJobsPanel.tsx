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
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Podobne realizacje z bazy wiedzy
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Porównanie klasy detalu, gatunku stali, gabarytu, masy i cech obróbczych wraz z wynikami po produkcji.
          </p>
        </div>
        {suggestion && (
          <button
            type="button"
            onClick={() => onApplySuggestion(suggestion)}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Wstaw sugerowane czasy</span>
          </button>
        )}
      </div>

      {suggestion && (
        <div className="mt-3 rounded-md border border-primary/30 bg-primary/5 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">{suggestion.basisLabel}</span>
            <span className="font-mono text-xs text-primary tabular-nums">
              CNC: {fmtMin(suggestion.cncMinLow)} – {fmtMin(suggestion.cncMinHigh)} (śr. {fmtMin(suggestion.cncMinMid)}) · PROG: {fmtMin(suggestion.progMin)} · Tp-z: {fmtMin(suggestion.setupMin)}
            </span>
          </div>
          {suggestion.usedJobs.length > 0 && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              Indeksy bazowe: <span className="font-mono text-foreground">{suggestion.usedJobs.join(', ')}</span>
            </p>
          )}
        </div>
      )}

      {matches.length === 0 ? (
        <p className="mt-4 text-xs text-muted-foreground">
          Brak podobnych rekordów w bazie realizacji dla tego typu detalu.
        </p>
      ) : (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {matches.slice(0, 4).map((m) => {
            const j = m.job
            const cncToShow = j.realCncMin ?? j.quotedCncMin
            const progToShow = j.realProgMin ?? j.quotedProgMin
            const isReal = j.timesSource === 'rzeczywiste'
            return (
              <div
                key={j.id}
                className="flex gap-3 rounded-md border border-border bg-background p-3"
              >
                <div className="h-20 w-24 shrink-0 overflow-hidden rounded border border-border bg-muted flex items-center justify-center">
                  {j.previewUrl ? (
                    <img
                      src={j.previewUrl}
                      alt={j.title}
                      className="h-full w-full object-contain bg-white"
                    />
                  ) : (
                    <FileImage className="h-6 w-6 text-muted-foreground" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">
                        <span className="font-mono text-primary">{j.article}</span> · {j.title}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {PART_CLASS_LABELS[j.partClass] || j.partClass} · {j.material} · {fmtKg(j.netMassKg)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded border border-border bg-card px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums">
                      {m.scorePct}%
                    </span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {m.reasons.slice(0, 3).map((r, i) => (
                      <span
                        key={i}
                        className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
                      >
                        {r}
                      </span>
                    ))}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                    <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                      <span
                        className={
                          isReal
                            ? 'inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400'
                            : 'inline-flex items-center gap-1 text-amber-700 dark:text-amber-400'
                        }
                      >
                        {isReal ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                        {isReal ? 'Hala' : 'Założenie'}
                      </span>
                      <span>CNC: {fmtMin(cncToShow)}</span>
                      <span>PROG: {fmtMin(progToShow)}</span>
                      {j.quotedPricePln !== null && <span>{fmtPln(j.quotedPricePln)}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplySingleJob(m)}
                      className="rounded border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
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
