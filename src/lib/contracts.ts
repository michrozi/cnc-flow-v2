/** Typed shapes of the JSON blobs stored in D1 (finished_json, blank_json, karta_json …).
 *  This file is the wire contract between the server functions and the UI — it replaces the
 *  previous untyped `safeJson(x, {})` calls that made every consumer property `{}`
 *  ("Property 'free_issue' does not exist on type '{}'").
 *
 *  IMPORTANT: every type here must stay *serializable* — TanStack Start validates server
 *  function return values (ValidateSerializableInput) and rejects `unknown`/functions,
 *  which would degrade the loader payload to `unknown` on the client.
 *  Keep in sync with `extractor/` payloads and `src/lib/pricing.ts`. */

export type JsonPrimitive = string | number | boolean | null

/** Geometry read from the drawing (or computed from it). All optional: missing stays missing. */
export interface FinishedGeometry {
  summary?: string
  developed_length_mm?: number
  length_mm?: number
  outer_dia_mm?: number
  width_mm?: number
  section_b_mm?: number
  thickness_mm?: number
  wall_mm?: number
  height_mm?: number
  holes_count?: number
  bends_count?: number
  tolerance?: string
  roughness?: string
}

/** Blank / półfabrykat description. */
export interface BlankSpec {
  form?: string
  free_issue?: boolean
  summary?: string
  net_mass_kg?: number
  gross_mass_kg?: number
}

/** Physical features computed by the extractor (STEP volume, contour length …). */
export interface PartFeatures {
  step_mass_kg?: number
  dxf_contour_mm?: number
  laser_cut_mm?: number
}

export interface BomLine {
  article?: string
  name?: string
  qty?: number
  material?: string
}

export interface ConflictEntry {
  field?: string
  message?: string
  source?: string
}

/** Kostorys values typed by the technologist in „Karta materiałowa". */
export interface KartaValues {
  matRatePlnKg?: number
  cuttingPerPcPln?: number
  coopPerPcPln?: number
  coopLabel?: string
  assemblyMin?: number
  assemblyRatePlnH?: number
  toolsPerPcPln?: number
  otherPerBatchPln?: number
}

/** Where a single extracted value came from (see PROVENANCE_META in lib/format). */
export type SourceFlags = Record<string, string>

export interface ClientOption {
  code: string
  segment: string
}

export interface MaterialOption {
  code: string
  family: string
  density: number
  pln_kg: number
  supplier: string
  stock_note: string
}

export interface CoopServiceOption {
  id: string
  name: string
  unit: string
  price_pln: number
  lead_days: number
  supplier_code?: string
}

export interface QuoteOption {
  id: string
  inquiryId: string | null
  partId: string
  status: string
  updatedAt: string
}

export interface PartPayload {
  id: string
  article: string
  title: string
  clientCode: string
  partClass: string
  material: string | null
  materialFamily: string
  finished: FinishedGeometry
  blank: BlankSpec
  features: PartFeatures
  bom: BomLine[]
  conflicts: ConflictEntry[]
  sourceFlags: SourceFlags
  netKg: number | null
  grossKg: number | null
  previewUrl: string | null
  files: string[]
}

export interface QuotePayload {
  id: string
  inquiryId: string | null
  partId: string
  programmingMin: number
  repeatOrder: boolean
  routing: import('./pricing').RoutingOp[]
  karta: KartaValues
  tiers: number[]
  selectedQty: number
  convention: import('./pricing').PricingConvention
  leadDays: number
  warrantyTerms: string
  paymentTerms: string
  status: string
  approvedBy: string | null
  sentAt: string | null
}

export interface InquiryPayload {
  id: string
  client_code: string
  subject: string
  body_summary: string
  received_at: string
  category: string
  stage: string
  due_quote_at: string | null
  followup_at: string | null
  outcome: string
  outcome_note: string
  part_id: string | null
  quote_id: string | null
  ghl_opportunity_id: string | null
}

