import type { Look } from '@/constants/theme'
import { db } from '@/db/client'
import { settings } from '@/db/schema'
import { deviceLang, type Lang } from '@/i18n'

export type Mode = 'auto' | 'light' | 'dark'

export type Preferences = {
  look: Look
  mode: Mode
  lang: Lang
  hideAmounts: boolean
  /** Amma mode: large Bangla text and three buttons. */
  simple: boolean
  currency: string
}

/** Keys in the `settings` table. */
export const PREF_KEYS = {
  look: 'look',
  mode: 'mode',
  lang: 'language',
  hideAmounts: 'hide_amounts',
  simple: 'simple_mode',
  currency: 'currency',
} as const

/** Read preferences from settings rows. A missing or unknown value falls back to the default. */
export function parsePreferences(rows: { key: string; value: string }[]): Preferences {
  const get = (key: string) => rows.find((r) => r.key === key)?.value
  const mode = get(PREF_KEYS.mode)
  const lang = get(PREF_KEYS.lang)
  const simple = get(PREF_KEYS.simple) === '1'
  return {
    look: get(PREF_KEYS.look) === 'sky' ? 'sky' : 'dew',
    mode: mode === 'light' || mode === 'dark' ? mode : 'auto',
    // Amma mode is Bangla only. The chosen language comes back when it is turned off.
    lang: simple ? 'bn' : lang === 'en' || lang === 'bn' ? lang : deviceLang(),
    hideAmounts: get(PREF_KEYS.hideAmounts) === '1',
    simple,
    currency: get(PREF_KEYS.currency) ?? 'BDT',
  }
}

/** Preferences right now, for code without React (widget, SMS import, first render). */
export function loadPreferences(): Preferences {
  return parsePreferences(db.select().from(settings).all())
}
