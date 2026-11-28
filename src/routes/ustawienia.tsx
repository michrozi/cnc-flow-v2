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
        <div className="fixed bottom-5 right-5 z-50 rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background shadow-md">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-medium tracking-[-0.02em] text-foreground">Ustawienia</h1>
        <button
          type="button"
          onClick={async () => {
            await saveSettingsMutation({ data: { action: 'reset_demo' } })
            await router.invalidate()
            notify('Przywrócono dane bazowe')
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3.5 text-xs font-medium text-muted-foreground ring-1 ring-border/70 transition-colors hover:bg-surface-high hover:text-foreground"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Resetuj</span>
        </button>
      </div>

      {/* 1. Rules, DHL & CRM Integration */}
      <section className="rounded-2xl bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-foreground">Reguły</h2>
          <button
            type="button"
            onClick={saveConvention}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground transition-colors hover:opacity-90"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Zapisz</span>
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-2.5 rounded-xl bg-background p-4 text-xs ring-1 ring-border/70">
            <p className="font-medium text-foreground">Narzut / Marża</p>
            <select
              value={conv.pricingMode}
              onChange={(e) => setConv({ ...conv, pricingMode: e.target.value as 'narzut' | 'marza' })}
              className="h-8 w-full rounded-lg bg-surface px-2.5"
            >
              <option value="narzut">Narzut od kosztu</option>
              <option value="marza">Marża od ceny</option>
            </select>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Stawka [%]</span>
              <input
                type="number"
                value={conv.ratePct}
                onChange={(e) => setConv({ ...conv, ratePct: Number(e.target.value) || 0 })}
                className="h-8 w-20 rounded-lg bg-surface px-2 text-right font-mono"
              />
            </div>
            <p className="font-mono text-[11px] text-muted-foreground">
              {eq.altMode === 'narzut' ? 'Narzut' : 'Marża'} {fmtPl(eq.altPct, 1)}%
            </p>
          </div>

          <div className="space-y-2.5 rounded-xl bg-background p-4 text-xs ring-1 ring-border/70">
            <p className="font-medium text-foreground">Programowanie</p>
            <select
              value={conv.progAmortMode}
              onChange={(e) => setConv({ ...conv, progAmortMode: e.target.value as 'raz_na_rysunek' | 'na_partie' })}
              className="h-8 w-full rounded-lg bg-surface px-2.5"
            >
              <option value="raz_na_rysunek">Raz na rysunek</option>
              <option value="na_partie">Na każdą partię</option>
            </select>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Stawka [zł/h]</span>
              <input
                type="number"
                value={conv.progRatePlnH}
                onChange={(e) => setConv({ ...conv, progRatePlnH: Number(e.target.value) || 0 })}
                className="h-8 w-20 rounded-lg bg-surface px-2 text-right font-mono"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Braki [%]</span>
              <input
                type="number"
                step="0.5"
                value={conv.scrapPct}
                onChange={(e) => setConv({ ...conv, scrapPct: Number(e.target.value) || 0 })}
                className="h-8 w-20 rounded-lg bg-surface px-2 text-right font-mono"
              />
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl bg-background p-4 text-xs ring-1 ring-border/70">
            <p className="font-medium text-foreground">Kurier DHL [zł]</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <span className="text-[11px] text-muted-foreground">Do 5 kg</span>
                <input
                  type="number"
                  value={conv.dhl.upTo5kg}
                  onChange={(e) => setConv({ ...conv, dhl: { ...conv.dhl, upTo5kg: Number(e.target.value) || 0 } })}
                  className="h-8 w-full rounded-lg bg-surface px-2 font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] text-muted-foreground">Do 15 kg</span>
                <input
                  type="number"
                  value={conv.dhl.upTo15kg}
                  onChange={(e) => setConv({ ...conv, dhl: { ...conv.dhl, upTo15kg: Number(e.target.value) || 0 } })}
                  className="h-8 w-full rounded-lg bg-surface px-2 font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] text-muted-foreground">Do 31,5 kg</span>
                <input
                  type="number"
                  value={conv.dhl.upTo31kg}
                  onChange={(e) => setConv({ ...conv, dhl: { ...conv.dhl, upTo31kg: Number(e.target.value) || 0 } })}
                  className="h-8 w-full rounded-lg bg-surface px-2 font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] text-muted-foreground">Paleta EUR</span>
                <input
                  type="number"
                  value={conv.dhl.palletPln}
                  onChange={(e) => setConv({ ...conv, dhl: { ...conv.dhl, palletPln: Number(e.target.value) || 0 } })}
                  className="h-8 w-full rounded-lg bg-surface px-2 font-mono"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-background px-4 py-3 text-xs ring-1 ring-border/70">
          <label htmlFor="ghl-webhook" className="font-medium text-foreground shrink-0">
            Integracja CRM
          </label>
          <input
            id="ghl-webhook"
            type="url"
            placeholder="https://services.leadconnectorhq.com/hooks/..."
            value={ghlUrl}
            onChange={(e) => setGhlUrl(e.target.value)}
            className="h-8 flex-1 min-w-[240px] rounded-lg bg-surface px-3 font-mono text-xs"
          />
        </div>
      </section>

      {/* 2. Machines */}
      <section className="rounded-2xl bg-surface p-5 space-y-4">
        <h2 className="text-sm font-medium text-foreground">Maszyny</h2>
        <div className="overflow-x-auto rounded-xl bg-background ring-1 ring-border/70">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border/70 text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5 font-medium">Gniazdo</th>
                <th className="px-3 py-2.5 font-medium text-right">Szt.</th>
                <th className="px-3 py-2.5 font-medium text-right">Zmiany</th>
                <th className="px-3 py-2.5 font-medium text-right">Godz.</th>
                <th className="px-3 py-2.5 font-medium text-right">Moc/d</th>
                <th className="px-3 py-2.5 font-medium text-right">zł/h</th>
                <th className="px-2 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {data.workCenters.map((wc) => {
                const capMin = Math.round(wc.count * wc.shifts * wc.hoursPerShift * 60)
                return (
                  <tr key={wc.id}>
                    <td className="px-3.5 py-2.5 font-medium text-foreground">{wc.name}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{wc.count}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{wc.shifts}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{fmtPl(wc.hoursPerShift, 1)} h</td>
                    <td className="px-3 py-2.5 text-right font-mono font-medium text-primary tabular-nums">{capMin} min</td>
                    <td className="px-3 py-2.5 text-right">
                      <input
                        type="number"
                        defaultValue={wc.ratePlnH}
                        onBlur={(e) => {
                          const v = Number(e.target.value)
                          if (v > 0 && v !== wc.ratePlnH) updateWc({ ...wc, ratePlnH: v })
                        }}
                        className="h-8 w-20 rounded-lg bg-surface px-2 text-right font-mono"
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
                        className="rounded-full p-1 text-muted-foreground hover:text-destructive"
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

        <form onSubmit={addWorkCenter} className="flex flex-wrap items-end gap-2.5 rounded-xl bg-background p-3.5 text-xs ring-1 ring-border/70">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[11px] text-muted-foreground">Nowe gniazdo</label>
            <input
              value={newWc.name}
              onChange={(e) => setNewWc({ ...newWc, name: e.target.value })}
              placeholder="np. Laser fiber 3kW"
              className="mt-1 h-8 w-full rounded-lg bg-surface px-3"
            />
          </div>
          <div>
            <label className="block text-[11px] text-muted-foreground">Szt.</label>
            <input type="number" value={newWc.count} onChange={(e) => setNewWc({ ...newWc, count: Number(e.target.value) || 1 })} className="mt-1 h-8 w-16 rounded-lg bg-surface px-2 font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-muted-foreground">Zmiany</label>
            <input type="number" value={newWc.shifts} onChange={(e) => setNewWc({ ...newWc, shifts: Number(e.target.value) || 1 })} className="mt-1 h-8 w-16 rounded-lg bg-surface px-2 font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-muted-foreground whitespace-nowrap">zł/h</label>
            <input type="number" value={newWc.ratePlnH} onChange={(e) => setNewWc({ ...newWc, ratePlnH: Number(e.target.value) || 150 })} className="mt-1 h-8 w-20 rounded-lg bg-surface px-2 font-mono" />
          </div>
          <button type="submit" className="inline-flex h-8 items-center gap-1 rounded-full bg-primary px-4 font-medium text-primary-foreground">
            <Plus className="h-3.5 w-3.5" />
            <span>Dodaj</span>
          </button>
        </form>
      </section>

      {/* 3. Steel & Co-op */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl bg-surface p-5 space-y-3.5">
          <h2 className="text-sm font-medium text-foreground">Stal</h2>
          <div className="divide-y divide-border/60 rounded-xl bg-background text-xs ring-1 ring-border/70">
            {data.materials.map((m: any) => (
              <div key={m.code} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <div>
                  <span className="font-mono font-medium text-foreground">{m.code}</span>{' '}
                  <span className="text-muted-foreground">{m.family}</span>
                </div>
                <span className="font-mono font-medium text-primary tabular-nums">{fmtPl(m.pln_kg, 2)} zł/kg</span>
              </div>
            ))}
          </div>
          <form onSubmit={addMaterial} className="flex flex-wrap gap-2 text-xs">
            <input placeholder="Gatunek" value={newMat.code} onChange={(e) => setNewMat({ ...newMat, code: e.target.value })} className="h-8 w-28 rounded-xl bg-background px-3 font-mono ring-1 ring-border" />
            <input type="number" step="0.5" value={newMat.pln_kg} onChange={(e) => setNewMat({ ...newMat, pln_kg: Number(e.target.value) || 0 })} className="h-8 w-20 rounded-xl bg-background px-2 font-mono ring-1 ring-border" />
            <input placeholder="Dostawca" value={newMat.stock_note} onChange={(e) => setNewMat({ ...newMat, stock_note: e.target.value })} className="h-8 flex-1 min-w-[120px] rounded-xl bg-background px-3 ring-1 ring-border" />
            <button type="submit" className="h-8 rounded-full bg-primary px-4 font-medium text-primary-foreground">Dodaj</button>
          </form>
        </section>

        <section className="rounded-2xl bg-surface p-5 space-y-3.5">
          <h2 className="text-sm font-medium text-foreground">Kooperacja</h2>
          <div className="divide-y divide-border/60 rounded-xl bg-background text-xs ring-1 ring-border/70">
            {data.coopServices.map((c: any) => (
              <div key={c.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <div>
                  <p className="font-medium text-foreground">{c.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {c.supplier_code} · {c.lead_days} d
                  </p>
                </div>
                <span className="font-mono font-medium text-primary tabular-nums">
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
