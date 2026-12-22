import { gte } from 'drizzle-orm'

import { db } from '@/db/client'
import { getSetting } from '@/db/repo'
import { recurring, transactions, wallets } from '@/db/schema'
import { BUDGET_KEY, safeToday, WIDGET_SAFE_KEY } from '@/lib/budget'
import { loadPreferences } from '@/lib/preferences'
import type { BalanceWidgetData } from './balance-widget'

function monthStart(): number {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
}

/** Compute the figures shown on the balance widget straight from the DB. */
export async function getWidgetData(): Promise<BalanceWidgetData> {
  const ws = await db.select().from(wallets)
  const total = ws.reduce((s, w) => s + w.balance, 0)

  const txs = await db.select().from(transactions).where(gte(transactions.date, monthStart()))
  const income = txs.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const spend = txs.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)

  const budget = Number((await getSetting(BUDGET_KEY)) ?? 0)
  const wanted = budget > 0 && (await getSetting(WIDGET_SAFE_KEY)) === '1'
  const safe = wanted ? safeToday(budget, txs, await db.select().from(recurring), Date.now()).today : null

  return { total, safe, income, spend, prefs: loadPreferences() }
}
