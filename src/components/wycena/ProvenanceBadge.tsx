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

const STUDIO_STYLES: Record<FieldSource, string> = {
  odczyt: 'bg-[#E6F4EA] text-[#146C2E] dark:bg-emerald-950/50 dark:text-emerald-300',
  obliczenie: 'bg-primary-soft/65 text-primary-soft-ink dark:bg-sky-950/50 dark:text-sky-300',
  zapytanie: 'bg-surface-high text-foreground',
  zalozenie: 'bg-[#FEF7E0] text-[#B06000] dark:bg-amber-950/50 dark:text-amber-300',
  recznie: 'bg-surface-high text-muted-foreground',
}

export function ProvenanceBadge({ source, compact = false }: { source?: string; compact?: boolean }) {
  const key = (source && source in PROVENANCE_META ? source : 'zalozenie') as FieldSource
  const meta = PROVENANCE_META[key]
  const Icon = ICONS[key]
  return (
    <span
      title={meta.label}
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium leading-none ${STUDIO_STYLES[key]}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{compact ? meta.short : meta.short}</span>
    </span>
  )
}
