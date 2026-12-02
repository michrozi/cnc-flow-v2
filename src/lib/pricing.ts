/** Pure TypeScript ARS Polska costing engine (Karta materiałowa), blank/przygotówka physics,
 *  variable narzut/marża & programming amortization modes, and explainable historical matching. */
import { fmtPl } from './format'

export type PricingMode = 'narzut' | 'marza'
export type ProgAmortMode = 'raz_na_rysunek' | 'na_partie'
export type PartClass =
  | 'rura_profil'
  | 'blacha'
  | 'walek_tuleja'
  | 'kostka_plyta'
  | 'konstrukcja_spawana'

export interface WorkCenter {
  id: string
  name: string
  type: 'lathe' | 'mill' | 'saw' | 'bend' | 'weld' | 'paint' | 'assembly' | 'other'
  count: number
  shifts: number
  hoursPerShift: number
  ratePlnH: number
  active: boolean
}

export interface DhlRates {
  upTo5kg: number
  upTo15kg: number
  upTo31kg: number
  palletPln: number
}

export interface PricingConvention {
  pricingMode: PricingMode
  ratePct: number // narzut % OR marża %
  progAmortMode: ProgAmortMode
  progRatePlnH: number
  scrapPct: number
  includeDhl: boolean
  dhl: DhlRates
  vatPct: number
  eurRate: number
}

export interface RoutingOp {
  id: string
  stepNo: number
  name: string
  workCenterId: string
  workCenterName: string
  ratePlnH: number
  setupMin: number // Tp-z [min] per batch
  cycleMin: number // Tj [min/szt.]
}

export interface BlankInput {
  form: string
  freeIssue: boolean
  netMassKg: number
  grossMassKg: number
  matRatePlnKg: number
  summary: string
}

export interface KartaInput {
  programmingMin: number
  repeatOrder: boolean // if true and progAmortMode === 'raz_na_rysunek', programming = 0
  operations: RoutingOp[]
  blank: BlankInput
  cuttingPerPcPln: number
  coopPerPcPln: number
  coopLabel: string
  assemblyMin: number
  assemblyRatePlnH: number
  toolsPerPcPln: number
  otherPerBatchPln: number
  convention: PricingConvention
}

export interface TierBreakdown {
  qty: number
  progPerPcPln: number
  setupPerPcPln: number
  machPerPcPln: number
  matPerPcPln: number
  cuttingPerPcPln: number
  coopPerPcPln: number
  assemblyPerPcPln: number
  toolsAndOtherPerPcPln: number
  scrapAdderPerPcPln: number
  costPerPcPln: number
  unitNetPln: number
  unitNetAltModePln: number // side-by-side comparison (narzut vs marża)
  dhlBatchPln: number
  dhlPerPcPln: number
  totalNetPln: number
  totalGrossPln: number
  totalMachMin: number
  totalSetupMin: number
}

export interface HistoricalJobRecord {
  id: string
  article: string
  title: string
  clientCode: string
  partClass: string
  material: string
  materialFamily: string
  dimensionsSummary: string
  mainDimMm: number
  secondDimMm: number
  thicknessOrWallMm: number
  netMassKg: number
  holesCount: number
  bendsCount: number
  qty: number
  quotedPricePln: number | null
  quotedCncMin: number | null
  quotedProgMin: number | null
  realCncMin: number | null
  realProgMin: number | null
  realSetupMin: number | null
  timesSource: 'rzeczywiste' | 'zalozenie'
  previewUrl: string | null
  notes: string
}

export interface ExplainedMatch {
  job: HistoricalJobRecord
  scorePct: number
  reasons: string[]
  dimRatio: number
  recommendedCncMin: number | null
  recommendedProgMin: number | null
}

export interface EstimateSuggestion {
  basis: 'historia' | 'normy'
  basisLabel: string
  cncMinLow: number
  cncMinMid: number
  cncMinHigh: number
  progMin: number
  setupMin: number
  usedJobs: string[]
}

/** Convert between marża % and narzut % so the owner always sees both conventions transparently.
 *  Narzut is unbounded in principle (a 150 % markup is legal), only marża must stay below 100 %. */
