import { gte } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useEffect } from 'react'

import { db } from '@/db/client'
import { recurring, transactions, wallets } from '@/db/schema'
import { usePreferences } from '@/hooks/use-preferences'
import { notifyBudgets } from '@/lib/budget-alert'
import { updateBalanceWidget } from '@/widgets/update'

function monthStart(): number {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
}

/**
 * Keeps the Android home-screen balance widget in sync: re-pushes whenever a
 * wallet balance, this month's transactions, or a display preference changes. Mounted once at root.
 */
export function WidgetUpdater() {
  const { data: ws } = useLiveQuery(db.select().from(wallets))
  const { data: txs } = useLiveQuery(db.select().from(transactions).where(gte(transactions.date, monthStart())))

  const { data: rules } = useLiveQuery(db.select().from(recurring))

  const prefs = usePreferences()

  useEffect(() => {
    updateBalanceWidget()
  }, [ws, txs, rules, prefs])

  // Any entry can push a category over its budget: typed, repeating or from an SMS.
  useEffect(() => {
    notifyBudgets().catch(() => {})
  }, [txs])

  return null
}
