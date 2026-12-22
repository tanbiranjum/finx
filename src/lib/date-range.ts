import { type Lang, strings } from '@/i18n'
import { localDigits } from '@/lib/format'

export type Gran = 'week' | 'month' | 'year' | 'fiscal' | 'all'

export const GRANS: Gran[] = ['week', 'month', 'year', 'fiscal', 'all']

const MS_DAY = 86400000

/** Epoch ms of midnight (local) for the day containing `epochMs`. */
export function dayStart(epochMs: number): number {
  const d = new Date(epochMs)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Human day header: Today / Yesterday / "Monday, 22 Jun". */
export function dayLabel(dayStartMs: number, todayStartMs: number, lang: Lang): string {
  const t = strings(lang)
  if (dayStartMs === todayStartMs) return t.common.today
  if (dayStartMs === todayStartMs - MS_DAY) return t.common.yesterday
  const d = new Date(dayStartMs)
  return localDigits(`${t.weekdays[d.getDay()]}, ${d.getDate()} ${t.monthsShort[d.getMonth()]}`, lang)
}

/** Group date-bearing rows into [dayStart, rows][] sorted newest-first. */
export function groupByDay<T extends { date: number }>(rows: T[]): [number, T[]][] {
  const map = new Map<number, T[]>()
  for (const t of rows) {
    const key = dayStart(t.date)
    const arr = map.get(key)
    if (arr) arr.push(t)
    else map.set(key, [t])
  }
  return [...map.entries()].sort((a, b) => b[0] - a[0])
}

/**
 * First days of the government's fiscal years after the change the cabinet approved
 * on 17 August 2026. Until then each starts on 1 July. 2027-28 has only nine months.
 * Change only this if the dates move.
 */
const APRIL_YEARS_FROM = new Date(2028, 3, 1)

/** Inclusive start, exclusive end of the fiscal year containing `day`. */
export function fiscalYear(day: Date): { start: Date; end: Date } {
  const month = day >= APRIL_YEARS_FROM ? 3 : 6
  const year = day.getMonth() >= month ? day.getFullYear() : day.getFullYear() - 1
  const start = new Date(year, month, 1)
  const end = new Date(year + 1, month, 1)
  return { start, end: start < APRIL_YEARS_FROM && end > APRIL_YEARS_FROM ? APRIL_YEARS_FROM : end }
}

/** Inclusive start, exclusive end (epoch ms) for the period containing `anchor`. */
export function bounds(gran: Gran, anchor: Date): { start: number; end: number } {
  const y = anchor.getFullYear()
  const m = anchor.getMonth()
  const d = anchor.getDate()
  const ms = (date: Date) => date.getTime()

  switch (gran) {
    case 'week': {
      const offset = (anchor.getDay() + 6) % 7 // days since Monday
      const start = new Date(y, m, d - offset)
      return { start: ms(start), end: ms(start) + 7 * MS_DAY }
    }
    case 'month':
      return { start: ms(new Date(y, m, 1)), end: ms(new Date(y, m + 1, 1)) }
    case 'year':
      return { start: ms(new Date(y, 0, 1)), end: ms(new Date(y + 1, 0, 1)) }
    case 'fiscal': {
      const { start, end } = fiscalYear(anchor)
      return { start: ms(start), end: ms(end) }
    }
    default:
      return { start: 0, end: Number.MAX_SAFE_INTEGER }
  }
}

/** Move the anchor one period in `dir` (+1 next, -1 prev). */
export function shiftAnchor(gran: Gran, anchor: Date, dir: 1 | -1): Date {
  const y = anchor.getFullYear()
  const m = anchor.getMonth()
  switch (gran) {
    case 'week':
      return new Date(anchor.getTime() + dir * 7 * MS_DAY)
    case 'month':
      return new Date(y, m + dir, 1)
    case 'year':
      return new Date(y + dir, 0, 1)
    case 'fiscal': {
      const { start, end } = fiscalYear(anchor)
      return dir === 1 ? end : fiscalYear(new Date(start.getTime() - 1)).start
    }
    default:
      return anchor
  }
}

export function periodLabel(gran: Gran, anchor: Date, lang: Lang): string {
  const t = strings(lang)
  const months = t.monthsShort
  const { start, end } = bounds(gran, anchor)
  switch (gran) {
    case 'week': {
      const s = new Date(start)
      const e = new Date(end - MS_DAY)
      return localDigits(`${s.getDate()} ${months[s.getMonth()]} – ${e.getDate()} ${months[e.getMonth()]}`, lang)
    }
    case 'month':
      return localDigits(`${months[anchor.getMonth()]} ${anchor.getFullYear()}`, lang)
    case 'year':
      return localDigits(anchor.getFullYear(), lang)
    case 'fiscal': {
      const y = new Date(start).getFullYear()
      return localDigits(`${y}–${String(y + 1).slice(2)}`, lang)
    }
    default:
      return t.period.allTime
  }
}
