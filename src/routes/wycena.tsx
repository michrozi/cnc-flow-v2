import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { AlertTriangle, CheckCircle2, Info, Send, ZoomIn } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { KartaMaterialowa } from '#/components/wycena/KartaMaterialowa'
import { ProvenanceBadge } from '#/components/wycena/ProvenanceBadge'
import { SimilarJobsPanel } from '#/components/wycena/SimilarJobsPanel'
import { UploadPanel } from '#/components/wycena/UploadPanel'
import { fmtKg, fmtPl, PART_CLASS_LABELS } from '#/lib/format'
import { computeKartaTiers } from '#/lib/pricing'
import type { EstimateSuggestion, ExplainedMatch, PricingConvention, RoutingOp } from '#/lib/pricing'
import { extractAndCreateQuote, fetchQuoteWorkspace, saveQuoteState } from '#/server/arsFunctions'

export const Route = createFileRoute('/wycena')({
  validateSearch: (search: Record<string, unknown>) => ({
    id: typeof search.id === 'string' ? search.id : undefined,
  }),
  loaderDeps: ({ search }) => ({ id: search.id }),
  loader: ({ deps }) => fetchQuoteWorkspace({ data: { id: deps.id } }),
  component: WycenaPage,
})

function WycenaPage() {
  const data = Route.useLoaderData()
  const navigate = useNavigate()

  const [material, setMaterial] = useState<string>(data.part?.material || '')
  const [freeIssue, setFreeIssue] = useState<boolean>(Boolean(data.part?.blank?.free_issue))
  const [netKg, setNetKg] = useState<number>(Number(data.part?.netKg ?? 0.5))
  const [grossKg, setGrossKg] = useState<number>(Number(data.part?.grossKg ?? data.part?.netKg ?? 0.55))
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
  const [convention, setConvention] = useState<PricingConvention>(data.quote?.convention)
  const [selectedQty, setSelectedQty] = useState<number>(data.quote?.selectedQty ?? 10)
  const [leadDays, setLeadDays] = useState<number>(data.quote?.leadDays ?? data.rccpLeadDays)
  const [warrantyTerms, setWarrantyTerms] = useState<string>(data.quote?.warrantyTerms || '12 mies. gwarancji jakości wykonania')
  const [paymentTerms, setPaymentTerms] = useState<string>(data.quote?.paymentTerms || '30 dni')
  const [quoteStatus, setQuoteStatus] = useState<string>(data.quote?.status || 'robocza')
  const [zoomOpen, setZoomOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!data.part || !data.quote) return
    setMaterial(data.part.material || '')
    setFreeIssue(Boolean(data.part.blank?.free_issue))
    setNetKg(Number(data.part.netKg ?? 0.5))
    setGrossKg(Number(data.part.grossKg ?? data.part.netKg ?? 0.55))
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
    setTimeout(() => setToast(null), 3500)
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
          netMassKg: netKg,
          grossMassKg: grossKg,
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
    if (!data.quote || !data.part) return
    await saveQuoteState({
      data: {
        quoteId: data.quote.id,
        partId: data.part.id,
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
    showToast(
      nextStatus === 'wyslana'
        ? `Oferta ${data.quote.id} zatwierdzona i wysłana do klienta (GHL follow-up za 3 dni).`
        : nextStatus === 'do_akceptacji'
          ? `Przekazano ${data.quote.id} do akceptacji technologa.`
          : `Zapisano kartę kosztorysową ${data.quote.id}.`,
    )
  }

  function applySuggestion(s: EstimateSuggestion) {
    setProgrammingMin(s.progMin)
    if (routing.length > 0) {
      setRouting(routing.map((op, i) => (i === 0 ? { ...op, setupMin: s.setupMin, cycleMin: s.cncMinMid } : op)))
    }
    showToast(`Zastosowano sugestię z bazy wiedzy (CNC ${fmtPl(s.cncMinMid)} min, PROG ${s.progMin} min).`)
  }

  function applySingleJob(m: ExplainedMatch) {
    if (m.recommendedProgMin !== null) setProgrammingMin(m.recommendedProgMin)
    if (m.recommendedCncMin !== null && routing.length > 0) {
      setRouting(routing.map((op, i) => (i === 0 ? { ...op, cycleMin: m.recommendedCncMin || op.cycleMin } : op)))
    }
    showToast(`Skopiowano czasy z realizacji ${m.job.article}.`)
  }

  const swarfKg = Math.max(0, grossKg - netKg)
  const swarfPct = grossKg > 0 ? (swarfKg / grossKg) * 100 : 0
  const part = data.part
  const flags = part?.sourceFlags || {}

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-md border border-emerald-500/40 bg-card px-4 py-2.5 text-xs font-medium text-foreground shadow-lg">
          {toast}
        </div>
      )}

      {/* Top Bar: Switch between real quotes or upload a new drawing bundle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Wycena i analiza dokumentacji</h1>
          <p className="text-xs text-muted-foreground">
            Odczyt rysunków PDF, PNG/JPG, STEP, DXF i RFQ · porównanie z bazą realizacji · Karta materiałowa
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data.quotesList.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => navigate({ to: '/wycena', search: { id: q.id } })}
              className={
                q.id === data.quote?.id
                  ? 'rounded-md bg-primary px-3 py-1.5 font-mono text-xs font-semibold text-primary-foreground'
                  : 'rounded-md border border-border bg-card px-3 py-1.5 font-mono text-xs text-foreground transition-colors hover:bg-muted'
              }
            >
              {q.id}
            </button>
          ))}
        </div>
      </div>

      {/* Multimodal Upload Bar (PDF / PNG / JPG / STEP / DXF / XLSX) */}
      <UploadPanel
        onSubmitFiles={async (payload) => {
          const res = await extractAndCreateQuote({ data: payload })
          if (res.quoteId) {
            await navigate({ to: '/wycena', search: { id: res.quoteId } })
            showToast(`Odczytano pliki i utworzono kosztorys ${res.quoteId}.`)
          }
        }}
      />

      {part && data.quote && (
        <>
          {/* Two-column Drawing Preview + Extracted Finished vs Blank Engineering Panel */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left: Real Redacted Drawing Preview */}
            <div className="lg:col-span-5 rounded-lg border border-border bg-card p-4 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Rysunek wykonawczy · <span className="font-mono text-primary">{part.article}</span>
                  </h2>
                  <p className="text-xs text-muted-foreground">{part.title}</p>
                </div>
                {part.previewUrl && (
                  <button
                    type="button"
                    onClick={() => setZoomOpen(true)}
                    className="inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-1 text-xs text-foreground hover:bg-muted"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                    <span>Powiększ</span>
                  </button>
                )}
              </div>

              <div className="mt-3 flex-1 overflow-hidden rounded-md border border-border bg-white min-h-[280px] flex items-center justify-center">
                {part.previewUrl ? (
                  <img
                    src={part.previewUrl}
                    alt={`Rysunek ${part.article}`}
                    className="max-h-[420px] w-full object-contain"
                  />
                ) : (
                  <p className="text-xs text-muted-foreground">Brak podglądu graficznego — wgraj PDF lub PNG.</p>
                )}
              </div>

              {part.files.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {part.files.map((fn: string) => (
                    <span key={fn} className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                      {fn}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Conflicts + Strictly Separated Finished Part vs Przygotówka */}
            <div className="lg:col-span-7 space-y-4">
              {/* Cross-File Conflicts & Blank vs Finished Notices */}
              {part.conflicts.length > 0 && (
                <div className="space-y-2">
                  {part.conflicts.map((c: any, idx: number) => {
                    const isHigh = c.severity === 'wysoki'
                    return (
                      <div
                        key={idx}
                        className={
                          isHigh
                            ? 'flex items-start gap-2.5 rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-xs'
                            : 'flex items-start gap-2.5 rounded-md border border-sky-500/40 bg-sky-500/10 p-3 text-xs'
                        }
                      >
                        {isHigh ? (
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                        ) : (
                          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" />
                        )}
                        <div className="space-y-0.5">
                          <p className="font-semibold text-foreground">{c.field}</p>
                          <p className="font-mono text-[11px] text-foreground">
                            {c.a} ↔ {c.b}
                          </p>
                          <p className="text-muted-foreground">{c.note}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Card 1: Detal gotowy wg rysunku */}
              <div className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">Detal gotowy wg rysunku</h3>
                  <ProvenanceBadge source={flags.outer_dia_mm || flags.article_number || 'odczyt'} />
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] text-muted-foreground">Klasa i wymiary gotowe</p>
                    <p className="mt-0.5 text-xs font-semibold text-foreground">
                      {PART_CLASS_LABELS[part.partClass] || part.partClass}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-foreground">
                      {part.finished?.summary || 'Brak odczytanych wymiarów — sprawdź rysunek'}
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="part-material" className="text-[11px] text-muted-foreground">
                        Gatunek materiału
                      </label>
                      <ProvenanceBadge source={material ? flags.material || 'odczyt' : 'zalozenie'} compact />
                    </div>
                    <select
                      id="part-material"
                      value={material}
                      onChange={(e) => {
                        setMaterial(e.target.value)
                        const m = data.materials.find((x: any) => x.code === e.target.value)
                        if (m) setMatRatePlnKg(Number(m.pln_kg))
                      }}
                      className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono text-xs"
                    >
                      <option value="">Brak w tabliczce — wybierz gatunek</option>
                      {data.materials.map((m: any) => (
                        <option key={m.code} value={m.code}>
                          {m.code} ({m.family} · {fmtPl(m.pln_kg, 1)} zł/kg)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-muted-foreground">Masa netto detalu</span>
                      <ProvenanceBadge source={flags.net_mass_kg || flags.step_mass_kg || 'obliczenie'} compact />
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        step="0.001"
                        value={netKg}
                        onChange={(e) => setNetKg(Math.max(0, Number(e.target.value) || 0))}
                        className="w-28 rounded border border-input bg-background px-2 py-1 font-mono text-xs tabular-nums"
                      />
                      <span className="text-xs text-muted-foreground">kg</span>
                      {part.features?.step_mass_kg && (
                        <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                          STEP 3D: {fmtKg(part.features.step_mass_kg)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] text-muted-foreground">Tolerancja i chropowatość</p>
                    <p className="mt-1 font-mono text-xs text-foreground">
                      {part.finished?.tolerance || 'Do potwierdzenia'} · {part.finished?.roughness || '—'}
                    </p>
                  </div>
                </div>

                {part.bom.length > 0 && (
                  <div className="mt-3 border-t border-border pt-3">
                    <p className="text-xs font-semibold text-foreground">Wykaz części złożenia ({part.bom.length} poz.)</p>
                    <div className="mt-1.5 max-h-32 overflow-y-auto grid gap-1 sm:grid-cols-2">
                      {part.bom.map((b: any, idx: number) => (
                        <div key={idx} className="flex justify-between rounded bg-muted/50 px-2 py-1 text-[11px]">
                          <span className="truncate">{b.name}</span>
                          <span className="ml-2 shrink-0 font-mono font-semibold">{b.qty} szt.</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Card 2: Przygotówka / Półfabrykat (strictly separate from finished part!) */}
              <div className="rounded-lg border border-border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">Przygotówka i dobór półfabrykatu</h3>
                  <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={freeIssue}
                      onChange={(e) => setFreeIssue(e.target.checked)}
                      className="rounded border-input accent-primary"
                    />
                    <span>Materiał powierzony klienta</span>
                  </label>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="blank-summary" className="text-[11px] text-muted-foreground">
                      Półfabrykat do cięcia / zakupu z naddatkiem
                    </label>
                    <input
                      id="blank-summary"
                      type="text"
                      value={blankSummary}
                      onChange={(e) => setBlankSummary(e.target.value)}
                      className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="gross-kg" className="text-[11px] text-muted-foreground">
                      Masa brutto przygotówki kg
                    </label>
                    <input
                      id="gross-kg"
                      type="number"
                      step="0.005"
                      value={grossKg}
                      onChange={(e) => setGrossKg(Math.max(0, Number(e.target.value) || 0))}
                      className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-4 text-xs text-muted-foreground font-mono tabular-nums">
                  <span>Netto: <strong className="text-foreground">{fmtKg(netKg)}</strong></span>
                  <span>Brutto: <strong className="text-foreground">{fmtKg(grossKg)}</strong></span>
                  <span>Wiór / odpad: <strong className="text-foreground">{fmtKg(swarfKg)} ({fmtPl(swarfPct, 1)}%)</strong></span>
                </div>
              </div>
            </div>
          </div>

          {/* Similar Realizations Knowledge Base */}
          <SimilarJobsPanel
            matches={data.matches}
            suggestion={data.suggestion}
            onApplySuggestion={applySuggestion}
            onApplySingleJob={applySingleJob}
          />

          {/* Interactive 1:1 Karta Materiałowa */}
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
            grossMassKg={grossKg}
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

          {/* Offer Terms + Technologist Approval Gate */}
          <section className="rounded-lg border border-border bg-card p-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="text-xs text-muted-foreground" htmlFor="lead-days">
                  Termin realizacji dni robocze (plan hali: {data.rccpLeadDays} dni)
                </label>
                <input
                  id="lead-days"
                  type="number"
                  value={leadDays}
                  onChange={(e) => setLeadDays(Math.max(1, Number(e.target.value) || 1))}
                  className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground" htmlFor="warranty-terms">
                  Warunki gwarancji i serwisu
                </label>
                <input
                  id="warranty-terms"
                  type="text"
                  value={warrantyTerms}
                  onChange={(e) => setWarrantyTerms(e.target.value)}
                  className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground" htmlFor="payment-terms">
                  Warunki płatności
                </label>
                <input
                  id="payment-terms"
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <div className="text-xs text-muted-foreground">
                Status oferty: <strong className="text-foreground">{quoteStatus}</strong> · klient{' '}
                <strong className="font-mono text-foreground">{part.clientCode}</strong>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePersist()}
                  className="rounded-md border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Zapisz zmiany
                </button>
                <button
                  type="button"
                  onClick={() => handlePersist('do_akceptacji')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Przekaż do akceptacji technologa</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePersist('wyslana')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Zatwierdź i wyślij ofertę</span>
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Fullscreen Zoom Modal for Technical Drawing */}
      {zoomOpen && part?.previewUrl && (
        <div
          onClick={() => setZoomOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] max-w-[92vw] overflow-auto rounded-lg bg-white p-3"
          >
            <img src={part.previewUrl} alt={part.article} className="max-h-[84vh] w-auto object-contain" />
          </div>
        </div>
      )}
    </div>
  )
}
