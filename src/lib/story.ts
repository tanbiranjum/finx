import { dayStart } from '@/lib/date-range'

type Entry = { type: 'income' | 'expense'; amount: number; category: string; note: string | null; date: number }

export type Story = {
  income: number
  spent: number
  /** Difference from the month before in percent, or null when there is nothing to compare with. */
  change: number | null
  top: { category: string; amount: number; percent: number } | null
  biggest: { note: string | null; category: string; amount: number; date: number } | null
  /** Days so far without spending. */
  quietDays: number
  count: number
  spendCount: number
}

const spentIn = (list: Entry[]) => list.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount, 0)

/** A month in a few facts. `end` is the end of the month, or now while it is still running. */
export function monthStory(month: Entry[], before: Entry[], start: number, end: number): Story {
  const out = month.filter((e) => e.type === 'expense')
  const spent = spentIn(month)
  const last = spentIn(before)
  const byCategory = new Map<string, number>()
  for (const e of out) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount)
  const [top] = [...byCategory].sort((a, b) => b[1] - a[1])
  const biggest = out.reduce<Entry | null>((a, e) => (a && a.amount >= e.amount ? a : e), null)
  const days = Math.max(1, Math.round((dayStart(end - 1) - start) / 86400000) + 1)
  return {
    income: month.reduce((s, e) => s + (e.type === 'income' ? e.amount : 0), 0),
    spent,
    change: last ? Math.round(((spent - last) / last) * 100) : null,
    top: top ? { category: top[0], amount: top[1], percent: Math.round((top[1] / spent) * 100) } : null,
    biggest,
    quietDays: Math.max(0, days - new Set(out.filter((e) => e.date < end).map((e) => dayStart(e.date))).size),
    count: month.length,
    spendCount: out.length,
  }
}
