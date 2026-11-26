import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Slider } from '#/components/ui/slider'
import { Switch } from '#/components/ui/switch'
import { useAppPrefs } from '#/lib/i18n'
import { cn } from '#/lib/utils'
import {
  analyzeIntakeFiles,
  deleteCatalogPart,
  deleteIntakeDocument,
  getQuoteWorkspace,
  pushQuoteToProduction,
  savePartToCatalog,
  saveShopConfig,
  selectIntakeDocument,
  updateDocumentSpec,
  type HistoricalMatch,
  type IntakeDocumentSummary,
  type QuoteWorkspaceResponse,
} from '#/server/engine'

export const Route = createFileRoute('/')({
  component: QuoteCalculatorPage,
})

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

interface ParamControlProps {
  label: string
  unit: string
  value: number
  min: number
  max: number
  step?: number
  disabled?: boolean
  onChange: (v: number) => void
}

function ParamControl({ label, unit, value, min, max, step = 1, disabled, onChange }: ParamControlProps) {
  return (
    <div className={cn('space-y-1.5', disabled && 'opacity-40 pointer-events-none')}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground truncate">{label}</span>
        <div className="flex items-center gap-1">
          <input
            type="number"
            value={value}
            step={step}
            min={0}
            onChange={(e) => {
              const v = parseFloat(e.target.value)
              if (!Number.isNaN(v)) onChange(Math.max(0, v))
            }}
            className="w-16 rounded border border-border bg-background px-1.5 py-0.5 text-right font-mono text-xs tabular-nums focus:outline-none focus:ring-1 focus:ring-ring"
          />
          <span className="w-9 font-mono text-[11px] text-muted-foreground">{unit}</span>
        </div>
      </div>
      <Slider
        value={[Math.min(max, Math.max(min, value))]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v)}
      />
    </div>
  )
}

