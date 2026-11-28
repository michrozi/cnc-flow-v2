import { Calculator, CheckCircle2, FileSpreadsheet, HelpCircle, Pencil } from 'lucide-react'
import { PROVENANCE_META } from '#/lib/format'
import type { FieldSource } from '#/lib/format'

const ICONS: Record<FieldSource, typeof CheckCircle2> = {
  odczyt: CheckCircle2,
  obliczenie: Calculator,
  zapytanie: FileSpreadsheet,
  zalozenie: HelpCircle,
  recznie: Pencil,
}

const STYLES: Record<FieldSource, string> = {
  odczyt: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  obliczenie: 'bg-primary-soft text-primary-soft-ink',
  zapytanie: 'bg-surface text-foreground border border-border',
  zalozenie: 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
  recznie: 'bg-surface text-muted-foreground border border-border',
}

export function ProvenanceBadge({ source }: { source?: string; compact?: boolean }) {
  const key = (source && source in PROVENANCE_META ? source : 'zalozenie') as FieldSource
  const meta = PROVENANCE_META[key]
  const Icon = ICONS[key]
  return (
    <span title={meta.label} className={`ui-badge ${STYLES[key]}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{meta.short}</span>
    </span>
  )
}
