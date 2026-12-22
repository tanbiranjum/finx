import { bn } from './bn'
import { en, type Strings } from './en'

export type Lang = 'en' | 'bn'

/** Text for one language. Plain function, so the widget and headless tasks can use it too. */
export function strings(lang: Lang): Strings {
  return lang === 'bn' ? bn : en
}

/** Bangla when the phone is set to Bangla, else English. */
export function deviceLang(): Lang {
  return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('bn') ? 'bn' : 'en'
}
