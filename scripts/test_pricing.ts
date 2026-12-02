import assert from 'node:assert/strict'
import { computeKartaTiers, equivalentRatePct, matchHistoricalJobs } from '../src/lib/pricing'

// 1. Equivalent rate check: marża 28% == narzut 38.9%
const eq = equivalentRatePct('marza', 28)
assert.equal(eq.altMode, 'narzut')
assert.ok(Math.abs(eq.altPct - 38.9) < 0.1, `Expected 38.9, got ${eq.altPct}`)

// 2. Scrap % must NOT multiply setup or programming!
const tiers = computeKartaTiers(
  {
    programmingMin: 60,
    repeatOrder: false,
    operations: [
      {
        id: 'op1',
        stepNo: 10,
        name: 'Frezowanie CNC',
        workCenterId: 'mill',
        workCenterName: 'Frezarka CNC',
        ratePlnH: 240,
        setupMin: 30, // 120 zł setup
        cycleMin: 6, // 24 zł/pc
      },
    ],
    blank: {
      form: 'rura',
      freeIssue: false,
      netMassKg: 0.423,
      grossMassKg: 0.5,
      matRatePlnKg: 28, // 14 zł/pc gross material
      summary: 'Ro 12×1,5 L=1070,5 mm',
    },
    cuttingPerPcPln: 2,
    coopPerPcPln: 0,
    coopLabel: '',
    assemblyMin: 0,
    assemblyRatePlnH: 140,
    toolsPerPcPln: 1,
    otherPerBatchPln: 0,
    convention: {
      pricingMode: 'narzut',
      ratePct: 30,
      progAmortMode: 'raz_na_rysunek',
      progRatePlnH: 180, // 180 zł prog
      scrapPct: 10, // 10% of (24 + 14 + 2) = 4 zł/pc — NOT 10% of setup/prog!
      includeDhl: false,
      dhl: { upTo5kg: 29, upTo15kg: 44, upTo31kg: 68, palletPln: 290 },
      vatPct: 23,
      eurRate: 4.3,
    },
  },
  [1, 10],
)

assert.equal(tiers[0].scrapAdderPerPcPln, 4)
assert.equal(tiers[0].costPerPcPln, 180 + 120 + 24 + 14 + 2 + 1 + 4) // 345
assert.equal(tiers[0].unitNetPln, 448.5) // 345 * 1.3
assert.equal(tiers[1].progPerPcPln, 18) // 180 / 10
assert.equal(tiers[1].setupPerPcPln, 12) // 120 / 10
assert.equal(tiers[1].scrapAdderPerPcPln, 4)

// 3. Repeat order with raz_na_rysunek sets programming cost to 0
const repeatTiers = computeKartaTiers(
  {
    programmingMin: 60,
    repeatOrder: true,
    operations: [
      { id: 'op1', stepNo: 10, name: 'Tokarka', workCenterId: 'lathe', workCenterName: 'Tokarka', ratePlnH: 240, setupMin: 30, cycleMin: 6 },
    ],
    blank: { form: 'materiał powierzony', freeIssue: true, netMassKg: 0.423, grossMassKg: 0.45, matRatePlnKg: 28, summary: 'Powierzony' },
    cuttingPerPcPln: 0,
    coopPerPcPln: 0,
    coopLabel: '',
    assemblyMin: 0,
    assemblyRatePlnH: 140,
    toolsPerPcPln: 0,
    otherPerBatchPln: 0,
    convention: {
      pricingMode: 'marza',
      ratePct: 20,
      progAmortMode: 'raz_na_rysunek',
      progRatePlnH: 180,
      scrapPct: 0,
      includeDhl: true,
      dhl: { upTo5kg: 29, upTo15kg: 44, upTo31kg: 68, palletPln: 290 },
      vatPct: 23,
      eurRate: 4.3,
    },
  },
  [10],
)
assert.equal(repeatTiers[0].progPerPcPln, 0)
assert.equal(repeatTiers[0].matPerPcPln, 0) // free-issue!
assert.equal(repeatTiers[0].dhlBatchPln, 29) // 4.23 kg <= 5 kg

// 4. Explainable matcher builds suggestion from similar job with Polish reasons
const matched = matchHistoricalJobs(
  {
    partClass: 'rura_profil',
    material: '1.4571',
    materialFamily: 'nierdzewna',
    mainDimMm: 1059.4,
    secondDimMm: 12,
    thicknessOrWallMm: 1.5,
    netMassKg: 0.423,
    holesCount: 0,
    bendsCount: 5,
  },
  [
    {
      id: 'J1',
      article: 'RUR-12-980',
      title: 'Rura pneumatyczna',
      clientCode: 'KTR-A',
      partClass: 'rura_profil',
      material: '1.4571',
      materialFamily: 'nierdzewna',
      dimensionsSummary: 'Ro 12×1,5 L=980 mm',
      mainDimMm: 980,
      secondDimMm: 12,
      thicknessOrWallMm: 1.5,
      netMassKg: 0.39,
      holesCount: 0,
      bendsCount: 4,
      qty: 20,
      quotedPricePln: 58,
      quotedCncMin: 6.0,
      quotedProgMin: 60,
      realCncMin: 6.8,
      realProgMin: 50,
      realSetupMin: 40,
      timesSource: 'rzeczywiste',
      previewUrl: null,
      notes: '',
    },
  ],
)

