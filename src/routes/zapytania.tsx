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
  const [stageFilter, setStageFilter] = useState<string>('wszystkie')

  const pipelineInquiries = data.inquiries.filter((i: any) => i.category !== 'administracja')
  const defaultInq = pipelineInquiries[0] || data.inquiries[0]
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
    notify(stage === 'wygrane' ? `Utworzono zlecenie z ${id}` : 'Zapisano etap')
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
  const visibleInquiries =
    stageFilter === 'wszystkie' ? pipelineInquiries : pipelineInquiries.filter((i: any) => i.stage === stageFilter)

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background shadow-md">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Zapytania</h1>
        <div className="inline-flex rounded-md border border-border bg-card p-1">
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
                  ? 'rounded px-3.5 py-1.5 text-sm font-semibold bg-primary-soft text-primary-soft-ink'
                  : 'rounded px-3.5 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground'
              }
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'lejek' && (
        <div className="space-y-4">
          {/* Stage Filter Strip — replaces squished 6-column mini-cards */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStageFilter('wszystkie')}
              className={
                stageFilter === 'wszystkie'
                  ? 'ui-btn ui-btn-tonal h-8 px-3 text-xs font-semibold'
                  : 'ui-btn ui-btn-secondary h-8 px-3 text-xs'
              }
            >
              <span>Wszystkie</span>
              <span className="font-mono">{pipelineInquiries.length}</span>
            </button>
            {STAGES.map((st) => {
              const count = pipelineInquiries.filter((i: any) => i.stage === st.id).length
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStageFilter(st.id)}
                  className={
                    stageFilter === st.id
                      ? 'ui-btn ui-btn-tonal h-8 px-3 text-xs font-semibold'
                      : 'ui-btn ui-btn-secondary h-8 px-3 text-xs'
                  }
                >
                  <span>{st.label}</span>
                  <span className="font-mono text-muted-foreground">{count}</span>
                </button>
              )
            })}
          </div>

          {/* Responsive Master-Detail Split — full inquiry titles, zero truncation */}
          <div className="grid gap-6 xl:grid-cols-12">
            <div className="xl:col-span-5 ui-panel divide-y divide-border overflow-hidden self-start">
              {visibleInquiries.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">Brak zapytań w tym etapie</p>
              ) : (
                visibleInquiries.map((inq: any) => {
                  const active = selectedInq?.id === inq.id
                  const stLabel = STAGES.find((s) => s.id === inq.stage)?.label || inq.stage
                  return (
                    <button
                      key={inq.id}
                      type="button"
                      onClick={() => pickInquiry(inq)}
                      className={
                        active
                          ? 'w-full bg-primary-soft/45 px-4 py-3.5 text-left border-l-2 border-l-primary'
                          : 'w-full px-4 py-3.5 text-left transition-colors hover:bg-surface'
                      }
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-primary">
                            {inq.client_code || 'Nowy'}
                          </span>
                          <span className="ui-badge bg-surface text-muted-foreground">
                            {CATEGORY_LABELS[inq.category] || inq.category}
                          </span>
                        </div>
                        <span className="ui-badge border border-border bg-card text-foreground">
                          {stLabel}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-foreground">{inq.subject}</p>
                      {inq.followup_at && (
                        <p className="mt-1 font-mono text-xs text-muted-foreground">Kontakt: {inq.followup_at}</p>
                      )}
                    </button>
                  )
                })
              )}
            </div>

            <div className="xl:col-span-7">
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
          </div>
        </div>
      )}

      {tab === 'poczta' && (
        <div className="grid gap-6 xl:grid-cols-12">
          <form onSubmit={handleNewEmail} className="xl:col-span-5 ui-panel p-5 space-y-4 self-start">
            <h2 className="text-[15px] font-semibold text-foreground">Nowa wiadomość</h2>
            <div>
              <label className="block text-xs font-medium text-muted-foreground" htmlFor="mail-client">Klient</label>
              <input
                id="mail-client"
                placeholder="np. KTR-D"
                value={mailClient}
                onChange={(e) => setMailClient(e.target.value)}
                className="ui-input mt-1 w-full font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground" htmlFor="mail-subj">Temat</label>
              <input
                id="mail-subj"
                value={mailSubject}
                onChange={(e) => setMailSubject(e.target.value)}
                placeholder="Zapytanie 30 szt. blaszka S355"
                className="ui-input mt-1 w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground" htmlFor="mail-body">Treść</label>
              <textarea
                id="mail-body"
                rows={4}
                value={mailBody}
                onChange={(e) => setMailBody(e.target.value)}
                placeholder="Treść wiadomości"
                className="mt-1 w-full rounded-md border border-input bg-card p-3 text-sm focus:outline-2 focus:outline-ring"
              />
            </div>
            <button type="submit" className="ui-btn ui-btn-primary">
              <Mail className="h-4 w-4 shrink-0" />
              <span>Dodaj</span>
            </button>
          </form>

          <div className="xl:col-span-7 ui-panel overflow-hidden">
            <div className="border-b border-border px-5 py-3.5">
              <h2 className="text-[15px] font-semibold text-foreground">Skrzynka</h2>
            </div>
            <div className="divide-y divide-border">
              {data.inquiries.map((inq: any) => (
                <div key={inq.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary">
                        {inq.client_code || 'Nowy'}
                      </span>
                      <span className="ui-badge bg-surface text-muted-foreground">
                        {CATEGORY_LABELS[inq.category] || inq.category}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground">{inq.received_at}</span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-foreground">{inq.subject}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{inq.body_summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'reaktywacja' && (
        <div className="grid gap-6 xl:grid-cols-12">
          <section className="xl:col-span-5 ui-panel overflow-hidden self-start">
            <div className="border-b border-border px-5 py-3.5">
              <h2 className="text-[15px] font-semibold text-foreground">Nieaktywni</h2>
            </div>
            <div className="divide-y divide-border">
              {inactiveClients.map((cl: any) => (
                <div key={cl.code} className="px-5 py-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-semibold text-primary">{cl.code}</span>
                    <span className="font-mono text-xs text-muted-foreground">{cl.last_order_at}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-foreground">{cl.segment}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{cl.notes}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="xl:col-span-7 space-y-4">
            {data.campaigns.map((camp: any) => (
              <div key={camp.id} className="ui-panel p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Megaphone className="h-4 w-4 shrink-0 text-primary" />
                      <h3 className="text-[15px] font-semibold text-foreground">{camp.name}</h3>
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
                    className="ui-btn ui-btn-primary"
                  >
                    <Send className="h-4 w-4 shrink-0" />
                    <span>Wyślij</span>
                  </button>
                </div>
                <div className="rounded-md border border-border bg-surface p-3.5 space-y-1">
                  <p className="text-sm font-medium text-foreground">{camp.subject_template}</p>
                  <p className="text-sm text-muted-foreground">{camp.body_template}</p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {data.showcaseJobs
                    .filter((j: any) => camp.showcaseJobIds.includes(j.id))
                    .map((j: any) => (
                      <div key={j.id} className="flex items-center gap-2.5 rounded-md border border-border bg-card p-2 pr-3">
                        {j.previewUrl && <img src={j.previewUrl} alt={j.title} className="h-10 w-14 rounded bg-white object-contain" />}
                        <div>
                          <p className="font-mono text-xs font-semibold text-foreground">{j.article}</p>
                          <p className="text-xs text-muted-foreground">{j.title}</p>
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
