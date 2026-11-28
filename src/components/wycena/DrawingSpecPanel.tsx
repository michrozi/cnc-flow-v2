import { AlertTriangle, Info, Maximize2 } from 'lucide-react'
import { fmtKg, fmtPl, PART_CLASS_LABELS } from '#/lib/format'
import { ProvenanceBadge } from './ProvenanceBadge'

interface DrawingSpecPanelProps {
  part: any
  clients: Array<{ code: string; segment: string }>
  materials: Array<{ code: string; family: string; pln_kg: number }>
  clientCode: string
  setClientCode: (v: string) => void
  partClass: string
  setPartClass: (v: string) => void
  material: string
  setMaterial: (v: string) => void
  onMaterialRateChange: (rate: number) => void
  freeIssue: boolean
  setFreeIssue: (v: boolean) => void
  netKg: number | null
  setNetKg: (v: number | null) => void
  grossKg: number | null
  setGrossKg: (v: number | null) => void
  blankSummary: string
  setBlankSummary: (v: string) => void
  onOpenZoom: () => void
}

export function DrawingSpecPanel(p: DrawingSpecPanelProps) {
  const { part } = p
  const flags = part?.sourceFlags || {}
  const swarfKg = p.grossKg !== null && p.netKg !== null ? Math.max(0, p.grossKg - p.netKg) : null
  const swarfPct = swarfKg !== null && p.grossKg && p.grossKg > 0 ? (swarfKg / p.grossKg) * 100 : null

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Drawing Canvas */}
      <div className="lg:col-span-5 rounded-2xl bg-surface p-4 flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-medium text-foreground">{part.article}</span>
              <span className="truncate text-xs text-muted-foreground">{part.title}</span>
            </div>
          </div>
          {part.previewUrl && (
            <button
              type="button"
              onClick={p.onOpenZoom}
              aria-label="Powiększ"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-background text-muted-foreground ring-1 ring-border transition-colors hover:bg-surface-high hover:text-foreground"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-3 flex-1 overflow-hidden rounded-xl bg-white min-h-[280px] flex items-center justify-center ring-1 ring-border/60">
          {part.previewUrl ? (
            <img
              src={part.previewUrl}
              alt={part.article}
              className="max-h-[420px] w-full object-contain"
            />
          ) : (
            <p className="text-xs text-muted-foreground">Brak podglądu</p>
          )}
        </div>

        {part.files.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {part.files.map((fn: string) => (
              <span key={fn} className="rounded-full bg-background px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground ring-1 ring-border/70">
                {fn}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Right: Studio Inspector */}
      <div className="lg:col-span-7 space-y-4">
        {part.conflicts.length > 0 && (
          <div className="space-y-2">
            {part.conflicts.map((c: any, idx: number) => {
              const isHigh = c.severity === 'wysoki'
              return (
                <div
                  key={idx}
                  className={
                    isHigh
                      ? 'flex items-start gap-3 rounded-2xl bg-[#FCE8E6] dark:bg-rose-950/40 px-4 py-3 text-xs'
                      : 'flex items-start gap-3 rounded-2xl bg-primary-soft/55 dark:bg-sky-950/35 px-4 py-3 text-xs'
                  }
                >
                  {isHigh ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B3261E] dark:text-rose-400" />
                  ) : (
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  )}
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">{c.field}</span>
                      <span className="font-mono text-[11px] text-foreground">{c.a} ↔ {c.b}</span>
                    </div>
                    <p className="text-muted-foreground">{c.note}</p>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Unified Inspector Surface: Detal + Przygotówka separated by clean hairline */}
        <div className="rounded-2xl bg-surface p-5 space-y-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-foreground">Detal</h2>
              <ProvenanceBadge source={flags.outer_dia_mm || flags.article_number || (p.partClass ? 'odczyt' : 'zalozenie')} />
            </div>

            <div className="mt-3.5 grid gap-3.5 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="part-client" className="text-xs text-muted-foreground">Klient</label>
                  <ProvenanceBadge source={p.clientCode ? 'zapytanie' : 'zalozenie'} compact />
                </div>
                <select
                  id="part-client"
                  value={p.clientCode}
                  onChange={(e) => p.setClientCode(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl bg-background px-3 text-xs ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">Przypisz z CRM</option>
                  {p.clients.map((cl) => (
                    <option key={cl.code} value={cl.code}>
                      {cl.code} · {cl.segment}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="part-class" className="text-xs text-muted-foreground">Klasa</label>
                  <ProvenanceBadge source={p.partClass ? flags.part_class || 'odczyt' : 'zalozenie'} compact />
                </div>
                <select
                  id="part-class"
                  value={p.partClass}
                  onChange={(e) => p.setPartClass(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl bg-background px-3 text-xs ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">Wybierz klasę</option>
                  {Object.entries(PART_CLASS_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>{lbl}</option>
                  ))}
                </select>
              </div>

              <div>
                <span className="text-xs text-muted-foreground">Wymiary</span>
                <p className="mt-1.5 font-mono text-xs text-foreground">
                  {part.finished?.summary || '—'}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="part-material" className="text-xs text-muted-foreground">Gatunek</label>
                  <ProvenanceBadge source={p.material ? flags.material || 'odczyt' : 'zalozenie'} compact />
                </div>
                <select
                  id="part-material"
                  value={p.material}
                  onChange={(e) => {
                    p.setMaterial(e.target.value)
                    const m = p.materials.find((x) => x.code === e.target.value)
                    if (m) p.onMaterialRateChange(Number(m.pln_kg))
                  }}
                  className="mt-1 h-9 w-full rounded-xl bg-background px-3 font-mono text-xs ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">Wybierz gatunek</option>
                  {p.materials.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.code} · {fmtPl(m.pln_kg, 1)} zł/kg
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Masa netto</span>
                  <ProvenanceBadge source={p.netKg !== null ? flags.net_mass_kg || flags.step_mass_kg || 'obliczenie' : 'zalozenie'} compact />
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="number"
                    step="0.001"
                    placeholder="—"
                    value={p.netKg === null ? '' : p.netKg}
                    onChange={(e) => p.setNetKg(e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0))}
                    className="h-9 w-28 rounded-xl bg-background px-3 font-mono text-xs tabular-nums ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <span className="text-xs text-muted-foreground">kg</span>
                  {part.features?.step_mass_kg && (
                    <span className="rounded-full bg-[#E6F4EA] dark:bg-emerald-950/50 px-2 py-0.5 font-mono text-[11px] text-[#146C2E] dark:text-emerald-300">
                      STEP {fmtKg(part.features.step_mass_kg)}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <span className="text-xs text-muted-foreground">Tolerancja</span>
                <p className="mt-1.5 font-mono text-xs text-foreground">
                  {part.finished?.tolerance || '—'} · {part.finished?.roughness || '—'}
                </p>
              </div>
            </div>

            {part.bom.length > 0 && (
              <div className="mt-4 border-t border-border/60 pt-4">
                <p className="text-xs font-medium text-foreground">Wykaz części ({part.bom.length})</p>
                <div className="mt-2 max-h-32 overflow-y-auto grid gap-1.5 sm:grid-cols-2">
                  {part.bom.map((b: any, idx: number) => (
                    <div key={idx} className="flex justify-between rounded-lg bg-background px-2.5 py-1.5 text-[11px]">
                      <span className="truncate">{b.name}</span>
                      <span className="ml-2 shrink-0 font-mono font-medium">{b.qty} szt.</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Przygotówka */}
          <div className="border-t border-border/70 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-foreground">Przygotówka</h2>
              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={p.freeIssue}
                  onChange={(e) => p.setFreeIssue(e.target.checked)}
                  className="h-4 w-4 rounded accent-primary"
                />
                <span>Materiał powierzony</span>
              </label>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="blank-summary" className="text-xs text-muted-foreground">Półfabrykat</label>
                <input
                  id="blank-summary"
                  type="text"
                  placeholder="Wymiar półfabrykatu"
                  value={p.blankSummary}
                  onChange={(e) => p.setBlankSummary(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl bg-background px-3 font-mono text-xs ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label htmlFor="gross-kg" className="text-xs text-muted-foreground">Masa brutto [kg]</label>
                <input
                  id="gross-kg"
                  type="number"
                  step="0.005"
                  placeholder="—"
                  value={p.grossKg === null ? '' : p.grossKg}
                  onChange={(e) => p.setGrossKg(e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 h-9 w-full rounded-xl bg-background px-3 font-mono text-xs tabular-nums ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-5 font-mono text-xs tabular-nums text-muted-foreground">
              <span>Netto <strong className="font-medium text-foreground">{fmtKg(p.netKg)}</strong></span>
              <span>Brutto <strong className="font-medium text-foreground">{fmtKg(p.grossKg)}</strong></span>
              <span>
                Odpad{' '}
                <strong className="font-medium text-foreground">
                  {swarfKg !== null ? `${fmtKg(swarfKg)} (${fmtPl(swarfPct, 1)}%)` : '—'}
                </strong>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
