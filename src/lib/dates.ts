/** Date helpers. Everything that used to be a hardcoded literal
 *  ('2026-11-27', '2026-11-30', 'WZ/2026/11/…') now goes through here,
 *  so the app keeps working after any given calendar date. */

/** YYYY-MM-DD in the shop's local time zone (Europe/Warsaw by default). */
export function isoDay(date: Date = new Date(), timeZone = 'Europe/Warsaw'): string {
  // en-CA gives ISO-8601 ordering (YYYY-MM-DD)
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

/** Full ISO-8601 timestamp in UTC — use for `created_at` style columns. */
export function isoStamp(date: Date = new Date()): string {
  return date.toISOString()
}

/** YYYY-MM-DD shifted by `days` from `base` (accepts YYYY-MM-DD or Date). */
export function addDays(base: string | Date, days: number): string {
  const start = typeof base === 'string' ? new Date(`${base}T12:00:00Z`) : new Date(base.getTime())
  start.setUTCDate(start.getUTCDate() + days)
  return start.toISOString().slice(0, 10)
}

/** TRUE when `day` (YYYY-MM-DD) is today or already in the past. */
export function isDue(day: string | null | undefined, today = isoDay()): boolean {
  if (!day) return false
  return day.slice(0, 10) <= today
}

/** Human WZ number for the current month: WZ/2026/12/417. */
export function wzNumber(seq: number, date: Date = new Date()): string {
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  return `WZ/${year}/${month}/${String(seq).padStart(3, '0')}`
}
