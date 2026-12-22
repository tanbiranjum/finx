import { type Lang, strings } from '@/i18n'

// Money and digits are formatted by hand: Android's built-in formatting varies
// between phones, and Bangla digits + lakh commas must look the same everywhere.

const SYMBOLS: Record<string, string> = {
  BDT: '৳',
  USD: '$',
  EUR: '€',
  GBP: '£',
  PKR: '₨',
  INR: '₹',
  TRY: '₺',
  JPY: '¥',
}
/** Currencies grouped as 1,23,45,678 instead of 12,345,678. */
const LAKH = ['BDT', 'INR', 'PKR']

const BN_DIGITS = '০১২৩৪৫৬৭৮৯'

/** Show digits in the given language. */
export function localDigits(text: string | number, lang: Lang): string {
  const s = String(text)
  return lang === 'bn' ? s.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]) : s
}

/** Turn Bangla digits into 0-9, for reading what the user typed. */
export function asciiDigits(text: string): string {
  return text.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
}

export function currencySymbol(currency: string): string {
  return SYMBOLS[currency] ?? `${currency} `
}

/** Format integer minor units (cents), e.g. −৳1,24,560.00. */
export function formatMoney(minor: number, currency = 'BDT', lang: Lang = 'en'): string {
  const abs = Math.abs(Math.round(minor))
  const whole = String(Math.floor(abs / 100))
  const grouped = LAKH.includes(currency)
    ? whole.replace(/\B(?=(\d{2})*\d{3}$)/g, ',')
    : whole.replace(/\B(?=(\d{3})+$)/g, ',')
  const text = `${grouped}.${String(abs % 100).padStart(2, '0')}`
  return `${minor < 0 && abs > 0 ? '−' : ''}${currencySymbol(currency)}${localDigits(text, lang)}`
}

/** Without ".00", for places with little room. */
export const shortMoney = (text: string) => text.replace(/\.(00|০০)$/, '')

/** Stand-in for an amount the user chose to hide. */
export function hiddenMoney(currency = 'BDT'): string {
  return `${currencySymbol(currency)}••••`
}

/** Parse a user-entered decimal string (English or Bangla digits) into integer minor units. */
export function parseMoney(input: string): number {
  const n = Number(asciiDigits(input).replace(/[^0-9.]/g, ''))
  if (!Number.isFinite(n)) return 0
  return Math.round(n * 100)
}

export function formatDate(epochMs: number, lang: Lang = 'en'): string {
  const d = new Date(epochMs)
  return localDigits(`${d.getDate()} ${strings(lang).monthsInDate[d.getMonth()]} ${d.getFullYear()}`, lang)
}

/** 9:05 PM, or রাত ৯:০৫. */
export function formatTime(epochMs: number, lang: Lang = 'en'): string {
  const d = new Date(epochMs)
  const clock = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`
  return strings(lang).clock(d.getHours(), localDigits(clock, lang))
}

export const CURRENCIES = ['BDT', 'USD', 'EUR', 'GBP', 'PKR', 'INR', 'AED', 'TRY', 'JPY'] as const
