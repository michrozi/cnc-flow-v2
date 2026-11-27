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

export function ProvenanceBadge({ source, compact = false }: { source?: string; compact?: boolean }) {
  const key = (source && source in PROVENANCE_META ? source : 'zalozenie') as FieldSource
  const meta = PROVENANCE_META[key]
  const Icon = ICONS[key]
  return (
    <span
      title={meta.label}
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium leading-none ${meta.className}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{compact ? meta.short : meta.label}</span>
    </span>
  )
}
