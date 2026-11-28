import { FileUp, Loader2, X } from 'lucide-react'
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
    reader.onerror = () => reject(new Error(`Błąd pliku ${file.name}`))
    reader.readAsDataURL(file)
  })
}

export function UploadPanel({
  title = 'Pliki',
  buttonLabel = 'Analizuj pliki',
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
      setError(err instanceof Error ? err.message : 'Błąd odczytu')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        addFiles(e.dataTransfer.files)
      }}
      className="rounded-2xl bg-surface px-4 py-3"
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.webp,.step,.stp,.dxf,.xlsx,.csv"
        onChange={(e) => addFiles(e.target.files)}
        className="hidden"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex h-8 items-center gap-2 rounded-full bg-background px-3.5 text-xs font-medium text-foreground ring-1 ring-border transition-colors hover:bg-surface-high focus-visible:outline-2 focus-visible:outline-ring"
          >
            <FileUp className="h-3.5 w-3.5 text-primary" />
            <span>{title}</span>
          </button>
          <span className="text-xs text-muted-foreground">PDF · STEP · DXF · PNG · XLSX</span>
        </div>

        <input
          id="upload-client-code"
          type="text"
          aria-label="Klient"
          placeholder="Klient (np. KTR-A)"
          value={clientCode}
          onChange={(e) => setClientCode(e.target.value)}
          className="h-8 w-44 rounded-full bg-background px-3.5 font-mono text-xs text-foreground ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {selected.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
          <div className="flex flex-wrap gap-1.5">
            {selected.map((f, idx) => (
              <span
                key={`${f.name}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-background px-2.5 py-1 font-mono text-[11px] ring-1 ring-border"
              >
                <span>{f.name}</span>
                <button
                  type="button"
                  onClick={() => setSelected((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Usuń ${f.name}`}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleRun}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground transition-colors hover:opacity-90 disabled:opacity-60"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{busy ? 'Analiza...' : buttonLabel}</span>
          </button>
        </div>
      )}

      {error && (
        <p className="mt-2 rounded-xl bg-[#FCE8E6] dark:bg-rose-950/40 px-3 py-2 text-xs text-[#B3261E] dark:text-rose-300">
          {error}
        </p>
      )}
    </div>
  )
}
