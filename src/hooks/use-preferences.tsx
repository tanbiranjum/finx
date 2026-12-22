import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react'
import { Appearance, Platform } from 'react-native'

import { db } from '@/db/client'
import { settings } from '@/db/schema'
import { strings } from '@/i18n'
import { formatDate, formatMoney, formatTime, localDigits, shortMoney } from '@/lib/format'
import { loadPreferences, type Preferences, parsePreferences } from '@/lib/preferences'

// The default covers screens shown before the database is ready.
const PreferencesContext = createContext<Preferences>(parsePreferences([]))

/** Live look, language and display settings for the whole app. Mount after migrations. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  // Read once up front so the first frame already has the right look and language.
  const [initial] = useState(loadPreferences)
  const { data, updatedAt } = useLiveQuery(db.select().from(settings))
  const next = updatedAt ? parsePreferences(data) : initial
  const { look, mode, lang, hideAmounts, simple, currency } = next
  const value = useMemo(
    () => ({ look, mode, lang, hideAmounts, simple, currency }),
    [look, mode, lang, hideAmounts, simple, currency],
  )

  // Native parts (status bar, keyboard, system dialogs) follow the chosen mode too.
  useEffect(() => {
    if (Platform.OS !== 'web') Appearance.setColorScheme(mode === 'auto' ? 'unspecified' : mode)
  }, [mode])

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

export function usePreferences(): Preferences {
  return useContext(PreferencesContext)
}

/** Text in the user's language. */
export function useT() {
  return strings(usePreferences().lang)
}

/** Money, dates and digits in the user's language and currency. */
export function useFormat() {
  const { lang, currency } = usePreferences()
  return useMemo(
    () => ({
      lang,
      money: (minor: number) => formatMoney(minor, currency, lang),
      /** Leaves out ".00". */
      short: (minor: number) => shortMoney(formatMoney(minor, currency, lang)),
      date: (epochMs: number) => formatDate(epochMs, lang),
      time: (epochMs: number) => formatTime(epochMs, lang),
      digits: (text: string | number) => localDigits(text, lang),
    }),
    [lang, currency],
  )
}
