import { createFileRoute, useRouter } from '@tanstack/react-router'
import { Mail, Megaphone, Plus, Send } from 'lucide-react'
import { useState } from 'react'
import { InquiryDetailCard } from '#/components/crm/InquiryDetailCard'
import {
  createSegmentedInquiry,
  fetchCrmWorkspace,
  launchReactivationCampaign,
  updateInquiryStage,
} from '#/server/arsFunctions'

export const Route = createFileRoute('/zapytania')({
  loader: () => fetchCrmWorkspace(),
  component: ZapytaniaCrmPage,
})

const STAGES = [
  { id: 'nowe', label: 'Nowe' },
  { id: 'wycena', label: 'Wycena' },
  { id: 'do_akceptacji', label: 'Do akceptacji' },
  { id: 'wyslane', label: 'Wysłane' },
  { id: 'wygrane', label: 'Wygrane' },
  { id: 'przegrane', label: 'Przegrane' },
]

const OUTCOMES = [
  { id: 'w_toku', label: 'W toku' },
  { id: 'cena_ok', label: 'Cena OK – czekamy na zamówienie' },
  { id: 'za_dlugi_termin', label: 'Za długi termin realizacji' },
  { id: 'za_pozno', label: 'Za późno złożona oferta' },
  { id: 'za_drogo', label: 'Za wysoka cena' },
]

const CATEGORY_LABELS: Record<string, string> = {
  zapytanie: 'Zapytanie ofertowe',
  domowienie: 'Domówienie',
  reklamacja: 'Reklamacja',
  administracja: 'Administracja',
}

