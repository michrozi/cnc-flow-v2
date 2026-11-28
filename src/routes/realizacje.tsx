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
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background shadow-md">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-medium tracking-[-0.02em] text-foreground">Realizacje</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="h-8 rounded-full bg-surface px-3.5 text-foreground ring-1 ring-border/70 focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="wszystkie">Wszystkie klasy</option>
            {Object.entries(PART_CLASS_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
          <select
            value={filterSource}
            onChange={(e) => setFilterSource(e.target.value)}
            className="h-8 rounded-full bg-surface px-3.5 text-foreground ring-1 ring-border/70 focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="wszystkie">Wszystkie źródła</option>
            <option value="rzeczywiste">Hala</option>
            <option value="zalozenie">Założenie</option>
          </select>
        </div>
      </div>

      <UploadPanel
        title="Dodaj realizację"
        buttonLabel="Zapisz"
        onSubmitFiles={async (payload) => {
          const res = await extractAndCreateQuote({ data: { ...payload, saveToKbOnly: true } })
          await router.invalidate()
          setToast(`Dodano ${res.jobId}`)
          setTimeout(() => setToast(null), 3200)
        }}
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((j) => {
          const isReal = j.timesSource === 'rzeczywiste'
          return (
            <article key={j.id} className="flex flex-col rounded-2xl bg-surface overflow-hidden">
              <div className="relative h-44 bg-white flex items-center justify-center border-b border-border/60">
                {j.previewUrl ? (
                  <button
                    type="button"
                    onClick={() => setZoomSrc(j.previewUrl)}
                    className="h-full w-full p-2.5 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <img src={j.previewUrl} alt={j.title} className="h-full w-full object-contain" />
                  </button>
                ) : (
                  <FileImage className="h-7 w-7 text-muted-foreground/50" />
                )}
                <span
                  className={
                    isReal
                      ? 'absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[11px] font-medium text-[#146C2E]'
                      : 'absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-[#FEF7E0] px-2.5 py-0.5 text-[11px] font-medium text-[#B06000]'
                  }
                >
                  {isReal ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                  {isReal ? 'Hala' : 'Założenie'}
                </span>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-medium text-primary">{j.article}</span>
                  <span className="font-mono text-muted-foreground">{j.clientCode} · {j.material}</span>
                </div>
                <h2 className="mt-1 text-sm font-medium text-foreground">{j.title}</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">{j.dimensionsSummary}</p>

                <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl bg-background p-3 font-mono text-[11px] tabular-nums ring-1 ring-border/60">
                  <div>
                    <span className="text-muted-foreground">CNC</span>
                    <p className="font-medium text-foreground">
                      {fmtMin(j.quotedCncMin)} → {fmtMin(j.realCncMin)}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">PROG</span>
                    <p className="font-medium text-foreground">
                      {fmtMin(j.quotedProgMin)} → {fmtMin(j.realProgMin)}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Partia</span>
                    <p className="font-medium text-foreground">
                      {j.qty} szt. · {fmtKg(j.netMassKg)}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Cena</span>
                    <p className="font-medium text-foreground">{fmtPln(j.quotedPricePln)}</p>
                  </div>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      {zoomSrc && (
        <div onClick={() => setZoomSrc(null)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div onClick={(e) => e.stopPropagation()} className="max-h-[92vh] max-w-[92vw] overflow-auto rounded-2xl bg-white p-3">
            <img src={zoomSrc} alt="Rysunek" className="max-h-[84vh] w-auto object-contain" />
          </div>
        </div>
      )}
    </div>
  )
}
