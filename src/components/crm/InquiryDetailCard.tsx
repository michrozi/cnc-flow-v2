import { Link } from '@tanstack/react-router'
import { CheckCircle2 } from 'lucide-react'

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
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-primary">
            {inquiry.id} · {inquiry.client_code || 'Nowy klient – przypisz z CRM'} ·{' '}
            {inquiry.ghl_opportunity_id || 'Synchronizacja GHL'}
          </p>
          <h2 className="mt-0.5 text-base font-semibold text-foreground">{inquiry.subject}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{inquiry.body_summary}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {inquiry.quote_id ? (
            <Link
              to="/wycena/$id"
              params={{ id: inquiry.quote_id }}
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
            >
              Otwórz kosztorys {inquiry.quote_id}
            </Link>
          ) : (
            <Link
              to="/wycena"
              className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
            >
              Utwórz kosztorys z rysunku
            </Link>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 border-t border-border pt-4 md:grid-cols-12">
        <div className="md:col-span-4 space-y-2">
          <p className="text-xs font-semibold text-foreground">Zmień etap w lejku</p>
          <div className="flex flex-wrap gap-1.5">
            {stages.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onMoveStage(inquiry.id, st.id)}
                className={
                  inquiry.stage === st.id
                    ? 'rounded bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground'
                    : 'rounded border border-border bg-background px-2.5 py-1 text-xs text-foreground hover:bg-muted'
                }
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-8 space-y-2">
          <p className="text-xs font-semibold text-foreground">Informacja zwrotna po wysłaniu oferty</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              value={outcomeDraft}
              onChange={(e) => setOutcomeDraft(e.target.value)}
              className="rounded border border-input bg-background px-2.5 py-1.5 text-xs"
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
              placeholder="Notatka po rozmowie z klientem..."
              className="rounded border border-input bg-background px-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={onSaveNote}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
            <span>Zapisz notatkę handlową</span>
          </button>
        </div>
      </div>
    </section>
  )
}
