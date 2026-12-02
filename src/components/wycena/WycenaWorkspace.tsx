import { useNavigate } from '@tanstack/react-router'
import { Check, Send } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { DrawingSpecPanel } from '#/components/wycena/DrawingSpecPanel'
import { KartaMaterialowa } from '#/components/wycena/KartaMaterialowa'
import { SimilarJobsPanel } from '#/components/wycena/SimilarJobsPanel'
import { UploadPanel } from '#/components/wycena/UploadPanel'
import { fmtPl } from '#/lib/format'
import { computeKartaTiers } from '#/lib/pricing'
import type { EstimateSuggestion, ExplainedMatch, PricingConvention, RoutingOp } from '#/lib/pricing'
import { extractAndCreateQuote, saveQuoteState } from '#/server/arsFunctions'
import type { fetchQuoteWorkspace } from '#/server/arsFunctions'

export function WycenaWorkspace({ data }: { data: Awaited<ReturnType<typeof fetchQuoteWorkspace>> }) {
  const navigate = useNavigate()

  const [clientCode, setClientCode] = useState<string>(data.part?.clientCode || '')
  const [partClass, setPartClass] = useState<string>(data.part?.partClass || '')
  const [material, setMaterial] = useState<string>(data.part?.material || '')
  const [freeIssue, setFreeIssue] = useState<boolean>(Boolean(data.part?.blank?.free_issue))
  const [netKg, setNetKg] = useState<number | null>(data.part?.netKg ?? null)
  const [grossKg, setGrossKg] = useState<number | null>(data.part?.grossKg ?? data.part?.netKg ?? null)
  const [blankSummary, setBlankSummary] = useState<string>(data.part?.blank?.summary || '')

  const [routing, setRouting] = useState<RoutingOp[]>(data.quote?.routing || [])
  const [programmingMin, setProgrammingMin] = useState<number>(data.quote?.programmingMin ?? 45)
  const [repeatOrder, setRepeatOrder] = useState<boolean>(Boolean(data.quote?.repeatOrder))
  const [matRatePlnKg, setMatRatePlnKg] = useState<number>(Number(data.quote?.karta?.matRatePlnKg ?? 8.5))
  const [cuttingPerPcPln, setCuttingPerPcPln] = useState<number>(Number(data.quote?.karta?.cuttingPerPcPln ?? 0))
  const [coopPerPcPln, setCoopPerPcPln] = useState<number>(Number(data.quote?.karta?.coopPerPcPln ?? 0))
  const [coopLabel, setCoopLabel] = useState<string>(String(data.quote?.karta?.coopLabel || ''))
  const [assemblyMin, setAssemblyMin] = useState<number>(Number(data.quote?.karta?.assemblyMin ?? 0))
  const [toolsPerPcPln, setToolsPerPcPln] = useState<number>(Number(data.quote?.karta?.toolsPerPcPln ?? 1.5))
  const [otherPerBatchPln, setOtherPerBatchPln] = useState<number>(Number(data.quote?.karta?.otherPerBatchPln ?? 0))
  const [convention, setConvention] = useState<PricingConvention | null>(data.quote?.convention ?? null)
  const [selectedQty, setSelectedQty] = useState<number>(data.quote?.selectedQty ?? 10)
  const [leadDays, setLeadDays] = useState<number>(data.quote?.leadDays ?? data.rccpLeadDays)
  const [warrantyTerms, setWarrantyTerms] = useState<string>(data.quote?.warrantyTerms || '12 mies.')
  const [paymentTerms, setPaymentTerms] = useState<string>(data.quote?.paymentTerms || '30 dni')
  const [quoteStatus, setQuoteStatus] = useState<string>(data.quote?.status || 'robocza')
  const [zoomOpen, setZoomOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!data.part || !data.quote) return
    setClientCode(data.part.clientCode || '')
    setPartClass(data.part.partClass || '')
    setMaterial(data.part.material || '')
    setFreeIssue(Boolean(data.part.blank?.free_issue))
    setNetKg(data.part.netKg ?? null)
    setGrossKg(data.part.grossKg ?? data.part.netKg ?? null)
    setBlankSummary(data.part.blank?.summary || '')
    setRouting(data.quote.routing || [])
    setProgrammingMin(data.quote.programmingMin)
    setRepeatOrder(data.quote.repeatOrder)
    setMatRatePlnKg(Number(data.quote.karta?.matRatePlnKg ?? 8.5))
    setCuttingPerPcPln(Number(data.quote.karta?.cuttingPerPcPln ?? 0))
    setCoopPerPcPln(Number(data.quote.karta?.coopPerPcPln ?? 0))
    setCoopLabel(String(data.quote.karta?.coopLabel || ''))
    setAssemblyMin(Number(data.quote.karta?.assemblyMin ?? 0))
    setToolsPerPcPln(Number(data.quote.karta?.toolsPerPcPln ?? 1.5))
    setOtherPerBatchPln(Number(data.quote.karta?.otherPerBatchPln ?? 0))
    setConvention(data.quote.convention)
    setSelectedQty(data.quote.selectedQty)
    setLeadDays(data.quote.leadDays)
    setWarrantyTerms(data.quote.warrantyTerms)
    setPaymentTerms(data.quote.paymentTerms)
    setQuoteStatus(data.quote.status)
  }, [data.quote?.id, data.part?.id])

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 3200)
  }

  const tierRows = useMemo(() => {
    if (!convention) return []
    return computeKartaTiers(
      {
        programmingMin,
        repeatOrder,
        operations: routing,
        blank: {
          form: freeIssue ? 'materiał powierzony' : data.part?.blank?.form || 'półfabrykat',
          freeIssue,
          netMassKg: netKg ?? 0,
          grossMassKg: grossKg ?? 0,
          matRatePlnKg,
          summary: blankSummary,
        },
        cuttingPerPcPln,
        coopPerPcPln,
        coopLabel,
        assemblyMin,
        assemblyRatePlnH: 140,
        toolsPerPcPln,
        otherPerBatchPln,
        convention,
      },
      data.quote?.tiers || [1, 5, 10, 20, 50],
    )
  }, [
    programmingMin, repeatOrder, routing, freeIssue, netKg, grossKg, matRatePlnKg, blankSummary,
    cuttingPerPcPln, coopPerPcPln, coopLabel, assemblyMin, toolsPerPcPln, otherPerBatchPln, convention, data.quote?.tiers,
  ])

  async function handlePersist(nextStatus?: string) {
    if (!data.quote || !data.part || !convention) return
    await saveQuoteState({
      data: {
        quoteId: data.quote.id,
        partId: data.part.id,
        clientCode,
        partClass,
        material: material || null,
        blank: { ...(data.part.blank || {}), free_issue: freeIssue, summary: blankSummary, gross_mass_kg: grossKg },
        netKg,
        grossKg,
        programmingMin,
        repeatOrder,
        routing,
        karta: { cuttingPerPcPln, coopPerPcPln, coopLabel, assemblyMin, assemblyRatePlnH: 140, toolsPerPcPln, otherPerBatchPln, matRatePlnKg },
        tiers: data.quote.tiers,
        selectedQty,
        convention,
        leadDays,
        warrantyTerms,
        paymentTerms,
        status: nextStatus,
        approvedBy: nextStatus === 'wyslana' ? 'TECH-01' : undefined,
      },
    })
    if (nextStatus) setQuoteStatus(nextStatus)
    showToast(nextStatus === 'wyslana' ? `Wysłano ${data.quote.id}` : `Zapisano ${data.quote.id}`)
  }

  function applySuggestion(s: EstimateSuggestion) {
    setProgrammingMin(s.progMin)
    if (routing.length > 0) {
      setRouting(routing.map((op, i) => (i === 0 ? { ...op, setupMin: s.setupMin, cycleMin: s.cncMinMid } : op)))
    }
    showToast(`CNC ${fmtPl(s.cncMinMid)} min, PROG ${s.progMin} min`)
  }

  function applySingleJob(m: ExplainedMatch) {
    if (m.recommendedProgMin !== null) setProgrammingMin(m.recommendedProgMin)
    if (m.recommendedCncMin !== null && routing.length > 0) {
      setRouting(routing.map((op, i) => (i === 0 ? { ...op, cycleMin: m.recommendedCncMin || op.cycleMin } : op)))
    }
    showToast(`Skopiowano ${m.job.article}`)
  }

  const part = data.part

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background shadow-md">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Wyceny</h1>
        <div className="inline-flex flex-wrap gap-1.5">
          {data.quotesList.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => navigate({ to: '/wycena/$id', params: { id: q.id } })}
              className={
                q.id === data.quote?.id
                  ? 'ui-btn ui-btn-tonal font-mono font-semibold'
                  : 'ui-btn ui-btn-secondary font-mono'
              }
            >
              {q.id}
            </button>
          ))}
        </div>
      </div>

      <UploadPanel
        title="Wgraj pliki"
        onSubmitFiles={async (payload) => {
          const res = await extractAndCreateQuote({ data: payload })
          if (res.quoteId) {
            await navigate({ to: '/wycena/$id', params: { id: res.quoteId } })
            showToast(`Utworzono ${res.quoteId}`)
          }
        }}
      />

      {data.notFound && (
        <div className="ui-panel flex flex-wrap items-center gap-3 border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
          <span className="font-semibold">Nie znaleziono oferty {data.requestedId}.</span>
          <span className="text-amber-700/90 dark:text-amber-200/80">
            Wybierz ofertę z listy powyżej albo wgraj dokumentację, aby utworzyć nową.
          </span>
        </div>
      )}

      {part && data.quote && convention && (
        <>
          <DrawingSpecPanel
            part={part}
            clients={data.clients}
            materials={data.materials}
            clientCode={clientCode}
            setClientCode={setClientCode}
            partClass={partClass}
            setPartClass={setPartClass}
            material={material}
            setMaterial={setMaterial}
            onMaterialRateChange={setMatRatePlnKg}
            freeIssue={freeIssue}
            setFreeIssue={setFreeIssue}
            netKg={netKg}
            setNetKg={setNetKg}
            grossKg={grossKg}
            setGrossKg={setGrossKg}
            blankSummary={blankSummary}
            setBlankSummary={setBlankSummary}
            onOpenZoom={() => setZoomOpen(true)}
          />

          <SimilarJobsPanel
            matches={data.matches}
            suggestion={data.suggestion}
            onApplySuggestion={applySuggestion}
            onApplySingleJob={applySingleJob}
          />

          <KartaMaterialowa
            workCenters={data.workCenters}
            coopServices={data.coopServices}
            routing={routing}
            setRouting={setRouting}
            programmingMin={programmingMin}
            setProgrammingMin={setProgrammingMin}
            repeatOrder={repeatOrder}
            setRepeatOrder={setRepeatOrder}
            freeIssue={freeIssue}
            grossMassKg={grossKg ?? 0}
            matRatePlnKg={matRatePlnKg}
            setMatRatePlnKg={setMatRatePlnKg}
            cuttingPerPcPln={cuttingPerPcPln}
            setCuttingPerPcPln={setCuttingPerPcPln}
            coopPerPcPln={coopPerPcPln}
            setCoopPerPcPln={setCoopPerPcPln}
            coopLabel={coopLabel}
            setCoopLabel={setCoopLabel}
            assemblyMin={assemblyMin}
            setAssemblyMin={setAssemblyMin}
            toolsPerPcPln={toolsPerPcPln}
            setToolsPerPcPln={setToolsPerPcPln}
            otherPerBatchPln={otherPerBatchPln}
            setOtherPerBatchPln={setOtherPerBatchPln}
            convention={convention}
            setConvention={setConvention}
            tierRows={tierRows}
            selectedQty={selectedQty}
            setSelectedQty={setSelectedQty}
          />

          <section className="ui-panel p-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground" htmlFor="lead-days">
                  Termin [dni] · plan {data.rccpLeadDays} d
                </label>
                <input
                  id="lead-days"
                  type="number"
                  value={leadDays}
                  onChange={(e) => setLeadDays(Math.max(1, Number(e.target.value) || 1))}
                  className="ui-input mt-1.5 w-full font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground" htmlFor="warranty-terms">Gwarancja</label>
                <input
                  id="warranty-terms"
                  type="text"
                  value={warrantyTerms}
                  onChange={(e) => setWarrantyTerms(e.target.value)}
                  className="ui-input mt-1.5 w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground" htmlFor="payment-terms">Płatność</label>
                <input
                  id="payment-terms"
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="ui-input mt-1.5 w-full"
                />
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <div className="flex items-center gap-2.5 text-sm">
                <span className="ui-badge border border-border bg-surface text-foreground">{quoteStatus}</span>
                <span className="font-mono font-medium text-foreground">{clientCode || 'Przypisz klienta'}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => handlePersist()} className="ui-btn ui-btn-secondary">
                  Zapisz
                </button>
                <button
                  type="button"
                  onClick={() => handlePersist('do_akceptacji')}
                  className="ui-btn ui-btn-tonal font-semibold"
                >
                  <Check className="h-4 w-4 shrink-0" />
                  <span>Do akceptacji</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePersist('wyslana')}
                  className="ui-btn ui-btn-primary font-semibold"
                >
                  <Send className="h-4 w-4 shrink-0" />
                  <span>Wyślij</span>
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {zoomOpen && part?.previewUrl && (
        <div onClick={() => setZoomOpen(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div onClick={(e) => e.stopPropagation()} className="max-h-[92vh] max-w-[92vw] overflow-auto rounded-lg bg-white p-3">
            <img src={part.previewUrl} alt={part.article} className="max-h-[84vh] w-auto object-contain" />
          </div>
        </div>
      )}
    </div>
  )
}
