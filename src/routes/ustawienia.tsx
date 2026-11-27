import { createFileRoute, useRouter } from '@tanstack/react-router'
import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { fmtPl } from '#/lib/format'
import { equivalentRatePct } from '#/lib/pricing'
import type { PricingConvention, WorkCenter } from '#/lib/pricing'
import { fetchSettings, saveSettingsMutation } from '#/server/arsFunctions'

export const Route = createFileRoute('/ustawienia')({
  loader: () => fetchSettings(),
  component: UstawieniaPage,
})

function UstawieniaPage() {
  const data = Route.useLoaderData()
  const router = useRouter()

  const [conv, setConv] = useState<PricingConvention>(data.convention)
  const [ghlUrl, setGhlUrl] = useState<string>(data.ghlWebhookUrl || '')
  const [newWc, setNewWc] = useState({ name: '', type: 'mill', count: 1, shifts: 2, hoursPerShift: 7.5, ratePlnH: 240 })
  const [newMat, setNewMat] = useState({ code: '', family: 'konstrukcyjna', density: 7.85, pln_kg: 9.0, supplier: 'DOST-STAL-01', stock_note: '' })
  const [toast, setToast] = useState<string | null>(null)

  const eq = equivalentRatePct(conv.pricingMode, conv.ratePct)

  function notify(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  async function saveConvention() {
    await saveSettingsMutation({ data: { action: 'convention', payload: conv } })
    await saveSettingsMutation({ data: { action: 'ghl_webhook', payload: ghlUrl.trim() } })
    await router.invalidate()
    notify('Zapisano reguły wyceny, cennik DHL i webhook GHL.')
  }

  async function updateWc(wc: WorkCenter) {
    await saveSettingsMutation({ data: { action: 'upsert_wc', payload: wc } })
    await router.invalidate()
    notify(`Zapisano gniazdo ${wc.name}.`)
  }

  async function addWorkCenter(e: React.FormEvent) {
    e.preventDefault()
    if (!newWc.name.trim()) return
    await saveSettingsMutation({ data: { action: 'upsert_wc', payload: { ...newWc, active: true } } })
    setNewWc({ name: '', type: 'mill', count: 1, shifts: 2, hoursPerShift: 7.5, ratePlnH: 240 })
    await router.invalidate()
    notify('Dodano nowe gniazdo produkcyjne.')
  }

  async function addMaterial(e: React.FormEvent) {
    e.preventDefault()
    if (!newMat.code.trim()) return
    await saveSettingsMutation({ data: { action: 'upsert_material', payload: newMat } })
    setNewMat({ code: '', family: 'konstrukcyjna', density: 7.85, pln_kg: 9.0, supplier: 'DOST-STAL-01', stock_note: '' })
    await router.invalidate()
    notify(`Dodano gatunek ${newMat.code}.`)
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-md border border-emerald-500/40 bg-card px-4 py-2.5 text-xs font-medium text-foreground shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Ustawienia maszyn, cenników i reguł wyceny</h1>
          <p className="text-xs text-muted-foreground">
            Edytuj liczbę maszyn, zmianowość, stawki roboczogodzin, cennik stali, kooperację, progi DHL, webhook GoHighLevel oraz sposób naliczania narzutu albo marży.
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await saveSettingsMutation({ data: { action: 'reset_demo' } })
            await router.invalidate()
            notify('Przywrócono dane bazowe ARS Polska.')
          }}
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Przywróć dane bazowe</span>
        </button>
      </div>

      {/* 1. Pricing Convention, DHL Table & GHL Webhook */}
      <section className="rounded-lg border border-border bg-card p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">Domyślna konwencja wyceny, DHL i GoHighLevel</h2>
          <button
            type="button"
            onClick={saveConvention}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Zapisz reguły</span>
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2 rounded-md border border-border bg-background p-3 text-xs">
            <p className="font-semibold text-foreground">Narzut albo marża</p>
            <select
              value={conv.pricingMode}
              onChange={(e) => setConv({ ...conv, pricingMode: e.target.value as 'narzut' | 'marza' })}
              className="w-full rounded border border-input bg-card px-2 py-1.5"
            >
              <option value="narzut">Narzut od kosztu</option>
              <option value="marza">Marża od ceny sprzedaży</option>
            </select>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Domyślna stawka [%]</span>
              <input
                type="number"
                value={conv.ratePct}
                onChange={(e) => setConv({ ...conv, ratePct: Number(e.target.value) || 0 })}
                className="w-20 rounded border border-input bg-card px-2 py-1 text-right font-mono"
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Równoważność: {eq.altMode === 'narzut' ? 'narzut' : 'marża'} {fmtPl(eq.altPct, 1)}%
            </p>
          </div>

          <div className="space-y-2 rounded-md border border-border bg-background p-3 text-xs">
            <p className="font-semibold text-foreground">Programowanie CNC i braki</p>
            <select
              value={conv.progAmortMode}
              onChange={(e) => setConv({ ...conv, progAmortMode: e.target.value as 'raz_na_rysunek' | 'na_partie' })}
              className="w-full rounded border border-input bg-card px-2 py-1.5"
            >
              <option value="raz_na_rysunek">Raz na rysunek – 0 zł przy powtórzeniu</option>
              <option value="na_partie">Amortyzowane w każdej partii</option>
            </select>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Stawka programisty [zł/h]</span>
              <input
                type="number"
                value={conv.progRatePlnH}
                onChange={(e) => setConv({ ...conv, progRatePlnH: Number(e.target.value) || 0 })}
                className="w-20 rounded border border-input bg-card px-2 py-1 text-right font-mono"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Rezerwa braków [%]</span>
              <input
                type="number"
                step="0.5"
                value={conv.scrapPct}
                onChange={(e) => setConv({ ...conv, scrapPct: Number(e.target.value) || 0 })}
                className="w-20 rounded border border-input bg-card px-2 py-1 text-right font-mono"
              />
            </div>
          </div>

          <div className="space-y-2 rounded-md border border-border bg-background p-3 text-xs">
            <p className="font-semibold text-foreground">Cennik kuriera DHL</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <span className="text-[11px] text-muted-foreground">DHL do 5 kg [zł]</span>
                <input
                  type="number"
                  value={conv.dhl.upTo5kg}
                  onChange={(e) => setConv({ ...conv, dhl: { ...conv.dhl, upTo5kg: Number(e.target.value) || 0 } })}
                  className="w-full rounded border border-input bg-card px-2 py-1 font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] text-muted-foreground">DHL do 15 kg [zł]</span>
                <input
                  type="number"
                  value={conv.dhl.upTo15kg}
                  onChange={(e) => setConv({ ...conv, dhl: { ...conv.dhl, upTo15kg: Number(e.target.value) || 0 } })}
                  className="w-full rounded border border-input bg-card px-2 py-1 font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] text-muted-foreground">DHL do 31,5 kg [zł]</span>
                <input
                  type="number"
                  value={conv.dhl.upTo31kg}
                  onChange={(e) => setConv({ ...conv, dhl: { ...conv.dhl, upTo31kg: Number(e.target.value) || 0 } })}
                  className="w-full rounded border border-input bg-card px-2 py-1 font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] text-muted-foreground">Paleta EUR [zł]</span>
                <input
                  type="number"
                  value={conv.dhl.palletPln}
                  onChange={(e) => setConv({ ...conv, dhl: { ...conv.dhl, palletPln: Number(e.target.value) || 0 } })}
                  className="w-full rounded border border-input bg-card px-2 py-1 font-mono"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-background p-3 text-xs">
          <label htmlFor="ghl-webhook" className="font-semibold text-foreground shrink-0">
            Webhook GoHighLevel
          </label>
          <input
            id="ghl-webhook"
            type="url"
            placeholder="https://services.leadconnectorhq.com/hooks/..."
            value={ghlUrl}
            onChange={(e) => setGhlUrl(e.target.value)}
            className="flex-1 min-w-[240px] rounded border border-input bg-card px-2.5 py-1.5 font-mono text-xs"
          />
          <span className="text-[11px] text-muted-foreground">
            Wysyła zdarzenia po zatwierdzeniu oferty, zmianie etapu i starcie reaktywacji
          </span>
        </div>
      </section>

      {/* 2. Editable Work Centers (Scalable Machines & Shift Capacity) */}
      <section className="rounded-lg border border-border bg-card p-4 space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Park maszynowy i gniazda produkcyjne</h2>
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Gniazdo</th>
                <th className="px-3 py-2 font-medium text-right">Szt. maszyn</th>
                <th className="px-3 py-2 font-medium text-right">Zmiany</th>
                <th className="px-3 py-2 font-medium text-right">Godz./zm.</th>
                <th className="px-3 py-2 font-medium text-right">Moc min/dzień</th>
                <th className="px-3 py-2 font-medium text-right">Stawka zł/h</th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.workCenters.map((wc) => {
                const capMin = Math.round(wc.count * wc.shifts * wc.hoursPerShift * 60)
                return (
                  <tr key={wc.id} className="bg-card">
                    <td className="px-3 py-2 font-medium text-foreground">{wc.name}</td>
                    <td className="px-3 py-2 text-right font-mono">{wc.count}</td>
                    <td className="px-3 py-2 text-right font-mono">{wc.shifts}</td>
                    <td className="px-3 py-2 text-right font-mono">{fmtPl(wc.hoursPerShift, 1)} h</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-primary tabular-nums">{capMin} min</td>
                    <td className="px-3 py-2 text-right">
                      <input
                        type="number"
                        defaultValue={wc.ratePlnH}
                        onBlur={(e) => {
                          const v = Number(e.target.value)
                          if (v > 0 && v !== wc.ratePlnH) updateWc({ ...wc, ratePlnH: v })
                        }}
                        className="w-20 rounded border border-input bg-background px-2 py-1 text-right font-mono"
                      />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await saveSettingsMutation({ data: { action: 'delete_wc', payload: { id: wc.id } } })
                          await router.invalidate()
                        }}
                        aria-label={`Usuń ${wc.name}`}
                        className="rounded p-1 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <form onSubmit={addWorkCenter} className="flex flex-wrap items-end gap-2 rounded-md border border-border bg-background p-3 text-xs">
          <div className="flex-1 min-w-[180px]">
            <label className="text-[11px] text-muted-foreground">Nowe gniazdo / maszyna</label>
            <input
              value={newWc.name}
              onChange={(e) => setNewWc({ ...newWc, name: e.target.value })}
              placeholder="np. Laser fiber 3kW lub Szlifierka do wałków"
              className="mt-0.5 w-full rounded border border-input bg-card px-2 py-1.5"
            />
          </div>
          <div>
            <label className="block text-[11px] text-muted-foreground">Szt.</label>
            <input type="number" value={newWc.count} onChange={(e) => setNewWc({ ...newWc, count: Number(e.target.value) || 1 })} className="mt-0.5 w-16 rounded border border-input bg-card px-2 py-1.5 font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-muted-foreground">Zmiany</label>
            <input type="number" value={newWc.shifts} onChange={(e) => setNewWc({ ...newWc, shifts: Number(e.target.value) || 1 })} className="mt-0.5 w-16 rounded border border-input bg-card px-2 py-1.5 font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-muted-foreground whitespace-nowrap">Stawka zł/h</label>
            <input type="number" value={newWc.ratePlnH} onChange={(e) => setNewWc({ ...newWc, ratePlnH: Number(e.target.value) || 150 })} className="mt-0.5 w-20 rounded border border-input bg-card px-2 py-1.5 font-mono" />
          </div>
          <button type="submit" className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 font-semibold text-primary-foreground">
            <Plus className="h-3.5 w-3.5" />
            <span>Dodaj gniazdo</span>
          </button>
        </form>
      </section>

      {/* 3. Materials & Co-op Price Lists */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-card p-4 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Cennik stali i stan magazynu</h2>
          <div className="divide-y divide-border rounded-md border border-border text-xs">
            {data.materials.map((m: any) => (
              <div key={m.code} className="flex items-center justify-between gap-2 p-2.5">
                <div>
                  <span className="font-mono font-semibold text-foreground">{m.code}</span>{' '}
                  <span className="text-muted-foreground">· {m.family} · {m.supplier}</span>
                  <p className="text-[11px] text-muted-foreground">{m.stock_note}</p>
                </div>
                <span className="font-mono font-semibold text-primary tabular-nums">{fmtPl(m.pln_kg, 2)} zł/kg</span>
              </div>
            ))}
          </div>
          <form onSubmit={addMaterial} className="flex flex-wrap gap-2 text-xs">
            <input placeholder="Gatunek np. 1.2379" value={newMat.code} onChange={(e) => setNewMat({ ...newMat, code: e.target.value })} className="w-32 rounded border border-input bg-background px-2 py-1 font-mono" />
            <input type="number" step="0.5" value={newMat.pln_kg} onChange={(e) => setNewMat({ ...newMat, pln_kg: Number(e.target.value) || 0 })} className="w-20 rounded border border-input bg-background px-2 py-1 font-mono" />
            <input placeholder="Uwagi / dostawca" value={newMat.stock_note} onChange={(e) => setNewMat({ ...newMat, stock_note: e.target.value })} className="flex-1 min-w-[120px] rounded border border-input bg-background px-2 py-1" />
            <button type="submit" className="rounded bg-primary px-3 py-1 font-semibold text-primary-foreground">Dodaj</button>
          </form>
        </section>

        <section className="rounded-lg border border-border bg-card p-4 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Cennik kooperacji zewnętrznej</h2>
          <div className="divide-y divide-border rounded-md border border-border text-xs">
            {data.coopServices.map((c: any) => (
              <div key={c.id} className="flex items-center justify-between gap-2 p-2.5">
                <div>
                  <p className="font-medium text-foreground">{c.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Dostawca {c.supplier_code} · czas {c.lead_days} dni
                  </p>
                </div>
                <span className="font-mono font-semibold text-primary tabular-nums">
                  {fmtPl(c.price_pln, 2)} zł/{c.unit}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