export function equivalentRatePct(mode: PricingMode, pct: number): { altMode: PricingMode; altPct: number } {
  const capped = mode === 'marza' ? Math.min(90, Math.max(0, pct)) : Math.min(500, Math.max(0, pct))
  if (mode === 'marza') {
    const narzut = (capped / (100 - capped)) * 100
    return { altMode: 'narzut', altPct: Number(narzut.toFixed(1)) }
  }
  const marza = (capped / (100 + capped)) * 100
  return { altMode: 'marza', altPct: Number(marza.toFixed(1)) }
}

export function calcDhlCost(batchWeightKg: number, dhl: DhlRates): number {
  if (batchWeightKg <= 0) return 0
  if (batchWeightKg <= 5) return dhl.upTo5kg
  if (batchWeightKg <= 15) return dhl.upTo15kg
  if (batchWeightKg <= 31) return dhl.upTo31kg
  // Pallet tariff: up to 500 kg of shipping weight per pallet
  const pallets = Math.max(1, Math.ceil(batchWeightKg / 500))
  return pallets * dhl.palletPln
}

export function computeKartaTiers(input: KartaInput, tiers: number[]): TierBreakdown[] {
  const { convention: c, blank } = input
  const scrapFrac = Math.max(0, c.scrapPct) / 100
  const vatMult = 1 + Math.max(0, c.vatPct) / 100
  // Narzut is not capped at 90 % any more (that silently re-priced quotes saved with a higher markup);
  // marża must stay below 100 % because it divides the cost.
  const rawRatePct = Math.max(0, c.ratePct)
  const ratePct = c.pricingMode === 'marza' ? Math.min(90, rawRatePct) : Math.min(500, rawRatePct)
  const rateFrac = ratePct / 100

  // Total setup time & cost per batch across all operations
  const totalSetupMin = input.operations.reduce((s, op) => s + Math.max(0, op.setupMin), 0)
  const setupBatchPln = input.operations.reduce(
    (s, op) => s + (Math.max(0, op.setupMin) / 60) * Math.max(0, op.ratePlnH),
    0,
  )

  // Programming: either once per drawing (0 on repeat order) or amortized per batch
  const effectiveProgMin =
    c.progAmortMode === 'raz_na_rysunek' && input.repeatOrder ? 0 : Math.max(0, input.programmingMin)
  const progBatchPln = (effectiveProgMin / 60) * Math.max(0, c.progRatePlnH)

  // Machining per piece across all operations
  const cycleMinPerPc = input.operations.reduce((s, op) => s + Math.max(0, op.cycleMin), 0)
  const machPerPcPln = input.operations.reduce(
    (s, op) => s + (Math.max(0, op.cycleMin) / 60) * Math.max(0, op.ratePlnH),
    0,
  )

  // Material from GROSS blank mass (0 if customer-supplied / powierzony)
  const matPerPcPln = blank.freeIssue
    ? 0
    : Math.max(0, blank.grossMassKg) * Math.max(0, blank.matRatePlnKg)

  const assemblyPerPcPln = (Math.max(0, input.assemblyMin) / 60) * Math.max(0, input.assemblyRatePlnH)

  return tiers.map((rawQty) => {
    const qty = Math.max(1, Math.round(rawQty))
    const progPerPcPln = progBatchPln / qty
    const setupPerPcPln = setupBatchPln / qty
    const otherPerPcPln = Math.max(0, input.otherPerBatchPln) / qty

    // Scrap applies ONLY to material + machining/cutting per piece (NEVER to setup or programming!)
    const scrapBase = machPerPcPln + matPerPcPln + Math.max(0, input.cuttingPerPcPln)
    const scrapAdderPerPcPln = scrapBase * scrapFrac

    const costPerPcPln =
      progPerPcPln +
      setupPerPcPln +
      machPerPcPln +
      matPerPcPln +
      Math.max(0, input.cuttingPerPcPln) +
      Math.max(0, input.coopPerPcPln) +
      assemblyPerPcPln +
      Math.max(0, input.toolsPerPcPln) +
      otherPerPcPln +
      scrapAdderPerPcPln

    // Courier weight = shipping weight (gross blank mass × qty), not net part mass:
    // net mass systematically understated DHL because packaging/pallet weight was ignored.
    const shippingKg = Math.max(0.05, blank.grossMassKg || blank.netMassKg) * qty
    const dhlBatchPln = c.includeDhl ? calcDhlCost(shippingKg, c.dhl) : 0
    const dhlPerPcPln = dhlBatchPln / qty

    const priceNarzut = costPerPcPln * (1 + rateFrac) + dhlPerPcPln
    const priceMarza = costPerPcPln / Math.max(0.05, 1 - rateFrac) + dhlPerPcPln

    const unitNetPln = c.pricingMode === 'narzut' ? priceNarzut : priceMarza
    const unitNetAltModePln = c.pricingMode === 'narzut' ? priceMarza : priceNarzut

    const totalNetPln = unitNetPln * qty
    const totalGrossPln = totalNetPln * vatMult

    return {
      qty,
      progPerPcPln: round2(progPerPcPln),
      setupPerPcPln: round2(setupPerPcPln),
      machPerPcPln: round2(machPerPcPln),
      matPerPcPln: round2(matPerPcPln),
      cuttingPerPcPln: round2(input.cuttingPerPcPln),
      coopPerPcPln: round2(input.coopPerPcPln),
      assemblyPerPcPln: round2(assemblyPerPcPln),
      toolsAndOtherPerPcPln: round2(input.toolsPerPcPln + otherPerPcPln),
      scrapAdderPerPcPln: round2(scrapAdderPerPcPln),
      costPerPcPln: round2(costPerPcPln),
      unitNetPln: round2(unitNetPln),
      unitNetAltModePln: round2(unitNetAltModePln),
      dhlBatchPln: round2(dhlBatchPln),
      dhlPerPcPln: round2(dhlPerPcPln),
      totalNetPln: round2(totalNetPln),
      totalGrossPln: round2(totalGrossPln),
      totalMachMin: round1(cycleMinPerPc * qty),
      totalSetupMin: round1(totalSetupMin),
    }
  })
}

