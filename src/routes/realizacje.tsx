import { createFileRoute, useRouter } from '@tanstack/react-router'
import { CheckCircle2, Clock, FileImage } from 'lucide-react'
import { useState } from 'react'
import { UploadPanel } from '#/components/wycena/UploadPanel'
import { fmtKg, fmtMin, fmtPln, PART_CLASS_LABELS } from '#/lib/format'
import { extractAndCreateQuote, fetchCatalogJobs } from '#/server/arsFunctions'

export const Route = createFileRoute('/realizacje')({
  loader: () => fetchCatalogJobs(),
  component: RealizacjePage,
})

function RealizacjePage() {
  const jobs = Route.useLoaderData()
  const router = useRouter()
  const [filterClass, setFilterClass] = useState<string>('wszystkie')
  const [filterSource, setFilterSource] = useState<string>('wszystkie')
  const [zoomSrc, setZoomSrc] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const filtered = jobs.filter((j) => {
    if (filterClass !== 'wszystkie' && j.partClass !== filterClass) return false
    if (filterSource !== 'wszystkie' && j.timesSource !== filterSource) return false
    return true
  })

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-md border border-emerald-500/40 bg-card px-4 py-2.5 text-xs font-medium text-foreground shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Baza wiedzy i zrealizowanych prac</h1>
          <p className="text-xs text-muted-foreground">
            Rysunki zanonimizowane i zestawienie czasów powykonawczych. Wyraźny podział na czasy rzeczywiste z hali i założenia technologiczne.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="rounded-md border border-input bg-card px-2.5 py-1.5"
          >
            <option value="wszystkie">Wszystkie klasy detali</option>
            {Object.entries(PART_CLASS_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
          <select
            value={filterSource}
            onChange={(e) => setFilterSource(e.target.value)}
            className="rounded-md border border-input bg-card px-2.5 py-1.5"
          >
            <option value="wszystkie">Wszystkie źródła czasów</option>
            <option value="rzeczywiste">Tylko czasy rzeczywiste z hali</option>
            <option value="zalozenie">Tylko założenia technologiczne</option>
          </select>
        </div>
      </div>

      {/* Add new drawing/photo straight to the visual Knowledge Base */}
      <UploadPanel
        title="Dodaj nową realizację lub rysunek historyczny do bazy wiedzy"
        buttonLabel="Odczytaj dokumentację i zapisz w bazie wiedzy"
        defaultClientCode="KTR-B"
        onSubmitFiles={async (payload) => {
          const res = await extractAndCreateQuote({ data: { ...payload, saveToKbOnly: true } })
          await router.invalidate()
          setToast(`Dodano rekord ${res.jobId} do bazy realizacji.`)
          setTimeout(() => setToast(null), 3500)
        }}
      />

      {/* Visual Cards Grid */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((j) => {
          const isReal = j.timesSource === 'rzeczywiste'
          return (
            <article key={j.id} className="flex flex-col rounded-lg border border-border bg-card overflow-hidden">
              <div className="relative h-44 bg-white border-b border-border flex items-center justify-center">
                {j.previewUrl ? (
                  <button
                    type="button"
                    onClick={() => setZoomSrc(j.previewUrl)}
                    className="h-full w-full p-2 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <img src={j.previewUrl} alt={j.title} className="h-full w-full object-contain" />
                  </button>
                ) : (
                  <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
                    <FileImage className="h-7 w-7" />
                    <span className="text-[11px]">Rekord z arkusza Porównanie czasów</span>
                  </div>
                )}
                <span
                  className={
                    isReal
                      ? 'absolute top-2 right-2 inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800'
                      : 'absolute top-2 right-2 inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800'
                  }
                >
                  {isReal ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                  {isReal ? 'Czasy rzeczywiste' : 'Założenie technologa'}
                </span>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-primary">{j.article}</span>
                  <span className="font-mono text-muted-foreground">{j.clientCode} · {j.material}</span>
                </div>
                <h2 className="mt-1 text-sm font-semibold text-foreground">{j.title}</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">{j.dimensionsSummary}</p>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-md border border-border bg-background p-2.5 text-[11px] font-mono tabular-nums">
                  <div>
                    <span className="text-muted-foreground">CNC oferta → hala</span>
                    <p className="font-semibold text-foreground">
                      {fmtMin(j.quotedCncMin)} → {fmtMin(j.realCncMin)}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">PROG oferta → hala</span>
                    <p className="font-semibold text-foreground">
                      {fmtMin(j.quotedProgMin)} → {fmtMin(j.realProgMin)}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Partia / masa</span>
                    <p className="font-semibold text-foreground">
                      {j.qty} szt. · {fmtKg(j.netMassKg)}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Cena oferty</span>
                    <p className="font-semibold text-foreground">{fmtPln(j.quotedPricePln)}</p>
                  </div>
                </div>

                {j.notes && <p className="mt-2.5 text-[11px] text-muted-foreground">{j.notes}</p>}
              </div>
            </article>
          )
        })}
      </div>

      {zoomSrc && (
        <div onClick={() => setZoomSrc(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div onClick={(e) => e.stopPropagation()} className="max-h-[92vh] max-w-[92vw] overflow-auto rounded-lg bg-white p-3">
            <img src={zoomSrc} alt="Powiększenie rysunku" className="max-h-[84vh] w-auto object-contain" />
          </div>
        </div>
      )}
    </div>
  )
}
