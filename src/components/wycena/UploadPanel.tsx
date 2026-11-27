import { FileUp, Image as ImageIcon, Loader2, X } from 'lucide-react'
import { useRef, useState } from 'react'

interface UploadPanelProps {
  title?: string
  buttonLabel?: string
  defaultClientCode?: string
  onSubmitFiles: (payload: { clientCode: string; files: Array<{ name: string; b64: string }> }) => Promise<void>
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const res = String(reader.result || '')
      const idx = res.indexOf(',')
      resolve(idx >= 0 ? res.slice(idx + 1) : res)
    }
    reader.onerror = () => reject(new Error(`Nie udało się wczytać pliku ${file.name}`))
    reader.readAsDataURL(file)
  })
}

export function UploadPanel({
  title = 'Wgraj rysunki i zapytanie',
  buttonLabel = 'Odczytaj dokumentację i utwórz wycenę',
  defaultClientCode = '',
  onSubmitFiles,
}: UploadPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [clientCode, setClientCode] = useState(defaultClientCode)
  const [selected, setSelected] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function addFiles(list: FileList | null) {
    if (!list) return
    setError(null)
    setSelected((prev) => [...prev, ...Array.from(list)])
  }

  async function handleRun() {
    if (selected.length === 0) return
    setBusy(true)
    setError(null)
    try {
      const encoded = await Promise.all(
        selected.map(async (file) => ({ name: file.name, b64: await fileToBase64(file) })),
      )
      await onSubmitFiles({ clientCode: clientCode.trim(), files: encoded })
      setSelected([])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd podczas odczytu plików.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Obsługiwane formaty: PDF, PNG, JPG, WEBP, STEP, STP, DXF, XLSX, CSV. Wgraj pojedynczy rysunek albo cały pakiet jednego detalu.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-muted-foreground" htmlFor="upload-client-code">
            Klient z CRM
          </label>
          <input
            id="upload-client-code"
            type="text"
            placeholder="Przypisz z CRM np. KTR-A"
            value={clientCode}
            onChange={(e) => setClientCode(e.target.value)}
            className="w-44 rounded-md border border-input bg-background px-2.5 py-1 text-xs font-mono text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          />
        </div>
      </div>

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          addFiles(e.dataTransfer.files)
        }}
        className="mt-3 flex flex-col items-center justify-center rounded-md border border-dashed border-input bg-muted/40 px-4 py-5 text-center"
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.png,.jpg,.jpeg,.webp,.step,.stp,.dxf,.xlsx,.csv"
          onChange={(e) => addFiles(e.target.files)}
          className="hidden"
        />
        <div className="flex items-center gap-2 text-muted-foreground">
          <ImageIcon className="h-5 w-5 text-primary" />
          <FileUp className="h-5 w-5 text-primary" />
        </div>
        <p className="mt-2 text-xs text-foreground">
          Upuść rysunek 2D, zdjęcie, model STEP, plik DXF lub arkusz zapytania
        </p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-2.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          Wybierz pliki z dysku
        </button>
      </div>

      {selected.length > 0 && (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {selected.map((f, idx) => (
              <span
                key={`${f.name}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded border border-border bg-muted px-2 py-1 text-xs font-mono"
              >
                <span>{f.name}</span>
                <button
                  type="button"
                  onClick={() => setSelected((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Usuń ${f.name}`}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleRun}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{busy ? 'Odczyt geometrii, OCR i weryfikacja kolizji...' : buttonLabel}</span>
          </button>
        </div>
      )}

      {error && (
        <p className="mt-2 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
    </div>
  )
}
