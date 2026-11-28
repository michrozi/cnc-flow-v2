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
  title = 'Wgraj pliki',
  buttonLabel = 'Analizuj',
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
      className="ui-panel px-4 py-3"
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
          <button type="button" onClick={() => inputRef.current?.click()} className="ui-btn ui-btn-secondary">
            <FileUp className="h-4 w-4 shrink-0 text-primary" />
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
          className="ui-input w-full sm:w-52 font-mono"
        />
      </div>

      {selected.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex flex-wrap gap-2">
            {selected.map((f, idx) => (
              <span key={`${f.name}-${idx}`} className="ui-badge border border-border bg-surface font-mono text-foreground">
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
            className="ui-btn ui-btn-primary disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{busy ? 'Analiza...' : buttonLabel}</span>
          </button>
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
    </div>
  )
}
