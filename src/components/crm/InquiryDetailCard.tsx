import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'

interface InquiryDetailCardProps {
  inquiry: any
  stages: Array<{ id: string; label: string }>
  outcomes: Array<{ id: string; label: string }>
  outcomeDraft: string
  setOutcomeDraft: (v: string) => void
  noteDraft: string
  setNoteDraft: (v: string) => void
  onMoveStage: (id: string, stage: string) => void
  onSaveNote: () => void
}

export function InquiryDetailCard({
  inquiry,
  stages,
  outcomes,
  outcomeDraft,
  setOutcomeDraft,
  noteDraft,
  setNoteDraft,
  onMoveStage,
  onSaveNote,
}: InquiryDetailCardProps) {
  return (
    <section className="rounded-2xl bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <span className="text-primary font-medium">{inquiry.id}</span>
            <span>{inquiry.client_code || 'Nowy klient'}</span>
            {inquiry.ghl_opportunity_id && <span>{inquiry.ghl_opportunity_id}</span>}
          </div>
          <h2 className="mt-1 text-base font-medium text-foreground">{inquiry.subject}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{inquiry.body_summary}</p>
        </div>
        <div>
          {inquiry.quote_id ? (
            <Link
              to="/wycena/$id"
              params={{ id: inquiry.quote_id }}
              className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground transition-colors hover:opacity-90"
            >
              Otwórz {inquiry.quote_id}
            </Link>
          ) : (
            <Link
              to="/wycena"
              className="inline-flex h-9 items-center rounded-full bg-background px-4 text-xs font-medium text-foreground ring-1 ring-border transition-colors hover:bg-surface-high"
            >
              Nowa wycena
            </Link>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-5 border-t border-border/60 pt-4 md:grid-cols-12">
        <div className="md:col-span-4 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Etap</p>
          <div className="flex flex-wrap gap-1.5">
            {stages.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onMoveStage(inquiry.id, st.id)}
                className={
                  inquiry.stage === st.id
                    ? 'h-8 rounded-full bg-primary-soft px-3 text-xs font-medium text-primary-soft-ink'
                    : 'h-8 rounded-full bg-background px-3 text-xs text-muted-foreground ring-1 ring-border/70 transition-colors hover:bg-surface-high hover:text-foreground'
                }
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-8 space-y-2.5">
          <p className="text-xs font-medium text-muted-foreground">Wynik</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              value={outcomeDraft}
              onChange={(e) => setOutcomeDraft(e.target.value)}
              className="h-9 rounded-xl bg-background px-3 text-xs ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {outcomes.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Notatka"
              className="h-9 rounded-xl bg-background px-3 text-xs ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <button
            type="button"
            onClick={onSaveNote}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-background px-3.5 text-xs font-medium text-foreground ring-1 ring-border transition-colors hover:bg-surface-high"
          >
            <Check className="h-3.5 w-3.5 text-primary" />
            <span>Zapisz</span>
          </button>
        </div>
      </div>
    </section>
  )
}
