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
    <div className="grid gap-6 xl:grid-cols-12">
      {/* Left: Drawing Canvas */}
      <div className="xl:col-span-5 ui-panel p-5 flex flex-col">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[15px] font-semibold text-primary">{part.article}</span>
              <span className="text-sm font-medium text-foreground">{part.title}</span>
            </div>
          </div>
          {part.previewUrl && (
            <button
              type="button"
              onClick={p.onOpenZoom}
              aria-label="Powiększ"
              className="ui-icon-btn"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="mt-4 flex-1 overflow-hidden rounded-md border border-border bg-white min-h-[300px] flex items-center justify-center p-2">
          {part.previewUrl ? (
            <img
              src={part.previewUrl}
              alt={part.article}
              className="max-h-[440px] w-full object-contain"
            />
          ) : (
            <p className="text-sm text-muted-foreground">Brak podglądu</p>
          )}
        </div>

        {part.files.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {part.files.map((fn: string) => (
              <span key={fn} className="ui-badge border border-border bg-surface font-mono text-muted-foreground">
                {fn}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Right: Alerts + Inspector */}
      <div className="xl:col-span-7 space-y-4">
        {part.conflicts.length > 0 && (
          <div className="space-y-2.5">
            {part.conflicts.map((c: any, idx: number) => {
              const isHigh = c.severity === 'wysoki'
              return (
                <div
                  key={idx}
                  className={
                    isHigh
                      ? 'flex items-start gap-3 rounded-lg border border-rose-500/35 bg-rose-500/10 p-4'
                      : 'flex items-start gap-3 rounded-lg border border-primary/25 bg-primary-soft/60 p-4'
                  }
                >
                  <div className="flex h-5 items-center shrink-0">
                    {isHigh ? (
                      <AlertTriangle className="h-4 w-4 text-rose-700 dark:text-rose-400" />
                    ) : (
                      <Info className="h-4 w-4 text-primary" />
                    )}
                  </div>
                  <div className="space-y-1 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{c.field}</span>
                      <span className="font-mono text-xs font-medium text-foreground">{c.a} ↔ {c.b}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{c.note}</p>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <div className="ui-panel p-5 space-y-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-foreground">Detal</h2>
              <ProvenanceBadge source={flags.outer_dia_mm || flags.article_number || (p.partClass ? 'odczyt' : 'zalozenie')} />
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="part-client" className="text-xs font-medium text-muted-foreground">Klient</label>
                  <ProvenanceBadge source={p.clientCode ? 'zapytanie' : 'zalozenie'} />
                </div>
                <select
                  id="part-client"
                  value={p.clientCode}
                  onChange={(e) => p.setClientCode(e.target.value)}
                  className="ui-select mt-1.5 w-full"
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
                  <label htmlFor="part-class" className="text-xs font-medium text-muted-foreground">Klasa</label>
                  <ProvenanceBadge source={p.partClass ? flags.part_class || 'odczyt' : 'zalozenie'} />
                </div>
                <select
                  id="part-class"
                  value={p.partClass}
                  onChange={(e) => p.setPartClass(e.target.value)}
                  className="ui-select mt-1.5 w-full"
                >
                  <option value="">Wybierz klasę</option>
                  {Object.entries(PART_CLASS_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>{lbl}</option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-medium text-muted-foreground">Wymiary</span>
                <p className="mt-2 font-mono text-sm text-foreground">
                  {part.finished?.summary || '—'}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="part-material" className="text-xs font-medium text-muted-foreground">Gatunek</label>
                  <ProvenanceBadge source={p.material ? flags.material || 'odczyt' : 'zalozenie'} />
                </div>
                <select
                  id="part-material"
                  value={p.material}
                  onChange={(e) => {
                    p.setMaterial(e.target.value)
                    const m = p.materials.find((x) => x.code === e.target.value)
                    if (m) p.onMaterialRateChange(Number(m.pln_kg))
                  }}
                  className="ui-select mt-1.5 w-full font-mono"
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
                  <span className="text-xs font-medium text-muted-foreground">Masa netto</span>
                  <ProvenanceBadge source={p.netKg !== null ? flags.net_mass_kg || flags.step_mass_kg || 'obliczenie' : 'zalozenie'} />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    step="0.001"
                    placeholder="—"
                    value={p.netKg === null ? '' : p.netKg}
                    onChange={(e) => p.setNetKg(e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0))}
                    className="ui-input w-28 font-mono tabular-nums"
                  />
                  <span className="text-sm text-muted-foreground">kg</span>
                  {part.features?.step_mass_kg && (
                    <span className="ui-badge bg-emerald-500/12 font-mono text-emerald-700 dark:text-emerald-300">
                      STEP {fmtKg(part.features.step_mass_kg)}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-muted-foreground">Tolerancja</span>
                <p className="mt-2 font-mono text-sm text-foreground">
                  {part.finished?.tolerance || '—'} · {part.finished?.roughness || '—'}
                </p>
              </div>
            </div>

            {part.bom.length > 0 && (
              <div className="mt-5 border-t border-border pt-4">
                <p className="text-xs font-semibold text-foreground">Wykaz części ({part.bom.length})</p>
                <div className="mt-2.5 max-h-36 overflow-y-auto grid gap-1.5 sm:grid-cols-2">
                  {part.bom.map((b: any, idx: number) => (
                    <div key={idx} className="flex justify-between rounded-md border border-border bg-surface px-3 py-1.5 text-xs">
                      <span className="truncate">{b.name}</span>
                      <span className="ml-2 shrink-0 font-mono font-semibold">{b.qty} szt.</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Przygotówka */}
          <div className="border-t border-border pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-foreground">Przygotówka</h2>
              <label className="inline-flex items-center gap-2 text-sm font-medium text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={p.freeIssue}
                  onChange={(e) => p.setFreeIssue(e.target.checked)}
                  className="h-4 w-4 rounded accent-primary"
                />
                <span>Materiał powierzony</span>
              </label>
            </div>

            <div className="mt-3.5 grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-9">
                <label htmlFor="blank-summary" className="block text-xs font-medium text-muted-foreground">Półfabrykat</label>
                <input
                  id="blank-summary"
                  type="text"
                  placeholder="Wymiar półfabrykatu"
                  value={p.blankSummary}
                  onChange={(e) => p.setBlankSummary(e.target.value)}
                  className="ui-input mt-1.5 w-full font-mono"
                />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor="gross-kg" className="block text-xs font-medium text-muted-foreground">Brutto [kg]</label>
                <input
                  id="gross-kg"
                  type="number"
                  step="0.005"
                  placeholder="—"
                  value={p.grossKg === null ? '' : p.grossKg}
                  onChange={(e) => p.setGrossKg(e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0))}
                  className="ui-input mt-1.5 w-full font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap gap-5 font-mono text-xs tabular-nums text-muted-foreground">
              <span>Netto <strong className="font-semibold text-foreground">{fmtKg(p.netKg)}</strong></span>
              <span>Brutto <strong className="font-semibold text-foreground">{fmtKg(p.grossKg)}</strong></span>
              <span>
                Odpad{' '}
                <strong className="font-semibold text-foreground">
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
