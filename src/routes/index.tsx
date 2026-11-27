import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Clock,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Layers,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { UndoToast, useDelayedBusy } from '#/components/ui/feedback'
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
  restoreIntakeDocument,
  savePartToCatalog,
  saveShopConfig,
  selectIntakeDocument,
  syncQuoteToGhl,
  updateDocumentSpec,
  type BomLineItem,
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
            className="w-16 rounded border border-border bg-background px-1.5 py-0.5 text-right font-mono text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <span className="w-10 font-mono text-[11px] text-muted-foreground">{unit}</span>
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
  const [rccpLeadDays, setRccpLeadDays] = useState<number>(5)
  const [rccpSummary, setRccpSummary] = useState<{ lathe: number; mill: number; fab: number }>({
    lathe: 0.4,
    mill: 0.6,
    fab: 0.5,
  })
  const [showPdfPreview, setShowPdfPreview] = useState<boolean>(true)
  const [busy, setBusy] = useState<boolean>(false)
  const showBusy = useDelayedBusy(busy)
  const [dragOver, setDragOver] = useState<boolean>(false)

  // Undo state for optimistic document deletion
  const [deletedDocBackup, setDeletedDocBackup] = useState<IntakeDocumentSummary | null>(null)

  // Editable Part Spec Inputs
  const [specPartNo, setSpecPartNo] = useState<string>('RYS-NOWY')
  const [specCustomer, setSpecCustomer] = useState<string>('KTR-104')
  const [specMaterial, setSpecMaterial] = useState<string>('S355')
  const [specDims, setSpecDims] = useState<string>('100x50x20 mm')
  const [specMass, setSpecMass] = useState<number>(0.5)
  const [specRa, setSpecRa] = useState<string>('Ra 3.2')

  // Dynamic BOM / Extra Operations (open to any assembly or custom step)
  const [bomItems, setBomItems] = useState<BomLineItem[]>([])

  // Commercial, DHL & Rate Controls
  const [currency, setCurrency] = useState<'PLN' | 'EUR'>('PLN')
  const [fxRate, setFxRate] = useState<number>(4.32)
  const [vatEnabled, setVatEnabled] = useState<boolean>(false)
  const [vatPct, setVatPct] = useState<number>(23)
  const [freeIssue, setFreeIssue] = useState<boolean>(false)
  const [dhlEnabled, setDhlEnabled] = useState<boolean>(false)
  const [dhlUpTo5Kg, setDhlUpTo5Kg] = useState<number>(29)
  const [dhlUpTo15Kg, setDhlUpTo15Kg] = useState<number>(42)
  const [dhlUpTo31Kg, setDhlUpTo31Kg] = useState<number>(58)
  const [dhlPalletPln, setDhlPalletPln] = useState<number>(195)

  const [setupRate, setSetupRate] = useState<number>(170)
  const [camRate, setCamRate] = useState<number>(190)
  const [latheRate, setLatheRate] = useState<number>(195)
  const [millRate, setMillRate] = useState<number>(235)
  const [cuttingRate, setCuttingRate] = useState<number>(260)
  const [bendingRate, setBendingRate] = useState<number>(195)
  const [weldingRate, setWeldingRate] = useState<number>(185)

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
  const [leadDays, setLeadDays] = useState<number>(7)

  const [tiers, setTiers] = useState<number[]>([1, 5, 10, 20, 50, 100])
  const [selectedQty, setSelectedQty] = useState<number>(20)
  const [newTierInput, setNewTierInput] = useState<string>('')

  const [savedCatId, setSavedCatId] = useState<string | null>(null)
  const [pushedWoId, setPushedWoId] = useState<string | null>(null)
  const [ghlStageSynced, setGhlStageSynced] = useState<string | null>(null)

  const applyWorkspace = useCallback((ws: QuoteWorkspaceResponse, applyShopRates = false) => {
    setDocuments(ws.documents)
    setActiveDoc(ws.activeDoc)
    setMatches(ws.matches)
    setRccpLeadDays(ws.rccp.suggested_lead_days)
    setRccpSummary({
      lathe: ws.rccp.lathe_backlog_days,
      mill: ws.rccp.mill_backlog_days,
      fab: ws.rccp.fab_backlog_days,
    })
    setSavedCatId(null)
    setPushedWoId(null)
    setGhlStageSynced(null)

    if (applyShopRates) {
      setSetupRate(ws.shopConfig.setupRate)
      setCamRate(ws.shopConfig.camRate)
      setLatheRate(ws.shopConfig.latheRate)
      setMillRate(ws.shopConfig.millRate)
      setCuttingRate(ws.shopConfig.cuttingRate ?? 260)
      setBendingRate(ws.shopConfig.bendingRate ?? 195)
      setWeldingRate(ws.shopConfig.weldingRate ?? 185)
      setDhlUpTo5Kg(ws.shopConfig.dhlUpTo5Kg ?? 29)
      setDhlUpTo15Kg(ws.shopConfig.dhlUpTo15Kg ?? 42)
      setDhlUpTo31Kg(ws.shopConfig.dhlUpTo31Kg ?? 58)
      setDhlPalletPln(ws.shopConfig.dhlPalletPln ?? 195)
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
      setBomItems(p.bom_items || [])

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
      setCoopPln(d.coop_days > 0 && (!p.bom_items || p.bom_items.length === 0) ? Number(Math.max(12, p.mass_kg * 3.2).toFixed(1)) : 0)
      const estLead = Math.max(ws.rccp.suggested_lead_days, d.steel_lead_days + d.coop_days + 2)
      setLeadDays(estLead)
      const nextTiers = d.tiers.length > 0 ? d.tiers : [1, 5, 10, 20, 50, 100]
      setTiers(nextTiers)
      setSelectedQty(nextTiers.includes(20) ? 20 : nextTiers[Math.min(1, nextTiers.length - 1)])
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
    const cadOrPdfFile =
      arr.find((f) => /\.(pdf|step|stp|dxf)$/i.test(f.name)) ?? arr[0]
    const sheetFile = arr.find((f) => /\.(xlsx|csv)$/i.test(f.name) && f !== cadOrPdfFile)

    if (!cadOrPdfFile) return
    setBusy(true)
    try {
      const mainB64 = arrayBufferToBase64(await cadOrPdfFile.arrayBuffer())
      const sheetB64 = sheetFile ? arrayBufferToBase64(await sheetFile.arrayBuffer()) : undefined
      const ws = await analyzeIntakeFiles({
        data: {
          fileName: cadOrPdfFile.name,
          pdfBase64: mainB64,
          sheetName: sheetFile?.name,
          sheetBase64: sheetB64,
        },
      })
      applyWorkspace(ws, false)
      setShowPdfPreview(Boolean(ws.activeDoc?.pdf_view_url))
    } finally {
      setBusy(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleCommitSpecEdits = async (overrideBom?: BomLineItem[]) => {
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
        bomItems: overrideBom ?? bomItems,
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

  const rateByProcess = useCallback(
    (proc: BomLineItem['process']) => {
      switch (proc) {
        case 'turning':
          return latheRate
        case 'milling':
          return millRate
        case 'cutting':
          return cuttingRate
        case 'bending':
          return bendingRate
        case 'welding':
          return weldingRate
        default:
          return weldingRate
      }
    },
    [latheRate, millRate, cuttingRate, bendingRate, weldingRate],
  )

  const bomTotalsPerAssembly = useMemo(() => {
    let extraMachPln = 0
    let extraMatCoopPln = 0
    let extraCycleMin = 0
    for (const item of bomItems) {
      const q = Math.max(0, item.qty)
      const timePln = (Math.max(0, item.unit_min) / 60) * rateByProcess(item.process) * q
      const directPln = Math.max(0, item.unit_cost_pln) * q
      extraMachPln += timePln
      extraMatCoopPln += freeIssue && item.process === 'material' ? 0 : directPln
      extraCycleMin += Math.max(0, item.unit_min) * q
    }
    return { extraMachPln, extraMatCoopPln, extraCycleMin }
  }, [bomItems, rateByProcess, freeIssue])

  const calcDhlBatchPln = useCallback(
    (batchQty: number) => {
      if (!dhlEnabled) return 0
      const totalKg = Math.max(0.1, batchQty * specMass)
      if (totalKg <= 5) return dhlUpTo5Kg
      if (totalKg <= 15) return dhlUpTo15Kg
      if (totalKg <= 31.5) return dhlUpTo31Kg
      const pallets = Math.max(1, Math.ceil(totalKg / 450))
      return pallets * dhlPalletPln
    },
    [dhlEnabled, specMass, dhlUpTo5Kg, dhlUpTo15Kg, dhlUpTo31Kg, dhlPalletPln],
  )

  const matrixRows = useMemo(() => {
    const oneTimePln = (setupMin / 60) * setupRate + (progMin / 60) * camRate
    const machPerPcPln =
      (latheMin / 60) * latheRate +
      (millMin / 60) * millRate +
      (cuttingMin / 60) * cuttingRate +
      (bendingMin / 60) * bendingRate +
      (weldingMin / 60) * weldingRate +
      bomTotalsPerAssembly.extraMachPln
    const matAndCoopPln = (freeIssue ? 0 : materialPln) + coopPln + bomTotalsPerAssembly.extraMatCoopPln
    const marginDivisor = Math.max(0.05, 1 - Math.min(95, marginPct) / 100)
    const vatMult = vatEnabled ? 1 + Math.max(0, vatPct) / 100 : 1

    return tiers.map((qty) => {
      const q = Math.max(1, qty)
      const amortSetupPln = oneTimePln / q
      const dhlBatchPln = calcDhlBatchPln(q)
      const dhlPerPcPln = dhlBatchPln / q
      const scrapMultiplier = 1 + scrapPct / 100
      const baseCostPln = (amortSetupPln + machPerPcPln + matAndCoopPln) * scrapMultiplier
      const unitNetPln = baseCostPln / marginDivisor + dhlPerPcPln
      const unitGrossPln = unitNetPln * vatMult
      const totalNetPln = unitNetPln * q
      return {
        qty: q,
        amortSetupPln,
        machPerPcPln,
        matAndCoopPln,
        dhlBatchPln,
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
    bomTotalsPerAssembly,
    freeIssue,
    materialPln,
    coopPln,
    calcDhlBatchPln,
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
          millMin: Number((millMin + cuttingMin + bendingMin + weldingMin + bomTotalsPerAssembly.extraCycleMin).toFixed(1)),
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

  const handleSyncGhlStage = async (stage: 'Do akceptacji technologa' | 'Oferta zatwierdzona do wysyłki') => {
    if (!selectedRow) return
    setBusy(true)
    try {
      const res = await syncQuoteToGhl({
        data: {
          partNumber: specPartNo,
          customer: specCustomer,
          material: specMaterial,
          selectedQty,
          unitNetPln: Number(selectedRow.unitNetPln.toFixed(2)),
          totalNetPln: Number(selectedRow.totalNetPln.toFixed(2)),
          dhlPln: Number(selectedRow.dhlBatchPln.toFixed(2)),
          leadDays,
          currency,
          stage,
          tiersSummary: matrixRows.map((r) => ({
            qty: r.qty,
            unitNet: Number(r.unitNetPln.toFixed(2)),
            totalNet: Number(r.totalNetPln.toFixed(2)),
          })),
        },
      })
      setGhlStageSynced(res.stage)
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
        ['welding', weldingMin + bomTotalsPerAssembly.extraCycleMin],
      ]
      candidates.sort((a, b) => b[1] - a[1])
      const machineType = candidates[0][1] > 0 ? candidates[0][0] : 'mill'
      const cycleMin = Number(
        Math.max(0.5, latheMin + millMin + cuttingMin + bendingMin + weldingMin + bomTotalsPerAssembly.extraCycleMin).toFixed(1),
      )
      const res = await pushQuoteToProduction({
        data: {
          partNumber: specPartNo,
          customer: specCustomer,
          material: specMaterial,
          machineType,
          qty: selectedQty,
          setupMin,
          cycleMin,
          steelLeadDays: activeDoc?.parsed.defaults.steel_lead_days ?? 7,
          coopDays: coopPln > 0 || bomItems.some((b) => b.process === 'coating') ? 5 : 0,
          dueDays: leadDays,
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
      'Indeks',
      'Kontrahent',
      'Material',
      'Ilosc_szt',
      `Przygotowanie_${currency}`,
      `Obrobka_${currency}`,
      `Material_Kooperacja_${currency}`,
      `Kurier_DHL_${currency}`,
      `Cena_jedn_netto_${currency}`,
      `Wartosc_netto_${currency}`,
      'Termin_dni_rob',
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
        (currency === 'EUR' ? r.dhlBatchPln / safeFx : r.dhlBatchPln).toFixed(2),
        (currency === 'EUR' ? r.unitNetPln / safeFx : r.unitNetPln).toFixed(2),
        (currency === 'EUR' ? r.totalNetPln / safeFx : r.totalNetPln).toFixed(2),
        leadDays,
      ].join(','),
    )
    const blob = new Blob([[headers.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `KOSZTORYS_${specPartNo}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const addBomRow = () => {
    const next: BomLineItem[] = [
      ...bomItems,
      {
        id: `POZ-${Date.now().toString(36).slice(-4).toUpperCase()}`,
        name: t('Nowa operacja / podzespół', 'Custom component / step'),
        process: 'welding',
        qty: 1,
        unit_min: 5,
        unit_cost_pln: 0,
        notes: '',
      },
    ]
    setBomItems(next)
    void handleCommitSpecEdits(next)
  }

  const updateBomRow = (id: string, patch: Partial<BomLineItem>) => {
    const next = bomItems.map((b) => (b.id === id ? { ...b, ...patch } : b))
    setBomItems(next)
  }

  const removeBomRow = (id: string) => {
    const next = bomItems.filter((b) => b.id !== id)
    setBomItems(next)
    void handleCommitSpecEdits(next)
  }

  const parsed = activeDoc?.parsed

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="text-base font-semibold tracking-tight">{t('Karta materiałowa i kosztorys', 'Costing & Material Card')}</h1>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {specPartNo} / {specMaterial} / {specMass} kg
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs">
            <Clock className="h-3.5 w-3.5 text-primary" />
            <span className="text-muted-foreground">{t('Dostępny termin wg obciążenia hali', 'Rough-Cut Lead Time')}:</span>
            <input
              type="number"
              min={1}
              max={90}
              value={leadDays}
              onChange={(e) => setLeadDays(Math.max(1, parseInt(e.target.value, 10) || rccpLeadDays))}
              className="w-11 rounded border border-border bg-background px-1 py-0.5 text-right font-mono text-xs font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <span className="font-mono text-[11px] text-muted-foreground">{t('dni rob.', 'work days')}</span>
          </div>

          {showBusy && <Badge variant="outline">{t('Przeliczanie...', 'Updating...')}</Badge>}

          {activeDoc?.pdf_view_url && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setShowPdfPreview((v) => !v)}
            >
              {showPdfPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{showPdfPreview ? t('Ukryj rysunek', 'Hide drawing') : t('Podgląd rysunku', 'Show drawing')}</span>
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN: INTAKE, DRAWING PREVIEW, SPEC & HISTORICAL KNOWLEDGE BASE */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{t('Dokumentacja zapytania', 'Inquiry Files')}</span>
              <div className="flex items-center gap-1.5">
                {parsed?.file_format && (
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {parsed.file_format}
                  </Badge>
                )}
                {activeDoc?.sheet_name && (
                  <Badge variant="outline" className="font-mono text-[11px] gap-1">
                    <FileSpreadsheet className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    {activeDoc.sheet_name}
                  </Badge>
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
                'flex items-center justify-between gap-3 rounded-md border border-dashed px-3.5 py-3 transition-colors',
                dragOver ? 'border-primary bg-secondary/70' : 'border-border bg-background/60 hover:bg-secondary/40',
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Upload className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="truncate">
                  <div className="text-xs font-medium truncate">
                    {t('Dodaj rysunek PDF, model 3D STEP, kontur DXF lub arkusz XLSX', 'Drop PDF, 3D STEP, DXF, or RFQ XLSX')}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {t('Automatyczny odczyt gabarytów, gatunku stali i tabeli ilości', 'Extracts envelope, alloy grade, and quantity breaks')}
                  </div>
                </div>
              </div>
              <Button variant="secondary" size="sm" type="button" className="shrink-0">
                {t('Wybierz pliki', 'Browse')}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.step,.stp,.dxf,.xlsx,.csv"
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
                          'px-2.5 py-1 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          isAct
                            ? 'bg-primary text-primary-foreground font-medium'
                            : 'bg-background text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {doc.label}
                      </button>
                      {doc.pdf_view_url && (
                        <a
                          href={doc.pdf_view_url}
                          target="_blank"
                          rel="noreferrer"
                          title={t('Otwórz plik w nowym oknie', 'Open file in new tab')}
                          className="border-l border-border bg-background px-1.5 py-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <button
                        type="button"
                        title={t('Usuń pozycję', 'Remove document')}
                        onClick={async () => {
                          setDeletedDocBackup(doc)
                          setBusy(true)
                          try {
                            const ws = await deleteIntakeDocument({ data: { docId: doc.id } })
                            applyWorkspace(ws, false)
                          } finally {
                            setBusy(false)
                          }
                        }}
                        className="border-l border-border bg-background px-1.5 py-1 text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {activeDoc?.pdf_view_url && showPdfPreview && (
            <div className="rounded-lg border border-border bg-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-3.5 py-2 text-xs">
                <span className="font-mono font-medium truncate">{activeDoc.pdf_name}</span>
                <a
                  href={activeDoc.pdf_view_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <span>{t('Pełny widok', 'Full screen')}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <iframe
                key={activeDoc.pdf_view_url}
                src={activeDoc.pdf_view_url}
                title={activeDoc.pdf_name}
                className="w-full h-[265px] bg-zinc-900"
              />
            </div>
          )}

          {/* Specification Fields */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{t('Parametry techniczne detalu', 'Technical Parameters')}</span>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {t('Obciążenie hali', 'Backlog')}: T {rccpSummary.lathe}d / F {rccpSummary.mill}d
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <label className="rounded-md border border-border bg-background px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-ring">
                <span className="text-[11px] text-muted-foreground block">{t('Indeks / Nr rys.', 'Drawing No.')}</span>
                <input
                  value={specPartNo}
                  onChange={(e) => setSpecPartNo(e.target.value)}
                  onBlur={() => void handleCommitSpecEdits()}
                  className="w-full bg-transparent font-mono text-xs font-medium focus:outline-none"
                />
              </label>

              <label className="rounded-md border border-border bg-background px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-ring">
                <span className="text-[11px] text-muted-foreground block">{t('Kod kontrahenta', 'Contractor Code')}</span>
                <input
                  value={specCustomer}
                  onChange={(e) => setSpecCustomer(e.target.value)}
                  onBlur={() => void handleCommitSpecEdits()}
                  className="w-full bg-transparent font-mono text-xs font-medium focus:outline-none"
                />
              </label>

              <label className="rounded-md border border-border bg-background px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-ring">
                <span className="text-[11px] text-muted-foreground block">{t('Gatunek materiału', 'Alloy Grade')}</span>
                <input
                  value={specMaterial}
                  onChange={(e) => setSpecMaterial(e.target.value)}
                  onBlur={() => void handleCommitSpecEdits()}
                  className="w-full bg-transparent font-mono text-xs font-medium focus:outline-none"
                />
              </label>

              <label className="rounded-md border border-border bg-background px-2.5 py-1.5 col-span-2 focus-within:ring-2 focus-within:ring-ring">
                <span className="text-[11px] text-muted-foreground block">{t('Gabaryt / Przygotówka', 'Envelope / Blank')}</span>
                <input
                  value={specDims}
                  onChange={(e) => setSpecDims(e.target.value)}
                  onBlur={() => void handleCommitSpecEdits()}
                  className="w-full bg-transparent font-mono text-xs font-medium focus:outline-none"
                />
              </label>

              <label className="rounded-md border border-border bg-background px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-ring">
                <span className="text-[11px] text-muted-foreground block">{t('Masa jedn. (kg)', 'Unit Mass (kg)')}</span>
                <input
                  type="number"
                  step="0.01"
                  min={0.001}
                  value={specMass}
                  onChange={(e) => setSpecMass(parseFloat(e.target.value) || 0)}
                  onBlur={() => void handleCommitSpecEdits()}
                  className="w-full bg-transparent font-mono text-xs font-medium tabular-nums focus:outline-none"
                />
              </label>
            </div>

            {parsed && (parsed.discrepancies.length > 0 || parsed.warnings.length > 0) && (
              <div className="space-y-1.5 pt-1">
                {parsed.discrepancies.map((d) => (
                  <div
                    key={d.field}
                    className="flex items-center justify-between gap-2 rounded-md border border-l-4 border-amber-500/40 border-l-amber-500 bg-amber-500/10 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>{d.field}</span>
                    </div>
                    <span className="font-mono text-[11px] text-amber-800 dark:text-amber-200">
                      {d.pdf_value} ≠ {d.rfq_value}
                    </span>
                  </div>
                ))}
                {parsed.warnings.map((w) => (
                  <div
                    key={w}
                    className="flex items-center gap-2 rounded-md border border-l-4 border-amber-500/40 border-l-amber-500 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-300"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Past Realizations Knowledge Base (with Quoted vs Actual Post-Production Feedback!) */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <span className="text-sm font-medium">{t('Baza wcześniejszych realizacji', 'Past Realizations Knowledge Base')}</span>
              <Button
                variant={savedCatId ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => void handleSaveCatalog()}
                disabled={busy}
                className="h-7 px-2.5 text-xs"
              >
                {savedCatId ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    <span>{t('W bazie', 'Saved')}</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3 w-3" />
                    <span>{t('Dodaj do bazy', 'Save to KB')}</span>
                  </>
                )}
              </Button>
            </div>

            {matches.length === 0 ? (
              <div className="p-4 text-xs text-muted-foreground">
                {t('Brak zapisanych realizacji w katalogu. Użyj „Dodaj do bazy”, aby zapisać bieżącą kalkulację.', 'No historical parts stored yet. Save the current calculation to start building the catalog.')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-background/60 text-[11px] text-muted-foreground">
                    <tr>
                      <th className="px-3.5 py-2 font-medium">{t('Indeks', 'Part')}</th>
                      <th className="px-2 py-2 font-medium">{t('Mat.', 'Mat.')}</th>
                      <th className="px-2 py-2 text-right font-medium">{t('Oferta / Realny', 'Quoted / Actual')}</th>
                      <th className="px-2 py-2 text-right font-medium">{t('Podobieństwo', 'Match')}</th>
                      <th className="px-2.5 py-2 text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {matches.map((m) => {
                      const overrun = m.actual_cnc_min !== null && m.actual_cnc_min > m.quoted_cnc_min * 1.08
                      return (
                        <tr key={m.id} className="transition-colors hover:bg-secondary/40">
                          <td className="px-3.5 py-2">
                            <div className="font-mono font-medium">{m.part_number}</div>
                            <div className="text-[11px] text-muted-foreground">{m.dimensions}</div>
                          </td>
                          <td className="px-2 py-2 font-mono">{m.material}</td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums">
                            <div>{m.quoted_cnc_min.toFixed(1)}m</div>
                            {m.actual_cnc_min !== null && (
                              <div
                                className={cn(
                                  'text-[11px]',
                                  overrun
                                    ? 'text-amber-600 dark:text-amber-400 font-medium'
                                    : 'text-emerald-600 dark:text-emerald-400',
                                )}
                              >
                                {t('real', 'act')}: {m.actual_cnc_min.toFixed(1)}m
                              </div>
                            )}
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
                                  setProgMin(m.actual_prog_min ?? m.prog_min)
                                  if (m.actual_cnc_min !== null && m.quoted_cnc_min > 0) {
                                    const scale = m.actual_cnc_min / m.quoted_cnc_min
                                    setLatheMin(Number((m.lathe_min * scale).toFixed(1)))
                                    setMillMin(Number((m.mill_min * scale).toFixed(1)))
                                  } else {
                                    setLatheMin(m.lathe_min)
                                    setMillMin(m.mill_min)
                                  }
                                }}
                              >
                                {t('Wczytaj', 'Apply')}
                              </Button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await deleteCatalogPart({
                                    data: { id: m.id, vec: activeDoc?.parsed.vec },
                                  })
                                  setMatches(res.matches)
                                }}
                                className="rounded p-1 text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                title={t('Usuń z bazy', 'Delete record')}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: DYNAMIC BOM, RATES/TIMES, DHL & PRICE BREAK MATRIX */}
        <div className="space-y-4 lg:col-span-7">
          {/* Dynamic Multi-Row BOM / Custom Operations Table */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">
                  {t('Pozycje złożeniowe BOM i operacje dodatkowe', 'Assembly BOM & Custom Operations')}
                </span>
                {bomItems.length > 0 && (
                  <Badge variant="secondary" className="font-mono">
                    {bomItems.length}
                  </Badge>
                )}
              </div>
              <Button variant="outline" size="sm" className="h-7 text-xs" onClick={addBomRow}>
                <Plus className="h-3.5 w-3.5" />
                <span>{t('Dodaj wiersz', 'Add line')}</span>
              </Button>
            </div>

            {bomItems.length === 0 ? (
              <div className="px-4 py-3 text-xs text-muted-foreground">
                {t(
                  'Dla pojedynczego detalu CNC użyj suwaków poniżej. Przy konstrukcjach spawanych, wieloczęściowych lub kooperacji zewnętrznej kliknij „Dodaj wiersz”.',
                  'Use sliders below for single CNC parts, or click "Add line" to build multi-component welded/coated assemblies.',
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-background/60 text-[11px] text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">{t('Element / Operacja', 'Component / Process')}</th>
                      <th className="px-2 py-2 font-medium">{t('Gniazdo', 'Type')}</th>
                      <th className="px-2 py-2 text-right font-medium">{t('Szt.', 'Qty')}</th>
                      <th className="px-2 py-2 text-right font-medium">{t('Czas/szt. (m)', 'Min/pc')}</th>
                      <th className="px-2 py-2 text-right font-medium">{t('Koszt/szt. (PLN)', 'Cost/pc')}</th>
                      <th className="w-8 px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-mono tabular-nums">
                    {bomItems.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-1.5">
                          <input
                            value={item.name}
                            onChange={(e) => updateBomRow(item.id, { name: e.target.value })}
                            onBlur={() => void handleCommitSpecEdits()}
                            className="w-full min-w-[160px] rounded border border-border bg-background px-2 py-1 font-sans text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={item.process}
                            onChange={(e) => {
                              const nextProc = e.target.value as BomLineItem['process']
                              const next = bomItems.map((b) => (b.id === item.id ? { ...b, process: nextProc } : b))
                              setBomItems(next)
                              void handleCommitSpecEdits(next)
                            }}
                            className="rounded border border-border bg-background px-1.5 py-1 font-sans text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <option value="cutting">{t('Cięcie / Laser', 'Cutting')}</option>
                            <option value="bending">{t('Gięcie', 'Bending')}</option>
                            <option value="welding">{t('Spawalnia / Montaż', 'Welding')}</option>
                            <option value="milling">{t('Frezowanie', 'Milling')}</option>
                            <option value="turning">{t('Toczenie', 'Turning')}</option>
                            <option value="coating">{t('Lakiernia / Cynk / Hart.', 'Coating / Heat')}</option>
                            <option value="material">{t('Materiał', 'Material')}</option>
                            <option value="other">{t('Złączne / Inne', 'Hardware / Other')}</option>
                          </select>
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            min={1}
                            value={item.qty}
                            onChange={(e) => updateBomRow(item.id, { qty: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                            onBlur={() => void handleCommitSpecEdits()}
                            className="w-14 rounded border border-border bg-background px-1.5 py-1 text-right text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={item.unit_min}
                            onChange={(e) => updateBomRow(item.id, { unit_min: Math.max(0, parseFloat(e.target.value) || 0) })}
                            onBlur={() => void handleCommitSpecEdits()}
                            className="w-16 rounded border border-border bg-background px-1.5 py-1 text-right text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={item.unit_cost_pln}
                            onChange={(e) => updateBomRow(item.id, { unit_cost_pln: Math.max(0, parseFloat(e.target.value) || 0) })}
                            onBlur={() => void handleCommitSpecEdits()}
                            className="w-18 rounded border border-border bg-background px-1.5 py-1 text-right text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => removeBomRow(item.id)}
                            className="rounded p-1 text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Rates, Times, Material & Optional DHL */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <span className="text-sm font-medium">{t('Stawki gniazd, czasy operacji i narzuty', 'Workstation Rates, Cycle Times & Margins')}</span>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs">
                  <Switch checked={freeIssue} onCheckedChange={setFreeIssue} />
                  <span>{t('Materiał powierzony', 'Customer Material')}</span>
                </label>

                <label className="flex items-center gap-1.5 text-xs">
                  <Switch checked={dhlEnabled} onCheckedChange={setDhlEnabled} />
                  <Truck className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>{t('Transport DHL', 'DHL Shipping')}</span>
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
                    className="w-11 rounded border border-border bg-background px-1 py-0.5 text-right font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                          'rounded px-2 py-0.5 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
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
                      title="EUR/PLN"
                      onChange={(e) => {
                        const v = parseFloat(e.target.value) || 4.32
                        setFxRate(v)
                        persistRates({ fxRate: v })
                      }}
                      className="w-14 rounded border border-border bg-background px-1.5 py-0.5 text-right font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  )}
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2"
                  title={t('Przywróć wartości z rysunku', 'Reset from drawing')}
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

            {dhlEnabled && (
              <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-background/70 p-2.5 sm:grid-cols-4 text-xs">
                <label className="space-y-0.5">
                  <span className="text-[11px] text-muted-foreground block">DHL ≤ 5 kg (PLN)</span>
                  <input
                    type="number"
                    value={dhlUpTo5Kg}
                    onChange={(e) => {
                      const v = Math.max(0, parseFloat(e.target.value) || 0)
                      setDhlUpTo5Kg(v)
                      persistRates({ dhlUpTo5Kg: v })
                    }}
                    className="w-full rounded border border-border bg-card px-2 py-1 font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] text-muted-foreground block">DHL ≤ 15 kg (PLN)</span>
                  <input
                    type="number"
                    value={dhlUpTo15Kg}
                    onChange={(e) => {
                      const v = Math.max(0, parseFloat(e.target.value) || 0)
                      setDhlUpTo15Kg(v)
                      persistRates({ dhlUpTo15Kg: v })
                    }}
                    className="w-full rounded border border-border bg-card px-2 py-1 font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] text-muted-foreground block">DHL ≤ 31.5 kg (PLN)</span>
                  <input
                    type="number"
                    value={dhlUpTo31Kg}
                    onChange={(e) => {
                      const v = Math.max(0, parseFloat(e.target.value) || 0)
                      setDhlUpTo31Kg(v)
                      persistRates({ dhlUpTo31Kg: v })
                    }}
                    className="w-full rounded border border-border bg-card px-2 py-1 font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] text-muted-foreground block">{t('Paleta > 31.5 kg', 'Pallet > 31.5 kg')}</span>
                  <input
                    type="number"
                    value={dhlPalletPln}
                    onChange={(e) => {
                      const v = Math.max(0, parseFloat(e.target.value) || 0)
                      setDhlPalletPln(v)
                      persistRates({ dhlPalletPln: v })
                    }}
                    className="w-full rounded border border-border bg-card px-2 py-1 font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </label>
              </div>
            )}

            <div className="space-y-4">
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-muted-foreground">
                  {t('Stawki roboczogodzin gniazd', 'Workstation Hourly Rates')}
                </div>
                <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                  <ParamControl
                    label={t('Uzbrojenie maszyn', 'Machine Setup')}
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
                    label={t('Programowanie CAM', 'CAM Programming')}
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
                    label={t('Tokarka CNC', 'CNC Turning')}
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
                    label={t('Frezarka CNC', 'CNC Milling')}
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
                    label={t('Cięcie (piła / laser)', 'Cutting (Saw / Laser)')}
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
                    label={t('Prasa krawędziowa', 'Press Brake')}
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
                    label={t('Spawalnia TIG/MAG i montaż', 'TIG/MAG Welding & Assembly')}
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

              <div className="space-y-2.5 border-t border-border pt-3">
                <div className="text-xs font-medium text-muted-foreground">
                  {t('Czasy technologiczne operacji głównych', 'Primary Operation Times')}
                </div>
                <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                  <ParamControl
                    label={t('Przezbrojenie partii', 'Batch Setup')}
                    unit="min"
                    value={setupMin}
                    min={0}
                    max={300}
                    step={5}
                    onChange={setSetupMin}
                  />
                  <ParamControl
                    label={t('Program CAM partii', 'Batch CAM')}
                    unit="min"
                    value={progMin}
                    min={0}
                    max={360}
                    step={5}
                    onChange={setProgMin}
                  />
                  <ParamControl
                    label={t('Toczenie / szt.', 'Turning / pc')}
                    unit="min"
                    value={latheMin}
                    min={0}
                    max={120}
                    step={0.1}
                    onChange={setLatheMin}
                  />
                  <ParamControl
                    label={t('Frezowanie / szt.', 'Milling / pc')}
                    unit="min"
                    value={millMin}
                    min={0}
                    max={180}
                    step={0.1}
                    onChange={setMillMin}
                  />
                  <ParamControl
                    label={t('Cięcie / szt.', 'Cutting / pc')}
                    unit="min"
                    value={cuttingMin}
                    min={0}
                    max={120}
                    step={0.1}
                    onChange={setCuttingMin}
                  />
                  <ParamControl
                    label={t('Gięcie / szt.', 'Bending / pc')}
                    unit="min"
                    value={bendingMin}
                    min={0}
                    max={120}
                    step={0.1}
                    onChange={setBendingMin}
                  />
                  <ParamControl
                    label={t('Spawanie i montaż / szt.', 'Welding & Assy / pc')}
                    unit="min"
                    value={weldingMin}
                    min={0}
                    max={180}
                    step={0.1}
                    onChange={setWeldingMin}
                  />
                </div>
              </div>

              <div className="space-y-2.5 border-t border-border pt-3">
                <div className="text-xs font-medium text-muted-foreground">
                  {t('Materiał podstawowy, kooperacja i marża', 'Primary Material, Subcontracting & Margin')}
                </div>
                <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                  <ParamControl
                    label={t('Materiał przygotówki / szt.', 'Blank Material / pc')}
                    unit="PLN"
                    value={materialPln}
                    min={0}
                    max={1500}
                    step={0.5}
                    disabled={freeIssue}
                    onChange={setMaterialPln}
                  />
                  <ParamControl
                    label={t('Kooperacja zewn. / szt.', 'Subcontracting / pc')}
                    unit="PLN"
                    value={coopPln}
                    min={0}
                    max={600}
                    step={1}
                    onChange={setCoopPln}
                  />
                  <ParamControl
                    label={t('Zużycie narzędzi i naddatek', 'Tooling & Scrap Allowance')}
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
                    label={t('Marża handlowa', 'Commercial Margin')}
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

          {/* Quantity Break Pricing Table + GoHighLevel Pipeline Sync */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <span className="text-sm font-medium">
                {t('Tabela cenowa wg progów ilościowych', 'Quantity Tier Pricing')} ({currency})
              </span>

              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  placeholder={t('Dodaj próg', 'Add qty')}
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
                  className="w-24 rounded border border-border bg-background px-2 py-1 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                <thead className="border-b border-border bg-background/60 text-[11px] text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2 font-medium">{t('Partia', 'Batch')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('Uzbr.+CAM', 'Setup+CAM')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('Obróbka', 'Machining')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('Mat.+Koop.', 'Mat.+Coop')}</th>
                    {dhlEnabled && <th className="px-3 py-2 text-right font-medium">DHL</th>}
                    <th className="px-3 py-2 text-right font-medium">{t('Netto / szt.', 'Unit Net')}</th>
                    {vatEnabled && <th className="px-3 py-2 text-right font-medium">{t('Brutto', 'Gross')}</th>}
                    <th className="px-3.5 py-2 text-right font-medium">{t('Wartość partii', 'Batch Net')}</th>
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
                          'transition-colors',
                          isSelected ? 'bg-secondary font-semibold' : 'hover:bg-secondary/40',
                        )}
                      >
                        <td className="px-3.5 py-2">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={cn(
                                'h-2 w-2 rounded-full border',
                                isSelected ? 'border-primary bg-primary' : 'border-muted-foreground bg-transparent',
                              )}
                            />
                            {row.qty} {t('szt.', 'pcs')}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{fmtMoney(row.amortSetupPln)}</td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{fmtMoney(row.machPerPcPln)}</td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{fmtMoney(row.matAndCoopPln)}</td>
                        {dhlEnabled && (
                          <td className="px-3 py-2 text-right text-muted-foreground">{fmtMoney(row.dhlBatchPln)}</td>
                        )}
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
                              className="rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/50 px-4 py-3">
              <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                <div>
                  <span className="text-muted-foreground">{t('Wybrany wariant', 'Selected')}: </span>
                  <span className="font-mono font-semibold">
                    {selectedQty} {t('szt.', 'pcs')}
                  </span>
                </div>
                {selectedRow && (
                  <div>
                    <span className="text-muted-foreground">{t('Suma netto', 'Net total')}: </span>
                    <span className="font-mono font-semibold">
                      {fmtMoney(selectedRow.totalNetPln)} {currency}
                    </span>
                  </div>
                )}
                {ghlStageSynced && (
                  <Badge variant="success" className="gap-1">
                    <Check className="h-3 w-3" />
                    <span>GHL: {ghlStageSynced}</span>
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleExportCsv}>
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleSyncGhlStage('Oferta zatwierdzona do wysyłki')}
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{t('Zatwierdź do GHL', 'Approve to GHL')}</span>
                </Button>

                {pushedWoId ? (
                  <Button variant="default" size="sm" onClick={() => void navigate({ to: '/production' })}>
                    <Check className="h-3.5 w-3.5" />
                    <span>
                      {pushedWoId} · {t('Otwórz plan', 'View Schedule')}
                    </span>
                  </Button>
                ) : (
                  <Button variant="default" size="sm" disabled={busy} onClick={() => void handlePushToProduction()}>
                    <span>{t('Przekaż na produkcję', 'Create Work Order')}</span>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <UndoToast
        message={
          deletedDocBackup
            ? t(`Usunięto dokument ${deletedDocBackup.label}`, `Removed ${deletedDocBackup.label}`)
            : null
        }
        undoLabel={t('Cofnij', 'Undo')}
        onUndo={
          deletedDocBackup
            ? () => {
                const docToRestore = deletedDocBackup
                void (async () => {
                  const ws = await restoreIntakeDocument({ data: { doc: docToRestore } })
                  applyWorkspace(ws, false)
                })()
              }
            : undefined
        }
        onDismiss={() => setDeletedDocBackup(null)}
      />
    </div>
  )
}
