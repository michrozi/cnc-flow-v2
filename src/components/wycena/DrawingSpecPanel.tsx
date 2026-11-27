import { AlertTriangle, Info, ZoomIn } from 'lucide-react'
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
              onClick={p.onOpenZoom}
              className="inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-1 text-xs text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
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
            <p className="text-xs text-muted-foreground">Brak podglądu graficznego – wgraj rysunek PDF lub PNG.</p>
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

        {/* Card 1: Wymiary detalu wg rysunku */}
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">Wymiary detalu wg rysunku</h3>
            <ProvenanceBadge source={flags.outer_dia_mm || flags.article_number || (p.partClass ? 'odczyt' : 'zalozenie')} />
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="part-client" className="text-[11px] text-muted-foreground">Klient</label>
                <ProvenanceBadge source={p.clientCode ? 'zapytanie' : 'zalozenie'} compact />
              </div>
              <select
                id="part-client"
                value={p.clientCode}
                onChange={(e) => p.setClientCode(e.target.value)}
                className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs"
              >
                <option value="">Nowy klient – przypisz z CRM</option>
                {p.clients.map((cl) => (
                  <option key={cl.code} value={cl.code}>
                    {cl.code} · {cl.segment}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="part-class" className="text-[11px] text-muted-foreground">Klasa detalu</label>
                <ProvenanceBadge source={p.partClass ? flags.part_class || 'odczyt' : 'zalozenie'} compact />
              </div>
              <select
                id="part-class"
                value={p.partClass}
                onChange={(e) => p.setPartClass(e.target.value)}
                className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs"
              >
                <option value="">Nie rozpoznano – wybierz klasę</option>
                {Object.entries(PART_CLASS_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
              </select>
            </div>

            <div>
              <p className="text-[11px] text-muted-foreground">Wymiary gotowe z rysunku</p>
              <p className="mt-1 font-mono text-xs text-foreground">
                {part.finished?.summary || 'Brak odczytanych wymiarów – uzupełnij z rysunku'}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="part-material" className="text-[11px] text-muted-foreground">Gatunek materiału</label>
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
                className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono text-xs"
              >
                <option value="">Brak w tabliczce – wybierz gatunek</option>
                {p.materials.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} · {m.family} · {fmtPl(m.pln_kg, 1)} zł/kg
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Masa netto detalu</span>
                <ProvenanceBadge source={p.netKg !== null ? flags.net_mass_kg || flags.step_mass_kg || 'obliczenie' : 'zalozenie'} compact />
              </div>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="number"
                  step="0.001"
                  placeholder="Brak"
                  value={p.netKg === null ? '' : p.netKg}
                  onChange={(e) => p.setNetKg(e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0))}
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
                {part.finished?.tolerance || 'Brak na rysunku – sprawdź'} · {part.finished?.roughness || '—'}
              </p>
            </div>
          </div>

          {part.bom.length > 0 && (
            <div className="mt-3 border-t border-border pt-3">
              <p className="text-xs font-semibold text-foreground">
                Konstrukcja spawana – wykaz części: {part.bom.length} poz.
              </p>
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

        {/* Card 2: Przygotówka – półfabrykat */}
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">Przygotówka</h3>
            <label className="flex items-center gap-2 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={p.freeIssue}
                onChange={(e) => p.setFreeIssue(e.target.checked)}
                className="rounded border-input accent-primary"
              />
              <span>Materiał powierzony klienta</span>
            </label>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="blank-summary" className="text-[11px] text-muted-foreground">
                Półfabrykat do cięcia lub zakupu z naddatkiem
              </label>
              <input
                id="blank-summary"
                type="text"
                placeholder="Wpisz rodzaj i wymiar półfabrykatu"
                value={p.blankSummary}
                onChange={(e) => p.setBlankSummary(e.target.value)}
                className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="gross-kg" className="text-[11px] text-muted-foreground">
                Masa brutto przygotówki [kg]
              </label>
              <input
                id="gross-kg"
                type="number"
                step="0.005"
                placeholder="Brak"
                value={p.grossKg === null ? '' : p.grossKg}
                onChange={(e) => p.setGrossKg(e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded border border-input bg-background px-2.5 py-1.5 font-mono text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-4 text-xs text-muted-foreground font-mono tabular-nums">
            <span>Netto: <strong className="text-foreground">{fmtKg(p.netKg)}</strong></span>
            <span>Brutto: <strong className="text-foreground">{fmtKg(p.grossKg)}</strong></span>
            <span>
              Wiór / odpad:{' '}
              <strong className="text-foreground">
                {swarfKg !== null ? `${fmtKg(swarfKg)} (${fmtPl(swarfPct, 1)}%)` : '—'}
              </strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