function ZapytaniaCrmPage() {
  const data = Route.useLoaderData()
  const router = useRouter()
  const [tab, setTab] = useState<'lejek' | 'poczta' | 'reaktywacja'>('lejek')
  const defaultInq = data.inquiries.find((i: any) => i.category !== 'administracja') || data.inquiries[0]
  const [selectedInqId, setSelectedInqId] = useState<string>(defaultInq?.id || '')
  const [mailClient, setMailClient] = useState('')
  const [mailSubject, setMailSubject] = useState('')
  const [mailBody, setMailBody] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  const selectedInq = data.inquiries.find((i: any) => i.id === selectedInqId) || defaultInq
  const [noteDraft, setNoteDraft] = useState<string>(selectedInq?.outcome_note || '')
  const [outcomeDraft, setOutcomeDraft] = useState<string>(selectedInq?.outcome || 'w_toku')

  function notify(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  function pickInquiry(inq: any) {
    setSelectedInqId(inq.id)
    setNoteDraft(inq.outcome_note || '')
    setOutcomeDraft(inq.outcome || 'w_toku')
  }

  async function moveStage(id: string, stage: string) {
    await updateInquiryStage({ data: { id, stage } })
    await router.invalidate()
    notify(stage === 'wygrane' ? `Utworzono zlecenie produkcyjne z ${id}.` : `Zmieniono etap ${id}.`)
  }

  async function saveFollowupNote() {
    if (!selectedInq) return
    await updateInquiryStage({ data: { id: selectedInq.id, outcome: outcomeDraft, outcomeNote: noteDraft } })
    await router.invalidate()
    notify(`Zapisano notatkę dla ${selectedInq.id}.`)
  }

  async function handleNewEmail(e: React.FormEvent) {
    e.preventDefault()
    if (!mailSubject.trim()) return
    const res = await createSegmentedInquiry({
      data: { clientCode: mailClient.trim(), subject: mailSubject, body: mailBody },
    })
    setMailSubject('')
    setMailBody('')
    await router.invalidate()
    notify(`Dodano ${res.id} – ${CATEGORY_LABELS[res.category] || res.category}.`)
  }

  const inactiveClients = data.clients.filter((c: any) => c.reactivation_status === 'do_reaktywacji')

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-md border border-emerald-500/40 bg-card px-4 py-2.5 text-xs font-medium text-foreground shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Zapytania, CRM i reaktywacja klientów</h1>
          <p className="text-xs text-muted-foreground">
            Synchronizacja z GoHighLevel · automatyczna segmentacja maili · follow-up i powody wygranych lub przegranych · kampanie reaktywacyjne
          </p>
        </div>

        <div className="inline-flex rounded-md border border-border bg-card p-0.5 text-xs">
          {[
            { id: 'lejek', label: 'Lejek ofertowy' },
            { id: 'poczta', label: 'Skrzynka i segmentacja' },
            { id: 'reaktywacja', label: `Reaktywacja · ${inactiveClients.length}` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={
                tab === t.id
                  ? 'rounded px-3 py-1.5 font-semibold bg-primary text-primary-foreground'
                  : 'rounded px-3 py-1.5 text-muted-foreground hover:text-foreground'
              }
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'lejek' && (
        <div className="space-y-5">
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
            {STAGES.map((st) => {
              const items = data.inquiries.filter((i: any) => i.stage === st.id && i.category !== 'administracja')
              return (
                <div key={st.id} className="rounded-lg border border-border bg-muted/30 p-2.5">
                  <div className="flex items-center justify-between px-1 pb-2">
                    <span className="text-xs font-semibold text-foreground">{st.label}</span>
                    <span className="rounded bg-card px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                      {items.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {items.map((inq: any) => (
                      <button
                        key={inq.id}
                        type="button"
                        onClick={() => pickInquiry(inq)}
                        className={
                          selectedInq?.id === inq.id
                            ? 'w-full rounded-md border border-primary bg-card p-2.5 text-left'
                            : 'w-full rounded-md border border-border bg-card p-2.5 text-left transition-colors hover:bg-muted/50'
                        }
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono font-semibold text-primary">
                            {inq.client_code || 'Nowy klient'}
                          </span>
                          <span className="text-muted-foreground">{CATEGORY_LABELS[inq.category] || inq.category}</span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs font-medium text-foreground">{inq.subject}</p>
                        {inq.followup_at && (
                          <p className="mt-1.5 font-mono text-[10px] text-muted-foreground">Follow-up: {inq.followup_at}</p>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>

          {selectedInq && (
            <InquiryDetailCard
              inquiry={selectedInq}
              stages={STAGES}
              outcomes={OUTCOMES}
              outcomeDraft={outcomeDraft}
              setOutcomeDraft={setOutcomeDraft}
              noteDraft={noteDraft}
              setNoteDraft={setNoteDraft}
              onMoveStage={moveStage}
              onSaveNote={saveFollowupNote}
            />
          )}
        </div>
      )}

      {tab === 'poczta' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <form onSubmit={handleNewEmail} className="lg:col-span-5 rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">Rejestracja i automatyczna segmentacja maila</h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Wiadomości z oferty@arspolska.com lub webhooka GHL trafiają do kategorii: Zapytanie ofertowe, Domówienie, Reklamacja albo Administracja.
            </p>
            <div>
              <label className="text-xs text-muted-foreground" htmlFor="mail-client">Klient z CRM</label>
              <input
                id="mail-client"
                placeholder="Przypisz kod klienta np. KTR-D"
                value={mailClient}
                onChange={(e) => setMailClient(e.target.value)}
                className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground" htmlFor="mail-subj">Temat wiadomości</label>
              <input
                id="mail-subj"
                value={mailSubject}
                onChange={(e) => setMailSubject(e.target.value)}
                placeholder="Zapytanie o wycenę 30 szt. blaszki S355"
                className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground" htmlFor="mail-body">Treść zapytania</label>
              <textarea
                id="mail-body"
                rows={4}
                value={mailBody}
                onChange={(e) => setMailBody(e.target.value)}
                placeholder="Wklej treść wiadomości od klienta..."
                className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Sklasyfikuj i dodaj do skrzynki</span>
            </button>
          </form>

          <div className="lg:col-span-7 rounded-lg border border-border bg-card p-4">
            <h2 className="text-sm font-semibold text-foreground">Ostatnie wiadomości w skrzynce</h2>
            <div className="mt-3 divide-y divide-border rounded-md border border-border">
              {data.inquiries.map((inq: any) => (
                <div key={inq.id} className="p-3 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-primary">
                      {inq.client_code || 'Nowy klient – przypisz z CRM'}
                    </span>
                    <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                      {CATEGORY_LABELS[inq.category] || inq.category}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">{inq.received_at}</span>
                  </div>
                  <p className="mt-1 font-medium text-foreground">{inq.subject}</p>
                  <p className="mt-0.5 text-muted-foreground">{inq.body_summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'reaktywacja' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="lg:col-span-5 rounded-lg border border-border bg-card p-4">
            <h2 className="text-sm font-semibold text-foreground">Klienci nieaktywni do reaktywacji</h2>
            <div className="mt-3 space-y-2">
              {inactiveClients.map((cl: any) => (
                <div key={cl.code} className="rounded-md border border-border bg-background p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-primary">{cl.code}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">Ostatnie zam.: {cl.last_order_at}</span>
                  </div>
                  <p className="mt-1 font-medium text-foreground">{cl.segment}</p>
                  <p className="mt-0.5 text-muted-foreground">{cl.notes}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-7 space-y-3">
            {data.campaigns.map((camp: any) => (
              <div key={camp.id} className="rounded-lg border border-border bg-card p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Megaphone className="h-4 w-4 text-primary" />
                      <h3 className="text-sm font-semibold text-foreground">{camp.name}</h3>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Wysłano: <strong className="font-mono text-foreground">{camp.sent_count}</strong> · Odpowiedzi:{' '}
                      <strong className="font-mono text-foreground">{camp.reply_count}</strong> · Ostatnio: {camp.last_sent_at || '—'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await launchReactivationCampaign({ data: { id: camp.id } })
                      await router.invalidate()
                      notify(`Wysłano kampanię ${camp.id}.`)
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Wyślij przypomnienie GHL</span>
                  </button>
                </div>
                <div className="rounded border border-border bg-background p-3 text-xs space-y-1">
                  <p className="font-semibold text-foreground">Temat: {camp.subject_template}</p>
                  <p className="text-muted-foreground">{camp.body_template}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {data.showcaseJobs
                    .filter((j: any) => camp.showcaseJobIds.includes(j.id))
                    .map((j: any) => (
                      <div key={j.id} className="flex items-center gap-2 rounded border border-border bg-muted/40 p-1.5 pr-2.5 text-[11px]">
                        {j.previewUrl && <img src={j.previewUrl} alt={j.title} className="h-9 w-12 rounded bg-white object-contain" />}
                        <div>
                          <p className="font-mono font-semibold text-foreground">{j.article}</p>
                          <p className="text-muted-foreground">{j.title}</p>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  )
}