export interface TargetPartProfile {
  partClass: string
  material: string
  materialFamily: string
  mainDimMm: number
  secondDimMm: number
  thicknessOrWallMm: number
  netMassKg: number
  holesCount: number
  bendsCount: number
}

/** Explainable historical matcher: hard class filter + physical log-distance + Polish reasoning. */
export function matchHistoricalJobs(
  target: TargetPartProfile,
  catalog: HistoricalJobRecord[],
  excludeArticle?: string,
): { matches: ExplainedMatch[]; suggestion: EstimateSuggestion } {
  const candidates = catalog.filter((j) => !excludeArticle || j.article !== excludeArticle)
  const sameClass = candidates.filter((j) => j.partClass === target.partClass)
  const pool = sameClass.length > 0 ? sameClass : candidates

  const scored: ExplainedMatch[] = pool.map((job) => {
    const reasons: string[] = []
    let penalty = 0

    if (job.partClass === target.partClass) {
      reasons.push(`Ta sama klasa detalu`)
    } else {
      penalty += 0.45
      reasons.push(`Inna klasa (${job.partClass})`)
    }

    if (job.material && target.material && job.material.toUpperCase() === target.material.toUpperCase()) {
      reasons.push(`Ten sam gatunek ${job.material}`)
    } else if (job.materialFamily === target.materialFamily) {
      penalty += 0.08
      reasons.push(`Ta sama grupa stali (${job.materialFamily}: ${job.material})`)
    } else {
      penalty += 0.25
      reasons.push(`Inna grupa materiału (${job.material})`)
    }

    const tMain = Math.max(1, target.mainDimMm || 100)
    const jMain = Math.max(1, job.mainDimMm || 100)
    const dimRatio = tMain / jMain
    const logDimDiff = Math.abs(Math.log(dimRatio))
    penalty += Math.min(0.45, logDimDiff * 0.35)
    const pctDiff = Math.round((dimRatio - 1) * 100)
    if (Math.abs(pctDiff) <= 5) {
      reasons.push(`Zbliżony gabaryt (${fmtPl(jMain)} vs ${fmtPl(tMain)} mm)`)
    } else {
      reasons.push(`Gabaryt ${fmtPl(jMain)} vs ${fmtPl(tMain)} mm (${pctDiff > 0 ? '+' : ''}${pctDiff}%)`)
    }

    if (target.netMassKg > 0 && job.netMassKg > 0) {
      const logMassDiff = Math.abs(Math.log(target.netMassKg / job.netMassKg))
      penalty += Math.min(0.25, logMassDiff * 0.14)
    }

    const featDiff = Math.abs((target.holesCount || 0) - (job.holesCount || 0)) + Math.abs((target.bendsCount || 0) - (job.bendsCount || 0))
    penalty += Math.min(0.2, featDiff * 0.04)
    if (target.bendsCount > 0 || job.bendsCount > 0) {
      reasons.push(`Gięcia: ${job.bendsCount} vs ${target.bendsCount}`)
    }
    if (target.holesCount > 0 || job.holesCount > 0) {
      reasons.push(`Otwory: ${job.holesCount} vs ${target.holesCount}`)
    }

    if (job.timesSource === 'rzeczywiste') {
      reasons.push('Czasy rzeczywiste z hali')
    } else {
      reasons.push('Czasy technologiczne (założenie)')
    }

    const scorePct = Math.max(15, Math.min(99, Math.round((1 - Math.min(0.85, penalty)) * 100)))

    // Scale historical CNC time by gentle sqrt(dimRatio) clamped to [0.65, 1.6]
    const baseCnc = job.realCncMin ?? job.quotedCncMin
    const scaleFactor = Math.max(0.65, Math.min(1.6, Math.sqrt(dimRatio)))
    const recommendedCncMin = baseCnc !== null ? round1(baseCnc * scaleFactor) : null
    const recommendedProgMin = job.realProgMin ?? job.quotedProgMin

    return {
      job,
      scorePct,
      reasons,
      dimRatio: round2(dimRatio),
      recommendedCncMin,
      recommendedProgMin,
    }
  })

  scored.sort((a, b) => b.scorePct - a.scorePct)
  const top = scored.slice(0, 5)

  // Build suggestion from top 3 matches with score >= 60% and available CNC times
  const usable = top.filter((m) => m.scorePct >= 60 && m.recommendedCncMin !== null).slice(0, 3)

  if (usable.length > 0) {
    let wSum = 0
    let cncWeighted = 0
    let progWeighted = 0
    let progWSum = 0
    let setupWeighted = 0
    let setupWSum = 0

    for (const m of usable) {
      const trust = m.job.timesSource === 'rzeczywiste' ? 2.0 : 1.0
      const w = (m.scorePct / 100) * trust
      wSum += w
      cncWeighted += (m.recommendedCncMin || 0) * w
      if (m.recommendedProgMin !== null) {
        progWeighted += m.recommendedProgMin * w
        progWSum += w
      }
      if (m.job.realSetupMin !== null) {
        setupWeighted += m.job.realSetupMin * w
        setupWSum += w
      }
    }

    const mid = round1(cncWeighted / wSum)
    const vals = usable.map((m) => m.recommendedCncMin || mid)
    const low = round1(Math.min(...vals, mid * 0.88))
    const high = round1(Math.max(...vals, mid * 1.15))
    const realCount = usable.filter((m) => m.job.timesSource === 'rzeczywiste').length

    return {
      matches: top,
      suggestion: {
        basis: 'historia',
        basisLabel:
          realCount > 0
            ? `Na podstawie ${usable.length} podobnych realizacji (${realCount} z czasem rzeczywistym z hali)`
            : `Na podstawie ${usable.length} podobnych kart technologicznych (założenie — do weryfikacji po produkcji)`,
        cncMinLow: low,
        cncMinMid: mid,
        cncMinHigh: high,
        progMin: progWSum > 0 ? Math.round(progWeighted / progWSum) : 45,
        setupMin: setupWSum > 0 ? Math.round(setupWeighted / setupWSum) : 35,
        usedJobs: usable.map((m) => m.job.article),
      },
    }
  }

  // Fallback clearly labelled as norm-based estimate
  const fallbackMid = round1(Math.max(1.5, 2.0 + (target.holesCount || 0) * 0.8 + (target.bendsCount || 0) * 1.2 + (target.netMassKg || 0.5) * 0.9))
  return {
    matches: top,
    suggestion: {
      basis: 'normy',
      basisLabel: 'Brak podobnych realizacji w bazie — szacunek wstępny z norm',
      cncMinLow: round1(fallbackMid * 0.8),
      cncMinMid: fallbackMid,
      cncMinHigh: round1(fallbackMid * 1.25),
      progMin: 45,
      setupMin: 35,
      usedJobs: [],
    },
  }
}

function round1(v: number): number {
  return Math.round(v * 10) / 10
}

function round2(v: number): number {
  return Math.round(v * 100) / 100
}
