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
    setTimeout(() => setToast(null), 3200)
  }

  async function saveConvention() {
    await saveSettingsMutation({ data: { action: 'convention', payload: conv } })
    await saveSettingsMutation({ data: { action: 'ghl_webhook', payload: ghlUrl.trim() } })
    await router.invalidate()
    notify('Zapisano ustawienia')
  }

  async function updateWc(wc: WorkCenter) {
    await saveSettingsMutation({ data: { action: 'upsert_wc', payload: wc } })
    await router.invalidate()
    notify(`Zapisano ${wc.name}`)
  }

  async function addWorkCenter(e: React.FormEvent) {
    e.preventDefault()
    if (!newWc.name.trim()) return
    await saveSettingsMutation({ data: { action: 'upsert_wc', payload: { ...newWc, active: true } } })
    setNewWc({ name: '', type: 'mill', count: 1, shifts: 2, hoursPerShift: 7.5, ratePlnH: 240 })
    await router.invalidate()
    notify('Dodano gniazdo')
  }

  async function addMaterial(e: React.FormEvent) {
    e.preventDefault()
    if (!newMat.code.trim()) return
    await saveSettingsMutation({ data: { action: 'upsert_material', payload: newMat } })
    setNewMat({ code: '', family: 'konstrukcyjna', density: 7.85, pln_kg: 9.0, supplier: 'DOST-STAL-01', stock_note: '' })
    await router.invalidate()
    notify(`Dodano ${newMat.code}`)
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background shadow-md">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Ustawienia</h1>
        <button
          type="button"
          onClick={async () => {
            await saveSettingsMutation({ data: { action: 'reset_demo' } })
            await router.invalidate()
            notify('Przywrócono dane bazowe')
          }}
          className="ui-btn ui-btn-secondary"
        >
          <RotateCcw className="h-4 w-4 shrink-0" />
          <span>Resetuj</span>
        </button>
      </div>

      {/* 1. Rules, DHL & CRM Integration */}
      <section className="ui-panel p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-foreground">Reguły</h2>
          <button type="button" onClick={saveConvention} className="ui-btn ui-btn-primary">
            <Save className="h-4 w-4 shrink-0" />
            <span>Zapisz</span>
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 rounded-md border border-border bg-surface/50 p-4">
            <p className="text-sm font-semibold text-foreground">Narzut / Marża</p>
            <select
              value={conv.pricingMode}
              onChange={(e) => setConv({ ...conv, pricingMode: e.target.value as 'narzut' | 'marza' })}
              className="ui-select w-full"
            >
              <option value="narzut">Narzut od kosztu</option>
              <option value="marza">Marża od ceny</option>
            </select>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">Stawka [%]</span>
              <input
                type="number"
                value={conv.ratePct}
                onChange={(e) => setConv({ ...conv, ratePct: Number(e.target.value) || 0 })}
                className="ui-input w-24 text-right font-mono tabular-nums"
              />
            </div>
            <p className="font-mono text-xs text-muted-foreground">
              Odpowiednik: {eq.altMode === 'narzut' ? 'narzut' : 'marża'} {fmtPl(eq.altPct, 1)}%
            </p>
          </div>

          <div className="space-y-3 rounded-md border border-border bg-surface/50 p-4">
            <p className="text-sm font-semibold text-foreground">Programowanie</p>
            <select
              value={conv.progAmortMode}
              onChange={(e) => setConv({ ...conv, progAmortMode: e.target.value as 'raz_na_rysunek' | 'na_partie' })}
              className="ui-select w-full"
            >
              <option value="raz_na_rysunek">Raz na rysunek</option>
              <option value="na_partie">Na każdą partię</option>
            </select>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">Stawka [zł/h]</span>
              <input
                type="number"
                value={conv.progRatePlnH}
                onChange={(e) => setConv({ ...conv, progRatePlnH: Number(e.target.value) || 0 })}
                className="ui-input w-24 text-right font-mono tabular-nums"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">Braki [%]</span>
              <input
                type="number"
                step="0.5"
                value={conv.scrapPct}
                onChange={(e) => setConv({ ...conv, scrapPct: Number(e.target.value) || 0 })}
                className="ui-input w-24 text-right font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-md border border-border bg-surface/50 p-4">
            <p className="text-sm font-semibold text-foreground">Kurier DHL [zł]</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="block text-xs text-muted-foreground">Do 5 kg</span>
                <input
                  type="number"
                  value={conv.dhl.upTo5kg}
                  onChange={(e) => setConv({ ...conv, dhl: { ...conv.dhl, upTo5kg: Number(e.target.value) || 0 } })}
                  className="ui-input w-full font-mono tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs text-muted-foreground">Do 15 kg</span>
                <input
                  type="number"
                  value={conv.dhl.upTo15kg}
                  onChange={(e) => setConv({ ...conv, dhl: { ...conv.dhl, upTo15kg: Number(e.target.value) || 0 } })}
                  className="ui-input w-full font-mono tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs text-muted-foreground">Do 31,5 kg</span>
                <input
                  type="number"
                  value={conv.dhl.upTo31kg}
                  onChange={(e) => setConv({ ...conv, dhl: { ...conv.dhl, upTo31kg: Number(e.target.value) || 0 } })}
                  className="ui-input w-full font-mono tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs text-muted-foreground">Paleta EUR</span>
                <input
                  type="number"
                  value={conv.dhl.palletPln}
                  onChange={(e) => setConv({ ...conv, dhl: { ...conv.dhl, palletPln: Number(e.target.value) || 0 } })}
                  className="ui-input w-full font-mono tabular-nums"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
          <label htmlFor="ghl-webhook" className="text-sm font-medium text-foreground shrink-0">
            Integracja CRM
          </label>
          <input
            id="ghl-webhook"
            type="url"
            placeholder="https://services.leadconnectorhq.com/hooks/..."
            value={ghlUrl}
            onChange={(e) => setGhlUrl(e.target.value)}
            className="ui-input flex-1 min-w-[240px] font-mono"
          />
        </div>
      </section>

      {/* 2. Machines */}
      <section className="ui-panel p-5 space-y-4">
        <h2 className="text-[15px] font-semibold text-foreground">Maszyny</h2>
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium min-w-[220px]">Gniazdo</th>
                <th className="px-3 py-2.5 font-medium text-right">Szt.</th>
                <th className="px-3 py-2.5 font-medium text-right">Zmiany</th>
                <th className="px-3 py-2.5 font-medium text-right">Godz.</th>
                <th className="px-3 py-2.5 font-medium text-right">Moc/d</th>
                <th className="px-3 py-2.5 font-medium text-right">zł/h</th>
                <th className="px-2 py-2.5 w-9" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.workCenters.map((wc) => {
                const capMin = Math.round(wc.count * wc.shifts * wc.hoursPerShift * 60)
                return (
                  <tr key={wc.id}>
                    <td className="px-4 py-2.5 font-medium text-foreground">{wc.name}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{wc.count}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{wc.shifts}</td>
                    <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap">{fmtPl(wc.hoursPerShift, 1)} h</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-primary tabular-nums whitespace-nowrap">{capMin} min</td>
                    <td className="px-3 py-2.5 text-right">
                      <input
                        type="number"
                        defaultValue={wc.ratePlnH}
                        onBlur={(e) => {
                          const v = Number(e.target.value)
                          if (v > 0 && v !== wc.ratePlnH) updateWc({ ...wc, ratePlnH: v })
                        }}
                        className="ui-input w-24 text-right font-mono tabular-nums"
                      />
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await saveSettingsMutation({ data: { action: 'delete_wc', payload: { id: wc.id } } })
                          await router.invalidate()
                        }}
                        aria-label={`Usuń ${wc.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-surface hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <form onSubmit={addWorkCenter} className="flex flex-wrap items-end gap-3 rounded-md border border-border bg-surface/50 p-4">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-medium text-muted-foreground">Nowe gniazdo</label>
            <input
              value={newWc.name}
              onChange={(e) => setNewWc({ ...newWc, name: e.target.value })}
              placeholder="np. Laser fiber 3kW"
              className="ui-input mt-1 w-full"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground">Szt.</label>
            <input type="number" value={newWc.count} onChange={(e) => setNewWc({ ...newWc, count: Number(e.target.value) || 1 })} className="ui-input mt-1 w-20 font-mono" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground">Zmiany</label>
            <input type="number" value={newWc.shifts} onChange={(e) => setNewWc({ ...newWc, shifts: Number(e.target.value) || 1 })} className="ui-input mt-1 w-20 font-mono" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground whitespace-nowrap">zł/h</label>
            <input type="number" value={newWc.ratePlnH} onChange={(e) => setNewWc({ ...newWc, ratePlnH: Number(e.target.value) || 150 })} className="ui-input mt-1 w-24 font-mono" />
          </div>
          <button type="submit" className="ui-btn ui-btn-primary">
            <Plus className="h-4 w-4 shrink-0" />
            <span>Dodaj</span>
          </button>
        </form>
      </section>

      {/* 3. Steel & Co-op */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="ui-panel p-5 space-y-4">
          <h2 className="text-[15px] font-semibold text-foreground">Stal</h2>
          <div className="divide-y divide-border rounded-md border border-border">
            {data.materials.map((m: any) => (
              <div key={m.code} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <span className="font-mono font-semibold text-foreground">{m.code}</span>{' '}
                  <span className="text-muted-foreground">· {m.family}</span>
                </div>
                <span className="font-mono font-semibold text-primary tabular-nums">{fmtPl(m.pln_kg, 2)} zł/kg</span>
              </div>
            ))}
          </div>
          <form onSubmit={addMaterial} className="flex flex-wrap gap-2">
            <input placeholder="Gatunek" value={newMat.code} onChange={(e) => setNewMat({ ...newMat, code: e.target.value })} className="ui-input w-32 font-mono" />
            <input type="number" step="0.5" value={newMat.pln_kg} onChange={(e) => setNewMat({ ...newMat, pln_kg: Number(e.target.value) || 0 })} className="ui-input w-24 font-mono" />
            <input placeholder="Dostawca" value={newMat.stock_note} onChange={(e) => setNewMat({ ...newMat, stock_note: e.target.value })} className="ui-input flex-1 min-w-[140px]" />
            <button type="submit" className="ui-btn ui-btn-primary">Dodaj</button>
          </form>
        </section>

        <section className="ui-panel p-5 space-y-4">
          <h2 className="text-[15px] font-semibold text-foreground">Kooperacja</h2>
          <div className="divide-y divide-border rounded-md border border-border">
            {data.coopServices.map((c: any) => (
              <div key={c.id} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium text-foreground">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.supplier_code} · {c.lead_days} d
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
