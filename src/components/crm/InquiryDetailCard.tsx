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
    <section className="ui-panel p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
            <span className="font-semibold text-primary">{inquiry.id}</span>
            <span>·</span>
            <span className="font-medium text-foreground">{inquiry.client_code || 'Nowy klient'}</span>
            {inquiry.ghl_opportunity_id && (
              <>
                <span>·</span>
                <span>{inquiry.ghl_opportunity_id}</span>
              </>
            )}
          </div>
          <h2 className="mt-1.5 text-base font-semibold text-foreground">{inquiry.subject}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{inquiry.body_summary}</p>
        </div>
        <div className="shrink-0">
          {inquiry.quote_id ? (
            <Link
              to="/wycena/$id"
              params={{ id: inquiry.quote_id }}
              className="ui-btn ui-btn-primary"
            >
              Otwórz {inquiry.quote_id}
            </Link>
          ) : (
            <Link to="/wycena" className="ui-btn ui-btn-secondary">
              Nowa wycena
            </Link>
          )}
        </div>
      </div>

      <div className="space-y-2 border-t border-border pt-4">
        <label className="block text-xs font-medium text-muted-foreground">Etap</label>
        <div className="flex flex-wrap gap-1.5">
          {stages.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onMoveStage(inquiry.id, st.id)}
              className={
                inquiry.stage === st.id
                  ? 'ui-btn ui-btn-tonal h-8 px-3 text-xs font-semibold'
                  : 'ui-btn ui-btn-secondary h-8 px-3 text-xs'
              }
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 border-t border-border pt-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="inq-outcome" className="block text-xs font-medium text-muted-foreground">Wynik</label>
            <select
              id="inq-outcome"
              value={outcomeDraft}
              onChange={(e) => setOutcomeDraft(e.target.value)}
              className="ui-select mt-1 w-full"
            >
              {outcomes.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button type="button" onClick={onSaveNote} className="ui-btn ui-btn-secondary w-full sm:w-auto">
              <Check className="h-4 w-4 shrink-0 text-primary" />
              <span>Zapisz notatkę</span>
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="inq-note" className="block text-xs font-medium text-muted-foreground">Notatka</label>
          <textarea
            id="inq-note"
            rows={2}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Notatka handlowa..."
            className="mt-1 w-full rounded-md border border-input bg-card p-3 text-sm text-foreground focus:outline-2 focus:outline-ring"
          />
        </div>
      </div>
    </section>
  )
}
