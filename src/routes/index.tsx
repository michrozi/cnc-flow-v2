import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '#/components/ui/dialog'
import { Slider } from '#/components/ui/slider'
import { Switch } from '#/components/ui/switch'
import { useAppPrefs } from '#/lib/i18n'
import { cn } from '#/lib/utils'
import {
  analyzeIntakeFiles,
  pushQuoteToProduction,
  savePartToCatalog,
  type HistoricalMatch,
  type QuoteAnalysisResponse,
} from '#/server/engine'

export const Route = createFileRoute('/')({
  component: QuoteCalculatorPage,
})

const SAMPLES = [
  {
    id: 'tube',
    label: '4410-TUBE + XLSX',
    pdfUrl: '/samples/DWG-4410-TUBE.pdf',
    pdfName: 'DWG-4410-TUBE.pdf',
    sheetUrl: '/samples/RFQ-4410-SPEC.xlsx',
    sheetName: 'RFQ-4410-SPEC.xlsx',
  },
  {
    id: 'frame',
    label: '7820-FRAME',
    pdfUrl: '/samples/DWG-7820-FRAME.pdf',
    pdfName: 'DWG-7820-FRAME.pdf',
  },
  {
    id: 'block',
    label: '3090-BLOCK',
    pdfUrl: '/samples/DWG-3090-BLOCK.pdf',
    pdfName: 'DWG-3090-BLOCK.pdf',
  },
  {
    id: 'shaft',
    label: '9150-SHAFT',
    pdfUrl: '/samples/DWG-9150-SHAFT.pdf',
    pdfName: 'DWG-9150-SHAFT.pdf',
  },
] as const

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
            min={min}
            max={max * 3}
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

  const [analysis, setAnalysis] = useState<QuoteAnalysisResponse | null>(null)
  const [matches, setMatches] = useState<HistoricalMatch[]>([])
  const [activeSampleId, setActiveSampleId] = useState<string>('tube')
  const [attachedSheetName, setAttachedSheetName] = useState<string | null>('RFQ-4410-SPEC.xlsx')
  const [busy, setBusy] = useState<boolean>(false)
  const [dragOver, setDragOver] = useState<boolean>(false)

  const [currency, setCurrency] = useState<'PLN' | 'EUR'>('PLN')
  const [fxRate] = useState<number>(4.32)
  const [vatEnabled, setVatEnabled] = useState<boolean>(false)
  const [freeIssue, setFreeIssue] = useState<boolean>(true)

  const [setupRate, setSetupRate] = useState<number>(170)
  const [camRate, setCamRate] = useState<number>(190)
  const [latheRate, setLatheRate] = useState<number>(195)
  const [millRate, setMillRate] = useState<number>(235)

  const [setupMin, setSetupMin] = useState<number>(45)
  const [progMin, setProgMin] = useState<number>(60)
  const [latheMin, setLatheMin] = useState<number>(3.7)
  const [millMin, setMillMin] = useState<number>(7.0)
  const [materialPln, setMaterialPln] = useState<number>(13.73)
  const [coopPln, setCoopPln] = useState<number>(0)
  const [scrapPct, setScrapPct] = useState<number>(3)
  const [marginPct, setMarginPct] = useState<number>(28)

  const [tiers, setTiers] = useState<number[]>([1, 5, 10, 15, 20, 50, 100])
  const [selectedQty, setSelectedQty] = useState<number>(20)
  const [newTierInput, setNewTierInput] = useState<string>('')

  const [savedCatId, setSavedCatId] = useState<string | null>(null)
  const [pushedWoId, setPushedWoId] = useState<string | null>(null)

  const applyParsedDefaults = useCallback((res: QuoteAnalysisResponse, sheetLabel: string | null) => {
    setAnalysis(res)
    setMatches(res.matches)
    setAttachedSheetName(sheetLabel)
    setSavedCatId(null)
    setPushedWoId(null)

    const d = res.parsed.defaults
    setSetupMin(d.setup_min)
    setProgMin(d.prog_min)
    setLatheMin(d.lathe_min)
    setMillMin(d.mill_min)
    setMaterialPln(d.material_pln)
    setFreeIssue(d.free_issue)
    setCoopPln(d.coop_days > 0 ? Number(Math.max(12, res.parsed.mass_kg * 3.2).toFixed(1)) : 0)
    const nextTiers = d.tiers.length > 0 ? d.tiers : [1, 5, 10, 25, 50, 100]
    setTiers(nextTiers)
    setSelectedQty(nextTiers.includes(20) ? 20 : nextTiers[Math.min(2, nextTiers.length - 1)])
  }, [])

  const loadSample = useCallback(
    async (sample: (typeof SAMPLES)[number]) => {
      setBusy(true)
      setActiveSampleId(sample.id)
      try {
        const pdfResp = await fetch(sample.pdfUrl)
        const pdfB64 = arrayBufferToBase64(await pdfResp.arrayBuffer())
        let sheetB64: string | undefined
        if ('sheetUrl' in sample && sample.sheetUrl) {
          const shResp = await fetch(sample.sheetUrl)
          sheetB64 = arrayBufferToBase64(await shResp.arrayBuffer())
        }
        const res = await analyzeIntakeFiles({
          data: {
            fileName: sample.pdfName,
            pdfBase64: pdfB64,
            sheetName: 'sheetName' in sample ? sample.sheetName : undefined,
            sheetBase64: sheetB64,
          },
        })
        applyParsedDefaults(res, 'sheetName' in sample && sample.sheetName ? sample.sheetName : null)
      } finally {
        setBusy(false)
      }
    },
    [applyParsedDefaults],
  )

  useEffect(() => {
    void loadSample(SAMPLES[0])
  }, [loadSample])

  const handleFilesUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    const arr = Array.from(fileList)
    const pdfFile = arr.find((f) => f.name.toLowerCase().endsWith('.pdf'))
    const sheetFile = arr.find((f) => /\.(xlsx|csv)$/i.test(f.name))

    if (!pdfFile && sheetFile && analysis) {
      setBusy(true)
      try {
        const currentSample = SAMPLES.find((s) => s.id === activeSampleId)
        if (currentSample) {
          const pdfResp = await fetch(currentSample.pdfUrl)
          const pdfB64 = arrayBufferToBase64(await pdfResp.arrayBuffer())
          const shB64 = arrayBufferToBase64(await sheetFile.arrayBuffer())
          const res = await analyzeIntakeFiles({
            data: {
              fileName: currentSample.pdfName,
              pdfBase64: pdfB64,
              sheetName: sheetFile.name,
              sheetBase64: shB64,
            },
          })
          applyParsedDefaults(res, sheetFile.name)
        }
      } finally {
        setBusy(false)
      }
      return
    }

    if (!pdfFile) return
    setBusy(true)
    setActiveSampleId('custom')
    try {
      const pdfB64 = arrayBufferToBase64(await pdfFile.arrayBuffer())
      const sheetB64 = sheetFile ? arrayBufferToBase64(await sheetFile.arrayBuffer()) : undefined
      const res = await analyzeIntakeFiles({
        data: {
          fileName: pdfFile.name,
          pdfBase64: pdfB64,
          sheetName: sheetFile?.name,
          sheetBase64: sheetB64,
        },
      })
      applyParsedDefaults(res, sheetFile?.name ?? null)
    } finally {
      setBusy(false)
    }
  }

  const fmtMoney = useCallback(
    (plnVal: number) => {
      const converted = currency === 'EUR' ? plnVal / fxRate : plnVal
      return converted.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    },
    [currency, fxRate],
  )

  const matrixRows = useMemo(() => {
    const oneTimePln = (setupMin / 60) * setupRate + (progMin / 60) * camRate
    const machPerPcPln = (latheMin / 60) * latheRate + (millMin / 60) * millRate
    const matAndCoopPln = (freeIssue ? 0 : materialPln) + coopPln
    const marginDivisor = Math.max(0.15, 1 - marginPct / 100)

    return tiers.map((qty) => {
      const q = Math.max(1, qty)
      const amortSetupPln = oneTimePln / q
      const scrapMultiplier = 1 + scrapPct / 100
      const baseCostPln = (amortSetupPln + machPerPcPln + matAndCoopPln) * scrapMultiplier
      const unitNetPln = baseCostPln / marginDivisor
      const unitGrossPln = unitNetPln * (vatEnabled ? 1.23 : 1)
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
    freeIssue,
    materialPln,
    coopPln,
    scrapPct,
    marginPct,
    vatEnabled,
    tiers,
  ])

  const selectedRow = useMemo(
    () => matrixRows.find((r) => r.qty === selectedQty) ?? matrixRows[0],
    [matrixRows, selectedQty],
  )

  const handleSaveCatalog = async () => {
    if (!analysis || !selectedRow) return
    setBusy(true)
    try {
      const res = await savePartToCatalog({
        data: {
          partNumber: analysis.parsed.part_number,
          customer: analysis.parsed.customer,
          material: analysis.parsed.material,
          category: analysis.parsed.category,
          dimensions: analysis.parsed.dimensions,
          massKg: analysis.parsed.mass_kg,
          setupMin,
          progMin,
          latheMin,
          millMin,
          unitPricePln: selectedRow.unitNetPln,
          vec: analysis.parsed.vec,
        },
      })
      setMatches(res.matches)
      setSavedCatId(res.id)
    } finally {
      setBusy(false)
    }
  }

  const handlePushToProduction = async () => {
    if (!analysis) return
    setBusy(true)
    try {
      const machineType: 'lathe' | 'mill' = latheMin > millMin ? 'lathe' : 'mill'
      const cycleMin = Number(Math.max(0.5, latheMin + millMin).toFixed(1))
      const res = await pushQuoteToProduction({
        data: {
          partNumber: analysis.parsed.part_number,
          customer: analysis.parsed.customer,
          material: analysis.parsed.material,
          machineType,
          qty: selectedQty,
          setupMin,
          cycleMin,
          steelLeadDays: analysis.parsed.defaults.steel_lead_days,
          coopDays: coopPln > 0 ? Math.max(3, analysis.parsed.defaults.coop_days) : 0,
        },
      })
      setPushedWoId(res.woId)
    } finally {
      setBusy(false)
    }
  }

  const handleExportCsv = () => {
    if (!analysis) return
    const headers = [
      'Part',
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
        analysis.parsed.part_number,
        analysis.parsed.material,
        r.qty,
        (currency === 'EUR' ? r.amortSetupPln / fxRate : r.amortSetupPln).toFixed(2),
        (currency === 'EUR' ? r.machPerPcPln / fxRate : r.machPerPcPln).toFixed(2),
        (currency === 'EUR' ? r.matAndCoopPln / fxRate : r.matAndCoopPln).toFixed(2),
        (currency === 'EUR' ? r.unitNetPln / fxRate : r.unitNetPln).toFixed(2),
        (currency === 'EUR' ? r.totalNetPln / fxRate : r.totalNetPln).toFixed(2),
      ].join(','),
    )
    const blob = new Blob([[headers.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `QUOTE_${analysis.parsed.part_number}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const parsed = analysis?.parsed

  return (
    <div className="mx-auto max-w-[1380px] space-y-5">
      {/* Quiet Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex items-baseline gap-3">
          <h1 className="text-base font-semibold tracking-tight">{t('Kalkulacja detalu', 'Part Quoting')}</h1>
          {parsed && (
            <span className="font-mono text-xs text-muted-foreground">
              {parsed.part_number} · {parsed.material} · {parsed.mass_kg} kg
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {busy && <Badge variant="warning">{t('Przeliczanie...', 'Calculating...')}</Badge>}
          {analysis && (
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground">
                  {t('Dane odczytu', 'Parser Log')}
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[80vh] overflow-y-auto space-y-3">
                <DialogTitle className="text-sm font-medium">{t('Dane z rysunku PDF / XLSX', 'Extracted Drawing Data')}</DialogTitle>
                <pre className="rounded-md border border-border bg-background p-3 font-mono text-xs overflow-x-auto leading-relaxed">
                  {JSON.stringify(analysis.parsed, null, 2)}
                </pre>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN */}
        <div className="space-y-4 lg:col-span-5">
          {/* File Dropzone + Sample Drawings */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{t('Dokumentacja techniczna', 'Technical Drawing')}</span>
              {attachedSheetName && (
                <Badge variant="outline" className="font-mono text-[11px] gap-1">
                  <FileSpreadsheet className="h-3 w-3 text-emerald-500" />
                  {attachedSheetName}
                </Badge>
              )}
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
                    {parsed ? parsed.filename : t('Upuść rysunek PDF lub arkusz zapytania', 'Drop drawing PDF or RFQ sheet')}
                  </div>
                  <div className="text-[11px] text-muted-foreground">PDF, XLSX, CSV</div>
                </div>
              </div>
              <Button variant="secondary" size="sm" type="button" className="shrink-0">
                {t('Wybierz plik', 'Browse')}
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

            <div className="flex flex-wrap items-center gap-1.5">
              {SAMPLES.map((s) => {
                const active = activeSampleId === s.id
                return (
                  <div key={s.id} className="inline-flex items-center rounded-md border border-border overflow-hidden">
                    <button
                      type="button"
                      onClick={() => void loadSample(s)}
                      className={cn(
                        'px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer',
                        active
                          ? 'bg-primary text-primary-foreground font-medium'
                          : 'bg-background text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {s.label}
                    </button>
                    <a
                      href={s.pdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      title={t('Otwórz PDF', 'Open PDF')}
                      className="border-l border-border bg-background px-1.5 py-1 text-muted-foreground hover:text-foreground"
                    >
                      <FileText className="h-3 w-3" />
                    </a>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Extracted Specification */}
          {parsed && (
            <div className="rounded-lg border border-border bg-card p-4 space-y-3">
              <span className="text-sm font-medium block">{t('Specyfikacja detalu', 'Part Specification')}</span>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="rounded-md border border-border bg-background px-2.5 py-2">
                  <div className="text-[11px] text-muted-foreground">{t('Nr rysunku', 'Drawing No.')}</div>
                  <div className="font-mono text-xs font-medium truncate">{parsed.part_number}</div>
                </div>
                <div className="rounded-md border border-border bg-background px-2.5 py-2">
                  <div className="text-[11px] text-muted-foreground">{t('Klient', 'Account')}</div>
                  <div className="font-mono text-xs font-medium truncate">{parsed.customer}</div>
                </div>
                <div className="rounded-md border border-border bg-background px-2.5 py-2">
                  <div className="text-[11px] text-muted-foreground">{t('Gatunek materiału', 'Material')}</div>
                  <div className="font-mono text-xs font-medium">{parsed.material}</div>
                </div>
                <div className="rounded-md border border-border bg-background px-2.5 py-2 col-span-2">
                  <div className="text-[11px] text-muted-foreground">{t('Wymiary / Złożenie', 'Dimensions')}</div>
                  <div className="font-mono text-xs font-medium truncate">{parsed.dimensions}</div>
                </div>
                <div className="rounded-md border border-border bg-background px-2.5 py-2">
                  <div className="text-[11px] text-muted-foreground">{t('Masa / Powierzchnia', 'Mass / Finish')}</div>
                  <div className="font-mono text-xs font-medium">
                    {parsed.mass_kg} kg · {parsed.surface_ra}
                  </div>
                </div>
              </div>

              {(parsed.discrepancies.length > 0 || parsed.warnings.length > 0) && (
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
                  {parsed.warnings
                    .filter((w) => !w.startsWith('Spec conflict'))
                    .map((w) => (
                      <div
                        key={w}
                        className="flex items-center gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-600 dark:text-rose-400"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{w}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* Similar Historical Parts */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <span className="text-sm font-medium">{t('Podobne realizacje z bazy', 'Similar Past Parts')}</span>
              <Button
                variant={savedCatId ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => void handleSaveCatalog()}
                disabled={busy || !parsed}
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
                    <span>{t('Zapisz do bazy', 'Save to Catalog')}</span>
                  </>
                )}
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-background/50 text-[11px] text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2 font-medium">{t('Detal', 'Part')}</th>
                    <th className="px-2.5 py-2 font-medium">{t('Materiał', 'Material')}</th>
                    <th className="px-2.5 py-2 text-right font-medium">{t('Cykl', 'Cycle')}</th>
                    <th className="px-2.5 py-2 text-right font-medium">{t('Zgodność', 'Match')}</th>
                    <th className="px-3 py-2 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {matches.map((m) => (
                    <tr key={m.id} className="hover:bg-secondary/40 transition-colors">
                      <td className="px-3.5 py-2">
                        <div className="font-mono font-medium">{m.part_number}</div>
                        <div className="text-[11px] text-muted-foreground">{m.dimensions}</div>
                      </td>
                      <td className="px-2.5 py-2 font-mono">{m.material}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                        {(m.lathe_min + m.mill_min).toFixed(1)} min
                      </td>
                      <td className="px-2.5 py-2 text-right">
                        <Badge
                          variant={m.similarity_pct >= 92 ? 'success' : 'outline'}
                          className="font-mono tabular-nums"
                        >
                          {m.similarity_pct.toFixed(0)}%
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right">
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
                          {t('Wczytaj czasy', 'Apply')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-4 lg:col-span-7">
          {/* Adjustable Rates & Times */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <span className="text-sm font-medium">{t('Stawki i czasy technologiczne', 'Rates & Machining Times')}</span>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                  <Switch checked={freeIssue} onCheckedChange={setFreeIssue} />
                  <span>{t('Materiał powierzony', 'Customer Material')}</span>
                </label>

                <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                  <Switch checked={vatEnabled} onCheckedChange={setVatEnabled} />
                  <span>VAT 23%</span>
                </label>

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

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2"
                  title={t('Przywróć domyślne', 'Reset defaults')}
                  onClick={() => {
                    if (analysis) applyParsedDefaults(analysis, attachedSheetName)
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <ParamControl
                label={t('Stawka uzbrojenia', 'Setup Rate')}
                unit="PLN/h"
                value={setupRate}
                min={80}
                max={350}
                step={5}
                onChange={setSetupRate}
              />
              <ParamControl
                label={t('Stawka CAM', 'CAM Rate')}
                unit="PLN/h"
                value={camRate}
                min={80}
                max={400}
                step={5}
                onChange={setCamRate}
              />
              <ParamControl
                label={t('Tokarka CNC', 'CNC Lathe Rate')}
                unit="PLN/h"
                value={latheRate}
                min={100}
                max={420}
                step={5}
                onChange={setLatheRate}
              />
              <ParamControl
                label={t('Frezarka CNC', 'CNC Mill Rate')}
                unit="PLN/h"
                value={millRate}
                min={120}
                max={500}
                step={5}
                onChange={setMillRate}
              />
              <ParamControl
                label={t('Czas uzbrojenia', 'Setup Time')}
                unit="min"
                value={setupMin}
                min={0}
                max={240}
                step={5}
                onChange={setSetupMin}
              />
              <ParamControl
                label={t('Programowanie CAM', 'CAM Time')}
                unit="min"
                value={progMin}
                min={0}
                max={300}
                step={5}
                onChange={setProgMin}
              />
              <ParamControl
                label={t('Toczenie / szt.', 'Turning / pc')}
                unit="min"
                value={latheMin}
                min={0}
                max={90}
                step={0.1}
                onChange={setLatheMin}
              />
              <ParamControl
                label={t('Frezowanie / szt.', 'Milling / pc')}
                unit="min"
                value={millMin}
                min={0}
                max={150}
                step={0.1}
                onChange={setMillMin}
              />
              <ParamControl
                label={t('Surowiec / szt.', 'Raw Material / pc')}
                unit="PLN"
                value={materialPln}
                min={0}
                max={1200}
                step={0.5}
                disabled={freeIssue}
                onChange={setMaterialPln}
              />
              <ParamControl
                label={t('Kooperacja / szt.', 'External Process / pc')}
                unit="PLN"
                value={coopPln}
                min={0}
                max={400}
                step={1}
                onChange={setCoopPln}
              />
              <ParamControl
                label={t('Naddatek / odpad', 'Scrap Allowance')}
                unit="%"
                value={scrapPct}
                min={0}
                max={25}
                step={0.5}
                onChange={setScrapPct}
              />
              <ParamControl
                label={t('Marża', 'Margin')}
                unit="%"
                value={marginPct}
                min={0}
                max={65}
                step={1}
                onChange={setMarginPct}
              />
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
                  <span className="font-mono font-semibold">{selectedQty} {t('szt.', 'pcs')}</span>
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
                <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={!parsed}>
                  <Download className="h-3.5 w-3.5" />
                  <span>{t('Eksport CSV', 'Export CSV')}</span>
                </Button>

                {pushedWoId ? (
                  <Button variant="default" size="sm" onClick={() => void navigate({ to: '/production' })}>
                    <Check className="h-3.5 w-3.5" />
                    <span>{t('Otwórz w harmonogramie', 'View in Schedule')} ({pushedWoId})</span>
                  </Button>
                ) : (
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => void handlePushToProduction()}
                    disabled={busy || !parsed}
                  >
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