function QuoteCalculatorPage() {
  const { t } = useAppPrefs()
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [documents, setDocuments] = useState<IntakeDocumentSummary[]>([])
  const [activeDoc, setActiveDoc] = useState<IntakeDocumentSummary | null>(null)
  const [matches, setMatches] = useState<HistoricalMatch[]>([])
  const [showPdfPreview, setShowPdfPreview] = useState<boolean>(true)
  const [busy, setBusy] = useState<boolean>(false)
  const [dragOver, setDragOver] = useState<boolean>(false)

  // Editable Part Spec Inputs (100% configurable)
  const [specPartNo, setSpecPartNo] = useState<string>('DWG-CUSTOM')
  const [specCustomer, setSpecCustomer] = useState<string>('ACCT-100')
  const [specMaterial, setSpecMaterial] = useState<string>('S355')
  const [specDims, setSpecDims] = useState<string>('100x50x20 mm')
  const [specMass, setSpecMass] = useState<number>(0.5)
  const [specRa, setSpecRa] = useState<string>('Ra 3.2')

  // Commercial & Rate Controls (100% configurable & persisted)
  const [currency, setCurrency] = useState<'PLN' | 'EUR'>('PLN')
  const [fxRate, setFxRate] = useState<number>(4.32)
  const [vatEnabled, setVatEnabled] = useState<boolean>(false)
  const [vatPct, setVatPct] = useState<number>(23)
  const [freeIssue, setFreeIssue] = useState<boolean>(false)

  const [setupRate, setSetupRate] = useState<number>(170)
  const [camRate, setCamRate] = useState<number>(190)
  const [latheRate, setLatheRate] = useState<number>(195)
  const [millRate, setMillRate] = useState<number>(235)
  const [cuttingRate, setCuttingRate] = useState<number>(260)
  const [bendingRate, setBendingRate] = useState<number>(195)
  const [weldingRate, setWeldingRate] = useState<number>(180)

  const [setupMin, setSetupMin] = useState<number>(45)
  const [progMin, setProgMin] = useState<number>(60)
  const [latheMin, setLatheMin] = useState<number>(0)
  const [millMin, setMillMin] = useState<number>(8)
  const [cuttingMin, setCuttingMin] = useState<number>(0)
  const [bendingMin, setBendingMin] = useState<number>(0)
  const [weldingMin, setWeldingMin] = useState<number>(0)
  const [materialPln, setMaterialPln] = useState<number>(15)
  const [coopPln, setCoopPln] = useState<number>(0)
  const [scrapPct, setScrapPct] = useState<number>(3)
  const [marginPct, setMarginPct] = useState<number>(28)

  const [tiers, setTiers] = useState<number[]>([1, 5, 10, 20, 50, 100])
  const [selectedQty, setSelectedQty] = useState<number>(20)
  const [newTierInput, setNewTierInput] = useState<string>('')

  const [savedCatId, setSavedCatId] = useState<string | null>(null)
  const [pushedWoId, setPushedWoId] = useState<string | null>(null)

  const applyWorkspace = useCallback((ws: QuoteWorkspaceResponse, applyShopRates = false) => {
    setDocuments(ws.documents)
    setActiveDoc(ws.activeDoc)
    setMatches(ws.matches)
    setSavedCatId(null)
    setPushedWoId(null)

    if (applyShopRates) {
      setSetupRate(ws.shopConfig.setupRate)
      setCamRate(ws.shopConfig.camRate)
      setLatheRate(ws.shopConfig.latheRate)
      setMillRate(ws.shopConfig.millRate)
      setCuttingRate(ws.shopConfig.cuttingRate ?? 260)
      setBendingRate(ws.shopConfig.bendingRate ?? 195)
      setWeldingRate(ws.shopConfig.weldingRate ?? 180)
      setFxRate(ws.shopConfig.fxRate)
      setVatPct(ws.shopConfig.vatPct)
      setScrapPct(ws.shopConfig.scrapPct)
      setMarginPct(ws.shopConfig.marginPct)
    }

    if (ws.activeDoc) {
      const p = ws.activeDoc.parsed
      const d = p.defaults
      setSpecPartNo(p.part_number)
      setSpecCustomer(p.customer)
      setSpecMaterial(p.material)
      setSpecDims(p.dimensions)
      setSpecMass(p.mass_kg)
      setSpecRa(p.surface_ra)

      setSetupMin(d.setup_min)
      setProgMin(d.prog_min)
      setLatheMin(d.lathe_min)
      if (p.category === 'sheet_metal_cnc') {
        setCuttingMin(Number((d.mill_min * 0.55).toFixed(1)))
        setBendingMin(Number((d.mill_min * 0.45).toFixed(1)))
        setMillMin(0)
        setWeldingMin(0)
      } else if (p.category === 'welded_frame') {
        setCuttingMin(Number((d.mill_min * 0.25).toFixed(1)))
        setMillMin(Number((d.mill_min * 0.25).toFixed(1)))
        setWeldingMin(Number((d.mill_min * 0.5).toFixed(1)))
        setBendingMin(0)
      } else {
        setMillMin(d.mill_min)
        setCuttingMin(0)
        setBendingMin(0)
        setWeldingMin(0)
      }
      setMaterialPln(d.material_pln)
      setFreeIssue(d.free_issue)
      setCoopPln(d.coop_days > 0 ? Number(Math.max(12, p.mass_kg * 3.2).toFixed(1)) : 0)
      const nextTiers = d.tiers.length > 0 ? d.tiers : [1, 5, 10, 25, 50, 100]
      setTiers(nextTiers)
      setSelectedQty(nextTiers.includes(20) ? 20 : nextTiers[Math.min(2, nextTiers.length - 1)])
    }
  }, [])

  useEffect(() => {
    void (async () => {
      setBusy(true)
      try {
        const ws = await getQuoteWorkspace()
        applyWorkspace(ws, true)
      } finally {
        setBusy(false)
      }
    })()
  }, [applyWorkspace])

  const persistRates = useCallback((patch: Record<string, number>) => {
    void saveShopConfig({ data: patch })
  }, [])

  const handleFilesUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    const arr = Array.from(fileList)
    const pdfFile = arr.find((f) => f.name.toLowerCase().endsWith('.pdf')) ?? arr[0]
    const sheetFile = arr.find((f) => /\.(xlsx|csv)$/i.test(f.name))

    if (!pdfFile) return
    setBusy(true)
    try {
      const pdfB64 = arrayBufferToBase64(await pdfFile.arrayBuffer())
      const sheetB64 = sheetFile ? arrayBufferToBase64(await sheetFile.arrayBuffer()) : undefined
      const ws = await analyzeIntakeFiles({
        data: {
          fileName: pdfFile.name,
          pdfBase64: pdfB64,
          sheetName: sheetFile?.name,
          sheetBase64: sheetB64,
        },
      })
      applyWorkspace(ws, false)
      setShowPdfPreview(true)
    } finally {
      setBusy(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleCommitSpecEdits = async () => {
    if (!activeDoc) return
    const ws = await updateDocumentSpec({
      data: {
        docId: activeDoc.id,
        partNumber: specPartNo,
        customer: specCustomer,
        material: specMaterial,
        dimensions: specDims,
        massKg: specMass,
        surfaceRa: specRa,
      },
    })
    setDocuments(ws.documents)
    if (ws.activeDoc) setActiveDoc(ws.activeDoc)
  }

  const fmtMoney = useCallback(
    (plnVal: number) => {
      const safeFx = Math.max(0.01, fxRate)
      const converted = currency === 'EUR' ? plnVal / safeFx : plnVal
      return converted.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    },
    [currency, fxRate],
  )

  const matrixRows = useMemo(() => {
    const oneTimePln = (setupMin / 60) * setupRate + (progMin / 60) * camRate
    const machPerPcPln =
      (latheMin / 60) * latheRate +
      (millMin / 60) * millRate +
      (cuttingMin / 60) * cuttingRate +
      (bendingMin / 60) * bendingRate +
      (weldingMin / 60) * weldingRate
    const matAndCoopPln = (freeIssue ? 0 : materialPln) + coopPln
    const marginDivisor = Math.max(0.05, 1 - Math.min(95, marginPct) / 100)
    const vatMult = vatEnabled ? 1 + Math.max(0, vatPct) / 100 : 1

    return tiers.map((qty) => {
      const q = Math.max(1, qty)
      const amortSetupPln = oneTimePln / q
      const scrapMultiplier = 1 + scrapPct / 100
      const baseCostPln = (amortSetupPln + machPerPcPln + matAndCoopPln) * scrapMultiplier
      const unitNetPln = baseCostPln / marginDivisor
      const unitGrossPln = unitNetPln * vatMult
      const totalNetPln = unitNetPln * q
      return {
        qty: q,
        amortSetupPln,
        machPerPcPln,
        matAndCoopPln,
        unitNetPln,
        unitGrossPln,
        totalNetPln,
      }
    })
  }, [
    setupMin,
    setupRate,
    progMin,
    camRate,
    latheMin,
    latheRate,
    millMin,
    millRate,
    cuttingMin,
    cuttingRate,
    bendingMin,
    bendingRate,
    weldingMin,
    weldingRate,
    freeIssue,
    materialPln,
    coopPln,
    scrapPct,
    marginPct,
    vatEnabled,
    vatPct,
    tiers,
  ])

  const selectedRow = useMemo(
    () => matrixRows.find((r) => r.qty === selectedQty) ?? matrixRows[0],
    [matrixRows, selectedQty],
  )

  const handleSaveCatalog = async () => {
    if (!selectedRow) return
    setBusy(true)
    try {
      const res = await savePartToCatalog({
        data: {
          partNumber: specPartNo,
          customer: specCustomer,
          material: specMaterial,
          category: activeDoc?.parsed.category ?? 'custom',
          dimensions: specDims,
          massKg: specMass,
          setupMin,
          progMin,
          latheMin,
          millMin: Number((millMin + cuttingMin + bendingMin + weldingMin).toFixed(1)),
          unitPricePln: selectedRow.unitNetPln,
          vec: activeDoc?.parsed.vec ?? [0, 0, 1, 0, 0.5, 0.5, 0.7, 0.5],
        },
      })
      setMatches(res.matches)
      setSavedCatId(res.id)
    } finally {
      setBusy(false)
    }
  }

  const handlePushToProduction = async () => {
    setBusy(true)
    try {
      const candidates: [string, number][] = [
        ['lathe', latheMin],
        ['mill', millMin],
        ['laser', cuttingMin],
        ['press_brake', bendingMin],
        ['welding', weldingMin],
      ]
      candidates.sort((a, b) => b[1] - a[1])
      const machineType = candidates[0][1] > 0 ? candidates[0][0] : 'mill'
      const cycleMin = Number(Math.max(0.5, latheMin + millMin + cuttingMin + bendingMin + weldingMin).toFixed(1))
      const res = await pushQuoteToProduction({
        data: {
          partNumber: specPartNo,
          customer: specCustomer,
          material: specMaterial,
          machineType,
          qty: selectedQty,
          setupMin,
          cycleMin,
          steelLeadDays: activeDoc?.parsed.defaults.steel_lead_days ?? 5,
          coopDays: coopPln > 0 ? 5 : 0,
          unitPricePln: selectedRow?.unitNetPln,
        },
      })
      setPushedWoId(res.woId)
    } finally {
      setBusy(false)
    }
  }

  const handleExportCsv = () => {
    const safeFx = Math.max(0.01, fxRate)
    const headers = [
      'Part',
      'Customer',
      'Material',
      'Qty',
      `Setup+CAM (${currency})`,
      `Machining (${currency})`,
      `Mat+Coop (${currency})`,
      `Unit Net (${currency})`,
      `Total Net (${currency})`,
    ]
    const lines = matrixRows.map((r) =>
      [
        specPartNo,
        specCustomer,
        specMaterial,
        r.qty,
        (currency === 'EUR' ? r.amortSetupPln / safeFx : r.amortSetupPln).toFixed(2),
        (currency === 'EUR' ? r.machPerPcPln / safeFx : r.machPerPcPln).toFixed(2),
        (currency === 'EUR' ? r.matAndCoopPln / safeFx : r.matAndCoopPln).toFixed(2),
        (currency === 'EUR' ? r.unitNetPln / safeFx : r.unitNetPln).toFixed(2),
        (currency === 'EUR' ? r.totalNetPln / safeFx : r.totalNetPln).toFixed(2),
      ].join(','),
    )
    const blob = new Blob([[headers.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `QUOTE_${specPartNo}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const parsed = activeDoc?.parsed
  const hasSamples = documents.some((d) => d.is_sample === 1)

  return (
    <div className="mx-auto max-w-[1380px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex items-baseline gap-3">
          <h1 className="text-base font-semibold tracking-tight">{t('Kalkulacja detalu', 'Part Quoting')}</h1>
          <span className="font-mono text-xs text-muted-foreground">
            {specPartNo} · {specMaterial} · {specMass} kg
          </span>
        </div>

        <div className="flex items-center gap-2">
          {busy && <Badge variant="warning">{t('Zapisywanie...', 'Processing...')}</Badge>}
          {activeDoc && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setShowPdfPreview((v) => !v)}
            >
              {showPdfPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{showPdfPreview ? t('Ukryj podgląd PDF', 'Hide PDF') : t('Pokaż podgląd PDF', 'Show PDF')}</span>
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN */}
        <div className="space-y-4 lg:col-span-5">
          {/* File Upload + Saved Documents List (with Delete on every item!) */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{t('Rysunki PDF i zapytania', 'Uploaded Drawings')}</span>
              <div className="flex items-center gap-1.5">
                {activeDoc?.sheet_name && (
                  <Badge variant="outline" className="font-mono text-[11px] gap-1">
                    <FileSpreadsheet className="h-3 w-3 text-emerald-500" />
                    {activeDoc.sheet_name}
                  </Badge>
                )}
                {hasSamples && (
                  <button
                    type="button"
                    onClick={async () => {
                      setBusy(true)
                      try {
                        const ws = await deleteIntakeDocument({ data: { docId: 'SAMPLES' } })
                        applyWorkspace(ws, false)
                      } finally {
                        setBusy(false)
                      }
                    }}
                    className="text-[11px] text-muted-foreground hover:text-rose-500 transition-colors cursor-pointer"
                  >
                    {t('Usuń przykłady', 'Delete samples')}
                  </button>
                )}
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                void handleFilesUpload(e.dataTransfer.files)
              }}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'flex items-center justify-between gap-3 rounded-md border border-dashed px-3.5 py-3 transition-colors cursor-pointer',
                dragOver ? 'border-primary bg-secondary/60' : 'border-border bg-background/50 hover:bg-secondary/30',
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Upload className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="truncate">
                  <div className="text-xs font-medium truncate">
                    {t('Wgraj własny rysunek PDF (+ opcjonalny XLSX/CSV)', 'Upload your PDF drawing (+ optional XLSX/CSV)')}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {t('Zapisuje się automatycznie w bazie z podglądem PDF', 'Automatically saved to database with live PDF preview')}
                  </div>
                </div>
              </div>
              <Button variant="secondary" size="sm" type="button" className="shrink-0">
                {t('Wgraj PDF', 'Upload')}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.xlsx,.csv"
                multiple
                className="hidden"
                onChange={(e) => void handleFilesUpload(e.target.files)}
              />
            </div>

            {documents.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {documents.map((doc) => {
                  const isAct = activeDoc?.id === doc.id
                  return (
                    <div
                      key={doc.id}
                      className={cn(
                        'inline-flex items-center rounded-md border overflow-hidden',
                        isAct ? 'border-primary' : 'border-border',
                      )}
                    >
                      <button
                        type="button"
                        onClick={async () => {
                          setBusy(true)
                          try {
                            const ws = await selectIntakeDocument({ data: { docId: doc.id } })
                            applyWorkspace(ws, false)
                          } finally {
                            setBusy(false)
                          }
                        }}
                        className={cn(
                          'px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer',
                          isAct
                            ? 'bg-primary text-primary-foreground font-medium'
                            : 'bg-background text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {doc.label}
                      </button>
                      <a
                        href={doc.pdf_view_url}
                        target="_blank"
                        rel="noreferrer"
                        title={t('Otwórz pełny PDF', 'Open PDF in new tab')}
                        className="border-l border-border bg-background px-1.5 py-1 text-muted-foreground hover:text-foreground"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <button
                        type="button"
                        title={t('Usuń rysunek', 'Delete drawing')}
                        onClick={async () => {
                          setBusy(true)
                          try {
                            const ws = await deleteIntakeDocument({ data: { docId: doc.id } })
                            applyWorkspace(ws, false)
                          } finally {
                            setBusy(false)
                          }
                        }}
                        className="border-l border-border bg-background px-1.5 py-1 text-muted-foreground hover:text-rose-500 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* LIVE INLINE VISUAL PDF VIEWER */}
          {activeDoc && showPdfPreview && (
            <div className="rounded-lg border border-border bg-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-3.5 py-2 text-xs">
                <span className="font-medium truncate">{activeDoc.pdf_name}</span>
                <a
                  href={activeDoc.pdf_view_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                >
                  <span>{t('Pełny ekran', 'Full view')}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <iframe
                key={activeDoc.pdf_view_url}
                src={activeDoc.pdf_view_url}
                title={activeDoc.pdf_name}
                className="w-full h-[270px] bg-zinc-900"
              />
            </div>
          )}

          {/* 100% Editable Part Specification */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{t('Specyfikacja detalu (edytowalna)', 'Part Specification (Editable)')}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <label className="rounded-md border border-border bg-background px-2.5 py-1.5">
                <span className="text-[11px] text-muted-foreground block">{t('Nr rysunku', 'Drawing No.')}</span>
                <input
                  value={specPartNo}
                  onChange={(e) => setSpecPartNo(e.target.value)}
                  onBlur={() => void handleCommitSpecEdits()}
                  className="w-full bg-transparent font-mono text-xs font-medium focus:outline-none"
                />
              </label>

              <label className="rounded-md border border-border bg-background px-2.5 py-1.5">
                <span className="text-[11px] text-muted-foreground block">{t('Klient', 'Customer')}</span>
                <input
                  value={specCustomer}
                  onChange={(e) => setSpecCustomer(e.target.value)}
                  onBlur={() => void handleCommitSpecEdits()}
                  className="w-full bg-transparent font-mono text-xs font-medium focus:outline-none"
                />
              </label>

              <label className="rounded-md border border-border bg-background px-2.5 py-1.5">
                <span className="text-[11px] text-muted-foreground block">{t('Materiał', 'Material')}</span>
                <input
                  value={specMaterial}
                  onChange={(e) => setSpecMaterial(e.target.value)}
                  onBlur={() => void handleCommitSpecEdits()}
                  className="w-full bg-transparent font-mono text-xs font-medium focus:outline-none"
                />
              </label>

              <label className="rounded-md border border-border bg-background px-2.5 py-1.5 col-span-2">
                <span className="text-[11px] text-muted-foreground block">{t('Wymiary / Złożenie', 'Dimensions')}</span>
                <input
                  value={specDims}
                  onChange={(e) => setSpecDims(e.target.value)}
                  onBlur={() => void handleCommitSpecEdits()}
                  className="w-full bg-transparent font-mono text-xs font-medium focus:outline-none"
                />
              </label>

              <label className="rounded-md border border-border bg-background px-2.5 py-1.5">
                <span className="text-[11px] text-muted-foreground block">{t('Masa (kg)', 'Mass (kg)')}</span>
                <input
                  type="number"
                  step="0.01"
                  min={0.001}
                  value={specMass}
                  onChange={(e) => setSpecMass(parseFloat(e.target.value) || 0)}
                  onBlur={() => void handleCommitSpecEdits()}
                  className="w-full bg-transparent font-mono text-xs font-medium focus:outline-none"
                />
              </label>
            </div>

            {parsed && (parsed.discrepancies.length > 0 || parsed.warnings.length > 0) && (
              <div className="space-y-1.5 pt-1">
                {parsed.discrepancies.map((d) => (
                  <div
                    key={d.field}
                    className="flex items-center justify-between gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>{d.field}</span>
                    </div>
                    <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300">
                      PDF: {d.pdf_value} / XLSX: {d.rfq_value}
                    </span>
                  </div>
                ))}
                {parsed.warnings.map((w) => (
                  <div
                    key={w}
                    className="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-600 dark:text-amber-400"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Similar Past Parts Catalog (with Save + Delete on every item!) */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{t('Podobne realizacje z bazy', 'Catalog Parts')}</span>
                {matches.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await deleteCatalogPart({ data: { id: '*' } })
                      setMatches(res.matches)
                    }}
                    className="text-[11px] text-muted-foreground hover:text-rose-500 cursor-pointer"
                  >
                    {t('Wyczyść', 'Clear')}
                  </button>
                )}
              </div>
              <Button
                variant={savedCatId ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => void handleSaveCatalog()}
                disabled={busy}
                className="h-7 px-2.5 text-xs"
              >
                {savedCatId ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-500" />
                    <span>{t('Zapisano', 'Saved')}</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3 w-3" />
                    <span>{t('Zapisz detal', 'Save to Catalog')}</span>
                  </>
                )}
              </Button>
            </div>

            {matches.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">
                {t('Baza części jest pusta — kliknij „Zapisz detal”, aby dodać własną pozycję.', 'Catalog empty — click "Save to Catalog" to add your own parts.')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-background/50 text-[11px] text-muted-foreground">
                    <tr>
                      <th className="px-3.5 py-2 font-medium">{t('Detal', 'Part')}</th>
                      <th className="px-2 py-2 font-medium">{t('Mat.', 'Mat.')}</th>
                      <th className="px-2 py-2 text-right font-medium">{t('Cykl', 'Cycle')}</th>
                      <th className="px-2 py-2 text-right font-medium">{t('Zgodność', 'Match')}</th>
                      <th className="px-2.5 py-2 text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {matches.map((m) => (
                      <tr key={m.id} className="hover:bg-secondary/40 transition-colors">
                        <td className="px-3.5 py-2">
                          <div className="font-mono font-medium">{m.part_number}</div>
                          <div className="text-[11px] text-muted-foreground">{m.dimensions}</div>
                        </td>
                        <td className="px-2 py-2 font-mono">{m.material}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">
                          {(m.lathe_min + m.mill_min).toFixed(1)}m
                        </td>
                        <td className="px-2 py-2 text-right">
                          <Badge
                            variant={m.similarity_pct >= 92 ? 'success' : 'outline'}
                            className="font-mono tabular-nums"
                          >
                            {m.similarity_pct.toFixed(0)}%
                          </Badge>
                        </td>
                        <td className="px-2.5 py-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 px-2 text-xs"
                              onClick={() => {
                                setSetupMin(m.setup_min)
                                setProgMin(m.prog_min)
                                setLatheMin(m.lathe_min)
                                setMillMin(m.mill_min)
                              }}
                            >
                              {t('Użyj', 'Apply')}
                            </Button>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await deleteCatalogPart({
                                  data: { id: m.id, vec: activeDoc?.parsed.vec },
                                })
                                setMatches(res.matches)
                              }}
                              className="p-1 text-muted-foreground hover:text-rose-500 cursor-pointer"
                              title={t('Usuń z bazy', 'Delete part')}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-4 lg:col-span-7">
          {/* Adjustable Rates, FX, VAT & Times */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <span className="text-sm font-medium">{t('Stawki i czasy technologiczne', 'Rates & Machining Times')}</span>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                  <Switch checked={freeIssue} onCheckedChange={setFreeIssue} />
                  <span>{t('Mat. powierzony', 'Customer Mat.')}</span>
                </label>

                <div className="flex items-center gap-1.5 text-xs">
                  <Switch checked={vatEnabled} onCheckedChange={setVatEnabled} />
                  <span>VAT</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={vatPct}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value) || 0
                      setVatPct(v)
                      persistRates({ vatPct: v })
                    }}
                    className="w-11 rounded border border-border bg-background px-1 py-0.5 text-right font-mono text-xs"
                  />
                  <span className="text-muted-foreground">%</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-md border border-border bg-background p-0.5 font-mono text-xs">
                    {(['PLN', 'EUR'] as const).map((cur) => (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => setCurrency(cur)}
                        className={cn(
                          'rounded px-2 py-0.5 text-[11px] cursor-pointer',
                          currency === cur ? 'bg-primary text-primary-foreground font-medium' : 'text-muted-foreground',
                        )}
                      >
                        {cur}
                      </button>
                    ))}
                  </div>
                  {currency === 'EUR' && (
                    <input
                      type="number"
                      step="0.01"
                      min={0.1}
                      value={fxRate}
                      title="EUR/PLN FX Rate"
                      onChange={(e) => {
                        const v = parseFloat(e.target.value) || 4.32
                        setFxRate(v)
                        persistRates({ fxRate: v })
                      }}
                      className="w-14 rounded border border-border bg-background px-1.5 py-0.5 text-right font-mono text-xs"
                    />
                  )}
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2"
                  title={t('Przywróć z rysunku', 'Reset from drawing')}
                  onClick={() => {
                    if (activeDoc) {
                      const d = activeDoc.parsed.defaults
                      setSetupMin(d.setup_min)
                      setProgMin(d.prog_min)
                      setLatheMin(d.lathe_min)
                      setMillMin(d.mill_min)
                      setMaterialPln(d.material_pln)
                      setFreeIssue(d.free_issue)
                    }
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="space-y-4">
              {/* Group 1: Shop Hourly Rates */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-medium text-muted-foreground">
                  {t('1. Stawki godzinowe gniazd produkcyjnych (zapisywane na stałe)', '1. Workstation Hourly Rates (Saved as Default)')}
                </div>
                <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                  <ParamControl
                    label={t('Uzbrojenie maszyn', 'Machine Setup Rate')}
                    unit="PLN/h"
                    value={setupRate}
                    min={50}
                    max={450}
                    step={5}
                    onChange={(v) => {
                      setSetupRate(v)
                      persistRates({ setupRate: v })
                    }}
                  />
                  <ParamControl
                    label={t('Programowanie CAM', 'CAM Programming Rate')}
                    unit="PLN/h"
                    value={camRate}
                    min={50}
                    max={500}
                    step={5}
                    onChange={(v) => {
                      setCamRate(v)
                      persistRates({ camRate: v })
                    }}
                  />
                  <ParamControl
                    label={t('Tokarka CNC', 'CNC Lathe Rate')}
                    unit="PLN/h"
                    value={latheRate}
                    min={50}
                    max={500}
                    step={5}
                    onChange={(v) => {
                      setLatheRate(v)
                      persistRates({ latheRate: v })
                    }}
                  />
                  <ParamControl
                    label={t('Frezarka CNC (3 / 5-os.)', 'CNC Mill Rate (3 / 5-Axis)')}
                    unit="PLN/h"
                    value={millRate}
                    min={50}
                    max={600}
                    step={5}
                    onChange={(v) => {
                      setMillRate(v)
                      persistRates({ millRate: v })
                    }}
                  />
                  <ParamControl
                    label={t('Cięcie (Laser / Piła / Woda)', 'Cutting (Laser / Saw / Waterjet)')}
                    unit="PLN/h"
                    value={cuttingRate}
                    min={50}
                    max={700}
                    step={5}
                    onChange={(v) => {
                      setCuttingRate(v)
                      persistRates({ cuttingRate: v })
                    }}
                  />
                  <ParamControl
                    label={t('Gięcie (Prasa krawędziowa)', 'Bending (Press Brake)')}
                    unit="PLN/h"
                    value={bendingRate}
                    min={50}
                    max={500}
                    step={5}
                    onChange={(v) => {
                      setBendingRate(v)
                      persistRates({ bendingRate: v })
                    }}
                  />
                  <ParamControl
                    label={t('Spawanie / Szlif. / EDM / Montaż', 'Welding / Grinding / EDM / Assy')}
                    unit="PLN/h"
                    value={weldingRate}
                    min={50}
                    max={500}
                    step={5}
                    onChange={(v) => {
                      setWeldingRate(v)
                      persistRates({ weldingRate: v })
                    }}
                  />
                </div>
              </div>

              {/* Group 2: Part Machining Times */}
              <div className="space-y-2.5 border-t border-border pt-3">
                <div className="text-[11px] font-medium text-muted-foreground">
                  {t('2. Czasy operacji tego detalu (jednorazowe vs. na 1 szt.)', '2. Part Operation Times (One-Time Batch vs. Per Piece)')}
                </div>
                <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                  <ParamControl
                    label={t('Uzbrojenie (cała partia)', 'Setup Time (Whole Batch)')}
                    unit="min"
                    value={setupMin}
                    min={0}
                    max={300}
                    step={5}
                    onChange={setSetupMin}
                  />
                  <ParamControl
                    label={t('Program CAM (cała partia)', 'CAM Time (Whole Batch)')}
                    unit="min"
                    value={progMin}
                    min={0}
                    max={360}
                    step={5}
                    onChange={setProgMin}
                  />
                  <ParamControl
                    label={t('Toczenie CNC / 1 szt.', 'CNC Turning / pc')}
                    unit="min"
                    value={latheMin}
                    min={0}
                    max={120}
                    step={0.1}
                    onChange={setLatheMin}
                  />
                  <ParamControl
                    label={t('Frezowanie CNC / 1 szt.', 'CNC Milling / pc')}
                    unit="min"
                    value={millMin}
                    min={0}
                    max={180}
                    step={0.1}
                    onChange={setMillMin}
                  />
                  <ParamControl
                    label={t('Cięcie (Laser / Piła) / 1 szt.', 'Cutting (Laser / Saw) / pc')}
                    unit="min"
                    value={cuttingMin}
                    min={0}
                    max={120}
                    step={0.1}
                    onChange={setCuttingMin}
                  />
                  <ParamControl
                    label={t('Gięcie (Krawędziarka) / 1 szt.', 'Bending (Press Brake) / pc')}
                    unit="min"
                    value={bendingMin}
                    min={0}
                    max={120}
                    step={0.1}
                    onChange={setBendingMin}
                  />
                  <ParamControl
                    label={t('Spawanie / Szlif. / EDM / 1 szt.', 'Welding / Grinding / EDM / pc')}
                    unit="min"
                    value={weldingMin}
                    min={0}
                    max={180}
                    step={0.1}
                    onChange={setWeldingMin}
                  />
                </div>
              </div>

              {/* Group 3: Material, External Coating & Margin */}
              <div className="space-y-2.5 border-t border-border pt-3">
                <div className="text-[11px] font-medium text-muted-foreground">
                  {t('3. Surowiec, usługi zewnętrzne i marża', '3. Material, Subcontracting & Profit Margin')}
                </div>
                <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                  <ParamControl
                    label={t('Surowiec na 1 szt.', 'Raw Material / pc')}
                    unit="PLN"
                    value={materialPln}
                    min={0}
                    max={1500}
                    step={0.5}
                    disabled={freeIssue}
                    onChange={setMaterialPln}
                  />
                  <ParamControl
                    label={t('Kooperacja na 1 szt.', 'External Coating / Heat / pc')}
                    unit="PLN"
                    value={coopPln}
                    min={0}
                    max={600}
                    step={1}
                    onChange={setCoopPln}
                  />
                  <ParamControl
                    label={t('Naddatek / narzędzia', 'Scrap & Tool Wear')}
                    unit="%"
                    value={scrapPct}
                    min={0}
                    max={35}
                    step={0.5}
                    onChange={(v) => {
                      setScrapPct(v)
                      persistRates({ scrapPct: v })
                    }}
                  />
                  <ParamControl
                    label={t('Marża docelowa', 'Target Margin')}
                    unit="%"
                    value={marginPct}
                    min={0}
                    max={75}
                    step={1}
                    onChange={(v) => {
                      setMarginPct(v)
                      persistRates({ marginPct: v })
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Quantity Break Pricing Table */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <span className="text-sm font-medium">
                {t('Oferta cenowa wg ilości', 'Price Breaks')} ({currency})
              </span>

              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  placeholder={t('Dodaj ilość', 'Add qty')}
                  value={newTierInput}
                  onChange={(e) => setNewTierInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const q = parseInt(newTierInput, 10)
                      if (q > 0 && !tiers.includes(q)) {
                        setTiers([...tiers, q].sort((a, b) => a - b))
                        setSelectedQty(q)
                        setNewTierInput('')
                      }
                    }
                  }}
                  className="w-22 rounded border border-border bg-background px-2 py-1 text-xs"
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2"
                  onClick={() => {
                    const q = parseInt(newTierInput, 10)
                    if (q > 0 && !tiers.includes(q)) {
                      setTiers([...tiers, q].sort((a, b) => a - b))
                      setSelectedQty(q)
                      setNewTierInput('')
                    }
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-background/50 text-[11px] text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2 font-medium">{t('Ilość', 'Quantity')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('Przygotowanie', 'Setup+CAM')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('Obróbka', 'Machining')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('Materiał', 'Material')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('Cena netto / szt.', 'Unit Net')}</th>
                    {vatEnabled && <th className="px-3 py-2 text-right font-medium">{t('Brutto', 'Gross')}</th>}
                    <th className="px-3.5 py-2 text-right font-medium">{t('Wartość partii', 'Total Net')}</th>
                    <th className="w-8 px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono tabular-nums">
                  {matrixRows.map((row) => {
                    const isSelected = row.qty === selectedQty
                    return (
                      <tr
                        key={row.qty}
                        onClick={() => setSelectedQty(row.qty)}
                        className={cn(
                          'cursor-pointer transition-colors',
                          isSelected ? 'bg-secondary/80 font-semibold' : 'hover:bg-secondary/30',
                        )}
                      >
                        <td className="px-3.5 py-2">
                          <span className="inline-flex items-center gap-2">
                            <span className={cn('h-2 w-2 rounded-full', isSelected ? 'bg-primary' : 'bg-border')} />
                            {row.qty} {t('szt.', 'pcs')}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{fmtMoney(row.amortSetupPln)}</td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{fmtMoney(row.machPerPcPln)}</td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{fmtMoney(row.matAndCoopPln)}</td>
                        <td className="px-3 py-2 text-right text-foreground font-semibold">
                          {fmtMoney(row.unitNetPln)}
                        </td>
                        {vatEnabled && (
                          <td className="px-3 py-2 text-right text-muted-foreground">{fmtMoney(row.unitGrossPln)}</td>
                        )}
                        <td className="px-3.5 py-2 text-right">{fmtMoney(row.totalNetPln)}</td>
                        <td className="px-2 py-2 text-right">
                          {tiers.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                const next = tiers.filter((q) => q !== row.qty)
                                setTiers(next)
                                if (selectedQty === row.qty) setSelectedQty(next[0])
                              }}
                              className="text-muted-foreground hover:text-foreground p-0.5 cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/40 px-4 py-3">
              <div className="flex items-center gap-4 text-xs tabular-nums">
                <div>
                  <span className="text-muted-foreground">{t('Wybrana ilość', 'Selected')}: </span>
                  <span className="font-mono font-semibold">
                    {selectedQty} {t('szt.', 'pcs')}
                  </span>
                </div>
                {selectedRow && (
                  <div>
                    <span className="text-muted-foreground">{t('Razem', 'Total')}: </span>
                    <span className="font-mono font-semibold">
                      {fmtMoney(vatEnabled ? selectedRow.unitGrossPln * selectedQty : selectedRow.totalNetPln)} {currency}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleExportCsv}>
                  <Download className="h-3.5 w-3.5" />
                  <span>{t('Eksport CSV', 'Export CSV')}</span>
                </Button>

                {pushedWoId ? (
                  <Button variant="default" size="sm" onClick={() => void navigate({ to: '/production' })}>
                    <Check className="h-3.5 w-3.5" />
                    <span>
                      {t('Otwórz w harmonogramie', 'View in Schedule')} ({pushedWoId})
                    </span>
                  </Button>
                ) : (
                  <Button variant="default" size="sm" onClick={() => void handlePushToProduction()} disabled={busy}>
                    <span>{t('Utwórz zlecenie produkcyjne', 'Create Work Order')}</span>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