assert.equal(matched.suggestion.basis, 'historia')
assert.ok(matched.matches[0].scorePct >= 85, `Expected >=85%, got ${matched.matches[0].scorePct}%`)
assert.ok(matched.matches[0].reasons.some((r) => r.includes('1.4571')))

// 5. Narzut above 90 % must NOT be silently capped (it used to be re-priced at 90 %)
const highMarkup = computeKartaTiers(
  {
    programmingMin: 0,
    repeatOrder: false,
    operations: [
      { id: 'op1', stepNo: 10, name: 'Frezowanie', workCenterId: 'mill', workCenterName: 'Frezarka', ratePlnH: 120, setupMin: 0, cycleMin: 30 },
    ],
    blank: { form: 'kostka', freeIssue: true, netMassKg: 1, grossMassKg: 1, matRatePlnKg: 20, summary: '—' },
    cuttingPerPcPln: 0,
    coopPerPcPln: 0,
    coopLabel: '',
    assemblyMin: 0,
    assemblyRatePlnH: 140,
    toolsPerPcPln: 0,
    otherPerBatchPln: 0,
    convention: {
      pricingMode: 'narzut',
      ratePct: 150, // +150 % markup
      progAmortMode: 'na_partie',
      progRatePlnH: 180,
      scrapPct: 0,
      includeDhl: false,
      dhl: { upTo5kg: 29, upTo15kg: 44, upTo31kg: 68, palletPln: 290 },
      vatPct: 23,
      eurRate: 4.3,
    },
  },
  [1],
)
// cost = 60 zł (30 min × 120 zł/h), free-issue material = 0 → 60 × 2.5 = 150
assert.equal(highMarkup[0].costPerPcPln, 60)
assert.equal(highMarkup[0].unitNetPln, 150)

// 6. DHL is billed on SHIPPING (gross) weight, not net part weight:
//    10 pcs × 1.6 kg gross = 16 kg → 15–31 kg band (68 zł).
//    On net mass (10 × 0.9 kg = 9 kg) it would have been the 44 zł band — the old bug.
const dhlTiers = computeKartaTiers(
  {
    programmingMin: 0,
    repeatOrder: false,
    operations: [],
    blank: { form: 'rura', freeIssue: false, netMassKg: 0.9, grossMassKg: 1.6, matRatePlnKg: 10, summary: '—' },
    cuttingPerPcPln: 0,
    coopPerPcPln: 0,
    coopLabel: '',
    assemblyMin: 0,
    assemblyRatePlnH: 140,
    toolsPerPcPln: 0,
    otherPerBatchPln: 0,
    convention: {
      pricingMode: 'narzut',
      ratePct: 20,
      progAmortMode: 'raz_na_rysunek',
      progRatePlnH: 180,
      scrapPct: 0,
      includeDhl: true,
      dhl: { upTo5kg: 29, upTo15kg: 44, upTo31kg: 68, palletPln: 290 },
      vatPct: 23,
      eurRate: 4.3,
    },
  },
  [10],
)
assert.equal(dhlTiers[0].dhlBatchPln, 68) // 16 kg shipping weight → 15–31 kg band
// control: with a gross mass equal to the net mass the same batch lands in the cheaper band
const dhlNetOnly = computeKartaTiers(
  {
    programmingMin: 0,
    repeatOrder: false,
    operations: [],
    blank: { form: 'rura', freeIssue: false, netMassKg: 0.9, grossMassKg: 0.9, matRatePlnKg: 10, summary: '—' },
    cuttingPerPcPln: 0,
    coopPerPcPln: 0,
    coopLabel: '',
    assemblyMin: 0,
    assemblyRatePlnH: 140,
    toolsPerPcPln: 0,
    otherPerBatchPln: 0,
    convention: {
      pricingMode: 'narzut',
      ratePct: 20,
      progAmortMode: 'raz_na_rysunek',
      progRatePlnH: 180,
      scrapPct: 0,
      includeDhl: true,
      dhl: { upTo5kg: 29, upTo15kg: 44, upTo31kg: 68, palletPln: 290 },
      vatPct: 23,
      eurRate: 4.3,
    },
  },
  [10],
)
assert.equal(dhlNetOnly[0].dhlBatchPln, 44) // 9 kg → 5–15 kg band

// 7. Equivalent rate: narzut 150 % ⇄ marża 60 %
const eq150 = equivalentRatePct('narzut', 150)
assert.equal(eq150.altMode, 'marza')
assert.ok(Math.abs(eq150.altPct - 60) < 0.1, `Expected 60, got ${eq150.altPct}`)

console.log('PRICING_AND_MATCHING_TESTS_OK')

