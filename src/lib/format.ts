/** Polish industrial formatting helpers (comma decimals, units, provenance badges). */

export type FieldSource = 'odczyt' | 'obliczenie' | 'zapytanie' | 'zalozenie' | 'recznie'

export function fmtPl(value: number | null | undefined, maxDecimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return new Intl.NumberFormat('pl-PL', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(value)
}

export function fmtPlFixed(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return new Intl.NumberFormat('pl-PL', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

export function fmtPln(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `${fmtPlFixed(value, 2)} zł`
}

export function fmtKg(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  const dec = Math.abs(value) < 2 ? 3 : 2
  return `${fmtPl(value, dec)} kg`
}

export function fmtMin(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `${fmtPl(value, 1)} min`
}

export function fmtPct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `${fmtPl(value, 1)}%`
}

export const PART_CLASS_LABELS: Record<string, string> = {
  rura_profil: 'Rura / Profil',
  blacha: 'Blacha cięta / gięta',
  walek_tuleja: 'Wałek / Tuleja',
  kostka_plyta: 'Kostka / Płyta',
  konstrukcja_spawana: 'Konstrukcja spawana',
}

export const PROVENANCE_META: Record<
  FieldSource,
  { label: string; short: string; className: string }
> = {
  odczyt: {
    label: 'Odczytane z rysunku',
    short: 'Rysunek',
    className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  obliczenie: {
    label: 'Obliczone z geometrii',
    short: 'Obliczone',
    className: 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  },
  zapytanie: {
    label: 'Z zapytania klienta',
    short: 'Zapytanie',
    className: 'border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
  },
  zalozenie: {
    label: 'Założenie — sprawdź',
    short: 'Sprawdź',
    className: 'border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  recznie: {
    label: 'Wpisane ręcznie',
    short: 'Ręcznie',
    className: 'border-border bg-muted text-foreground',
  },
}
