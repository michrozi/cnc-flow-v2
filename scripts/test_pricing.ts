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

console.log('PRICING_AND_MATCHING_TESTS_OK')
