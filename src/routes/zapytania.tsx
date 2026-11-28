import { createFileRoute, useRouter } from '@tanstack/react-router'
import { Mail, Megaphone, Send } from 'lucide-react'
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
  { id: 'do_akceptacji', label: 'Akceptacja' },
  { id: 'wyslane', label: 'Wysłane' },
  { id: 'wygrane', label: 'Wygrane' },
  { id: 'przegrane', label: 'Przegrane' },
]

const OUTCOMES = [
  { id: 'w_toku', label: 'W toku' },
  { id: 'cena_ok', label: 'Cena OK' },
  { id: 'za_dlugi_termin', label: 'Za długi termin' },
  { id: 'za_pozno', label: 'Za późno' },
  { id: 'za_drogo', label: 'Za drogo' },
]

const CATEGORY_LABELS: Record<string, string> = {
  zapytanie: 'Zapytanie',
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
    setTimeout(() => setToast(null), 3200)
  }

  function pickInquiry(inq: any) {
    setSelectedInqId(inq.id)
    setNoteDraft(inq.outcome_note || '')
    setOutcomeDraft(inq.outcome || 'w_toku')
  }

  async function moveStage(id: string, stage: string) {
    await updateInquiryStage({ data: { id, stage } })
    await router.invalidate()
    notify(stage === 'wygrane' ? `Utworzono zlecenie z ${id}` : `Zapisano etap`)
  }

  async function saveFollowupNote() {
    if (!selectedInq) return
    await updateInquiryStage({ data: { id: selectedInq.id, outcome: outcomeDraft, outcomeNote: noteDraft } })
    await router.invalidate()
    notify(`Zapisano ${selectedInq.id}`)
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
    notify(`${res.id} · ${CATEGORY_LABELS[res.category] || res.category}`)
  }

  const inactiveClients = data.clients.filter((c: any) => c.reactivation_status === 'do_reaktywacji')

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background shadow-md">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-medium tracking-[-0.02em] text-foreground">Zapytania</h1>
        <div className="inline-flex rounded-full bg-surface p-1 text-xs">
          {[
            { id: 'lejek', label: 'Lejek' },
            { id: 'poczta', label: 'Poczta' },
            { id: 'reaktywacja', label: `Kampanie (${inactiveClients.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={
                tab === t.id
                  ? 'rounded-full bg-primary-soft px-3.5 py-1.5 font-medium text-primary-soft-ink'
                  : 'rounded-full px-3.5 py-1.5 text-muted-foreground transition-colors hover:text-foreground'
              }
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'lejek' && (
        <div className="space-y-6">
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
            {STAGES.map((st) => {
              const items = data.inquiries.filter((i: any) => i.stage === st.id && i.category !== 'administracja')
              return (
                <div key={st.id} className="rounded-2xl bg-surface p-3 min-h-[170px]">
                  <div className="mb-2.5 flex items-center justify-between px-1">
                    <span className="text-xs font-medium text-foreground">{st.label}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">{items.length}</span>
                  </div>
                  <div className="space-y-2">
                    {items.map((inq: any) => (
                      <button
                        key={inq.id}
                        type="button"
                        onClick={() => pickInquiry(inq)}
                        className={
                          selectedInq?.id === inq.id
                            ? 'w-full rounded-xl bg-background p-3 text-left ring-2 ring-primary'
                            : 'w-full rounded-xl bg-background p-3 text-left ring-1 ring-border/70 transition-colors hover:bg-surface-high/60'
                        }
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono font-medium text-primary">
                            {inq.client_code || 'Nowy'}
                          </span>
                          <span className="text-muted-foreground">{CATEGORY_LABELS[inq.category] || inq.category}</span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-foreground">{inq.subject}</p>
                        {inq.followup_at && (
                          <p className="mt-1.5 font-mono text-[10px] text-muted-foreground">{inq.followup_at}</p>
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
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleNewEmail} className="lg:col-span-5 rounded-2xl bg-surface p-5 space-y-3.5">
            <h2 className="text-sm font-medium text-foreground">Nowa wiadomość</h2>
            <div>
              <label className="text-xs text-muted-foreground" htmlFor="mail-client">Klient</label>
              <input
                id="mail-client"
                placeholder="np. KTR-D"
                value={mailClient}
                onChange={(e) => setMailClient(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl bg-background px-3 font-mono text-xs ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground" htmlFor="mail-subj">Temat</label>
              <input
                id="mail-subj"
                value={mailSubject}
                onChange={(e) => setMailSubject(e.target.value)}
                placeholder="Zapytanie 30 szt. blaszka S355"
                className="mt-1 h-9 w-full rounded-xl bg-background px-3 text-xs ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground" htmlFor="mail-body">Treść</label>
              <textarea
                id="mail-body"
                rows={4}
                value={mailBody}
                onChange={(e) => setMailBody(e.target.value)}
                placeholder="Treść wiadomości"
                className="mt-1 w-full rounded-xl bg-background p-3 text-xs ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Dodaj</span>
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl bg-surface p-5">
            <h2 className="text-sm font-medium text-foreground">Skrzynka</h2>
            <div className="mt-3 divide-y divide-border/60 rounded-xl bg-background ring-1 ring-border/70">
              {data.inquiries.map((inq: any) => (
                <div key={inq.id} className="p-3.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-medium text-primary">
                      {inq.client_code || 'Nowy'}
                    </span>
                    <span className="rounded-full bg-surface-high px-2 py-0.5 text-[10px] text-muted-foreground">
                      {CATEGORY_LABELS[inq.category] || inq.category}
                    </span>
                    <span className="ml-auto font-mono text-[11px] text-muted-foreground">{inq.received_at}</span>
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
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="lg:col-span-5 rounded-2xl bg-surface p-5">
            <h2 className="text-sm font-medium text-foreground">Nieaktywni</h2>
            <div className="mt-3 space-y-2.5">
              {inactiveClients.map((cl: any) => (
                <div key={cl.code} className="rounded-xl bg-background p-3.5 text-xs ring-1 ring-border/70">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-medium text-primary">{cl.code}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">{cl.last_order_at}</span>
                  </div>
                  <p className="mt-1 font-medium text-foreground">{cl.segment}</p>
                  <p className="mt-0.5 text-muted-foreground">{cl.notes}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-7 space-y-4">
            {data.campaigns.map((camp: any) => (
              <div key={camp.id} className="rounded-2xl bg-surface p-5 space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Megaphone className="h-4 w-4 text-primary" />
                      <h3 className="text-sm font-medium text-foreground">{camp.name}</h3>
                    </div>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                      Wysłano {camp.sent_count} · Odpowiedzi {camp.reply_count} · {camp.last_sent_at || '—'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await launchReactivationCampaign({ data: { id: camp.id } })
                      await router.invalidate()
                      notify(`Wysłano ${camp.id}`)
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Wyślij</span>
                  </button>
                </div>
                <div className="rounded-xl bg-background p-3.5 text-xs space-y-1 ring-1 ring-border/70">
                  <p className="font-medium text-foreground">{camp.subject_template}</p>
                  <p className="text-muted-foreground">{camp.body_template}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {data.showcaseJobs
                    .filter((j: any) => camp.showcaseJobIds.includes(j.id))
                    .map((j: any) => (
                      <div key={j.id} className="flex items-center gap-2 rounded-xl bg-background p-1.5 pr-3 text-[11px] ring-1 ring-border/70">
                        {j.previewUrl && <img src={j.previewUrl} alt={j.title} className="h-9 w-12 rounded-lg bg-white object-contain" />}
                        <div>
                          <p className="font-mono font-medium text-foreground">{j.article}</p>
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
