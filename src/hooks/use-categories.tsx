import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { createContext, type ReactNode, useContext, useMemo } from 'react'

import { db } from '@/db/client'
import { categories } from '@/db/schema'
import { usePreferences } from '@/hooks/use-preferences'
import {
  categoryKey,
  categoryLabel,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type WalletIconName,
} from '@/lib/categories'

export type CategoryItem = { key: string; label: string; icon: WalletIconName; customId?: number }

type Categories = {
  expense: CategoryItem[]
  income: CategoryItem[]
  label: (key: string) => string
  icon: (key: string) => WalletIconName
}

const CategoriesContext = createContext<Categories | null>(null)

/** Built-in and own categories, with names in the user's language. Mount inside PreferencesProvider. */
export function CategoriesProvider({ children }: { children: ReactNode }) {
  const { lang } = usePreferences()
  const { data } = useLiveQuery(db.select().from(categories))

  const value = useMemo<Categories>(() => {
    const listFor = (type: 'income' | 'expense'): CategoryItem[] => {
      const own = data
        .filter((c) => c.type === type)
        .map((c) => ({ key: categoryKey(c.id), label: c.name, icon: c.icon as WalletIconName, customId: c.id }))
      const builtIn = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
      return [...own, ...builtIn.map((c) => ({ ...c, label: categoryLabel(c.key, lang) }))]
    }
    const expense = listFor('expense')
    const income = listFor('income')
    const byKey = new Map([...income, ...expense].map((c) => [c.key, c]))
    return {
      expense,
      income,
      label: (key) => byKey.get(key)?.label ?? categoryLabel(/^c\d+$/.test(key) ? 'other' : key, lang),
      icon: (key) => byKey.get(key)?.icon ?? 'dots-horizontal-circle',
    }
  }, [data, lang])

  return <CategoriesContext.Provider value={value}>{children}</CategoriesContext.Provider>
}

export function useCategories(): Categories {
  const value = useContext(CategoriesContext)
  if (!value) throw new Error('useCategories must be used within CategoriesProvider')
  return value
}
