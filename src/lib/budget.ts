import type { Recurring } from '@/db/schema'
import { dayStart } from '@/lib/date-range'
import { advance } from '@/lib/recurrence'

/** Settings keys. The budget is in minor units, for one month. */
export const BUDGET_KEY = 'budget'
export const WIDGET_SAFE_KEY = 'widget_safe'

const DAY = 86400000

/** Settings key: monthly limits by category, as JSON in minor units. */
export const CATEGORY_BUDGETS_KEY = 'category_budgets'

export function parseBudgets(value: string | null | undefined): Record<string, number> {
  try {
    const entries = Object.entries(JSON.parse(value ?? '{}') ?? {})
    return Object.fromEntries(entries.filter((e): e is [string, number] => Number(e[1]) > 0))
  } catch {
    return {}
  }
}

/** 80: nearly used up. 100: more was spent than the limit. */
export type BudgetLevel = 0 | 80 | 100

export function budgetLevel(spent: number, limit: number): BudgetLevel {
  return spent > limit ? 100 : spent * 100 >= limit * 80 ? 80 : 0
}

type Entry = { type: 'income' | 'expense'; amount: number; date: number }
type Rule = Pick<
  Recurring,
  'type' | 'amount' | 'nextRun' | 'endDate' | 'frequency' | 'interval' | 'weekday' | 'dayOfMonth' | 'month' | 'active'
>

export function monthRange(now: number): { start: number; end: number } {
  const d = new Date(now)
  return {
    start: new Date(d.getFullYear(), d.getMonth(), 1).getTime(),
    end: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(),
  }
}

/** Every time an active rule will still post before `until`, soonest first. */
export function upcoming<R extends Rule>(rules: R[], until: number): { rule: R; date: number }[] {
  const list: { rule: R; date: number }[] = []
  for (const rule of rules) {
    if (!rule.active) continue
    let date = rule.nextRun
    while (date < until && (rule.endDate == null || date <= rule.endDate)) {
      list.push({ rule, date })
      date = advance(date, rule.frequency, rule.interval, rule)
    }
  }
  return list.sort((a, b) => a.date - b.date)
}

const sum = (rows: { amount: number }[]) => rows.reduce((s, r) => s + r.amount, 0)

export type Safe = { today: number; spent: number; bills: number; daysLeft: number }

/**
 * What can still be spent today: the budget, less what is spent and the bills still
 * to come, shared over the days left. A repeating bill posted today is counted like
 * one paid earlier, so rent day does not look like overspending. Those are the
 * entries dated exactly at midnight; typed ones have the time of day.
 */
export function safeToday(budget: number, entries: Entry[], rules: Rule[], now: number): Safe {
  const { start, end } = monthRange(now)
  const today = dayStart(now)
  const spentRows = entries.filter((e) => e.type === 'expense' && e.date >= start && e.date < end)
  const expenses = rules.filter((r) => r.type === 'expense')
  const spentToday = sum(spentRows.filter((e) => e.date > today))
  const spent = sum(spentRows)
  const bills = sum(upcoming(expenses, end).map((u) => u.rule))
  const daysLeft = Math.round((end - today) / DAY)
  const share = Math.floor((budget - (spent - spentToday) - bills) / daysLeft)
  return { today: share - spentToday, spent, bills, daysLeft }
}

/** Fees inside entries, plus entries that are a fee themselves. */
export function feesIn(entries: { type: string; category: string; amount: number; fee: number | null }[]): number {
  return entries
    .filter((e) => e.type === 'expense')
    .reduce((s, e) => s + (e.category === 'fees' ? e.amount : (e.fee ?? 0)), 0)
}

/**
 * When the last electricity recharge should run out. The earlier recharges were used
 * up between the first and the last one, which gives the use per day. Null until
 * there are two recharges at least a day apart. Uses the last six, because use
 * changes with the season.
 */
export function meterEnds(recharges: { amount: number; date: number }[]): number | null {
  // Two recharges on one day are one bigger recharge.
  const byDay = new Map<number, { amount: number; date: number }>()
  for (const r of recharges) {
    const day = byDay.get(dayStart(r.date))
    byDay.set(dayStart(r.date), {
      amount: r.amount + (day?.amount ?? 0),
      date: Math.max(r.date, day?.date ?? 0),
    })
  }
  const list = [...byDay.values()]
    .filter((r) => r.amount > 0)
    .sort((a, b) => a.date - b.date)
    .slice(-6)
  const last = list.at(-1)
  if (!last || last.date - list[0].date < DAY) return null
  const perMs = sum(list.slice(0, -1)) / (last.date - list[0].date)
  return last.date + last.amount / perMs
}

/** What the bank's SMS says minus what FinX says. Less than one taka is only rounding. */
export function balanceGap(wallet: { balance: number; smsBalance: number | null }): number {
  const gap = wallet.smsBalance == null ? 0 : wallet.smsBalance - wallet.balance
  return Math.abs(gap) < 100 ? 0 : gap
}
