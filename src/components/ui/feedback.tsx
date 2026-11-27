import { useEffect, useRef, useState } from 'react'
import { RotateCcw, X } from 'lucide-react'

/**
 * Delays showing busy state by 180ms and holds for at least 320ms once visible
 * to prevent sub-100ms spinner flashes.
 */
export function useDelayedBusy(busy: boolean): boolean {
  const [visible, setVisible] = useState(false)
  const shownAtRef = useRef<number>(0)

  useEffect(() => {
    if (busy) {
      const showTimer = window.setTimeout(() => {
        shownAtRef.current = Date.now()
        setVisible(true)
      }, 180)
      return () => window.clearTimeout(showTimer)
    }

    if (!visible) return
    const elapsed = Date.now() - shownAtRef.current
    const remaining = Math.max(0, 320 - elapsed)
    const hideTimer = window.setTimeout(() => {
      setVisible(false)
    }, remaining)
    return () => window.clearTimeout(hideTimer)
  }, [busy, visible])

  return visible
}

interface UndoToastProps {
  message: string | null
  undoLabel: string
  onUndo?: () => void
  onDismiss: () => void
}

/**
 * Stacked overlay undo bar for reversible deletes. Never shifts page layout.
 */
export function UndoToast({ message, undoLabel, onUndo, onDismiss }: UndoToastProps) {
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(onDismiss, 5500)
    return () => window.clearTimeout(timer)
  }, [message, onDismiss])

  if (!message) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-md border border-border bg-popover px-3.5 py-2.5 text-xs text-popover-foreground shadow-lg"
    >
      <span>{message}</span>
      {onUndo && (
        <button
          type="button"
          onClick={() => {
            onUndo()
            onDismiss()
          }}
          className="inline-flex items-center gap-1 rounded border border-border bg-secondary px-2 py-1 font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <RotateCcw className="h-3 w-3" />
          <span>{undoLabel}</span>
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Zamknij"
        className="rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
