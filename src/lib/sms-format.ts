import { asciiDigits } from '@/lib/format'
import type { ParsedSms } from '@/lib/sms-parser'

/** Record kind under which taught formats are saved. */
export const SMS_FORMAT = 'sms_format'

/** The words around a number. They stay the same from one message to the next. */
type Place = { before: string; after: string }

export type SmsFormat = {
  sender: string
  type: 'income' | 'expense'
  /** The first words, which say what kind of message it is. Also used as the note. */
  head: string
  /** Words such as credited, debited or failed, in order. Another message must have the same ones. */
  signals: string
  amount: Place
  balance: Place | null
}

type Token = { text: string; start: number; end: number; number: boolean }

function tokens(body: string): Token[] {
  return [...asciiDigits(body).matchAll(/\d[\d,]*(?:\.\d+)?|[a-z]+|[\u0980-\u09ff]+/gi)].map((m) => ({
    text: m[0],
    start: m.index,
    end: m.index + m[0].length,
    number: /^\d/.test(m[0]),
  }))
}

// Words that change what a message means. When they differ, FinX skips the message,
// because a missed one is better than money in the wrong direction. English words must
// match whole, or the name "Billal" would count as "bill".
// ponytail: a list can miss a word, so every import also posts a notification with Undo.
const SIGNALS = new Set(
  (
    'credit credited credits cr debit debited debits dr to from in out by received receive receives sent send sends ' +
    'paid pay payment deposit deposited withdraw withdrawn withdrawal cash transfer transferred purchase purchased ' +
    'spent added deducted charged refund refunded reversed reversal returned fail fails failed failure declined ' +
    'denied cancelled canceled rejected blocked held hold expired error unable cannot could unsuccessful successful ' +
    'successfully success insufficient low pending processing request requested requesting will not no due bill offer ' +
    'bonus cashback win won otp থেকে নাই নি না'
  )
    .normalize('NFC')
    .split(' '),
)
// Bangla words take endings, so here the beginning is enough.
const BANGLA_SIGNALS =
  'জমা উত্তোলন ক্রেডিট ডেবিট পেয়ে পাঠা পেমেন্ট পরিশোধ কেটে কাটা খরচ ফেরত ব্যর্থ বাতিল স্থগিত ব্লক সফল হয়নি অপর্যাপ্ত অফার বোনাস ক্যাশ'
    .normalize('NFC')
    .split(' ')

const signalsOf = (list: Token[]) =>
  list
    .map((t) => t.text.toLowerCase().normalize('NFC'))
    .filter((word) => SIGNALS.has(word) || BANGLA_SIGNALS.some((s) => word.startsWith(s)))
    .join(' ')

const shape = (list: Token[]) => list.map((t) => (t.number ? '#' : t.text.toLowerCase())).join(' ')
const headOf = (list: Token[]) => shape(list.slice(0, 2))
const placeOf = (list: Token[], i: number): Place => ({
  before: shape(list.slice(Math.max(0, i - 2), i)),
  after: shape(list.slice(i + 1, i + 2)),
})
const minor = (text: string) => Math.round(Number(text.replace(/,/g, '')) * 100)

export type SmsNumber = { index: number; text: string }

/** Numbers that could be money, for the person to tap. Phone numbers, dates and codes are left out. */
export function numbersIn(body: string): SmsNumber[] {
  const text = asciiDigits(body)
  return tokens(body).flatMap((t, index) => {
    const before = text.slice(0, t.start)
    const after = text.slice(t.end)
    const inCode =
      (/^[a-z]/i.test(after) && !/^(?:tk|bdt)(?![a-z])/i.test(after)) ||
      (/[a-z]$/i.test(before) && !/(?:tk|bdt)$/i.test(before))
    // 12/05, 10:33 and 12-May, but not "500/-" or "Balance:500".
    const inDate = /^(?:[/:]\d|-[\da-z])/i.test(after) || /(?:\d[/:]|[\da-z]-)$/i.test(before)
    const long = t.text.replace(/\D/g, '').length >= 10
    return t.number && !inCode && !inDate && !long && minor(t.text) > 0 ? [{ index, text: t.text }] : []
  })
}

/** Learn a format from one message, or null when the result would not read that message right. */
export function learnFormat(
  body: string,
  input: { sender: string; type: 'income' | 'expense'; amount: number; balance: number | null },
): SmsFormat | null {
  const list = tokens(body)
  const format: SmsFormat = {
    sender: input.sender,
    type: input.type,
    head: headOf(list),
    signals: signalsOf(list),
    amount: placeOf(list, input.amount),
    balance: input.balance === null ? null : placeOf(list, input.balance),
  }
  const back = parseWithFormat(format, body)
  const right =
    back?.amount === minor(list[input.amount]?.text ?? '') &&
    (input.balance === null || back?.balance === minor(list[input.balance].text))
  return right ? format : null
}

/** Read a message with a taught format. Null unless its first words, its signal words and the words around the amount match. */
export function parseWithFormat(format: SmsFormat, body: string): ParsedSms | null {
  const list = tokens(body)
  if (headOf(list) !== format.head || signalsOf(list) !== format.signals) return null
  const find = (place: Place) => {
    const i = list.findIndex((t, n) => {
      const here = placeOf(list, n)
      return t.number && here.before === place.before && here.after === place.after
    })
    return i < 0 ? undefined : minor(list[i].text)
  }
  const amount = find(format.amount)
  if (!amount) return null
  const note = format.head.replace(/#/g, '').trim()
  return {
    type: format.type,
    amount,
    balance: format.balance ? find(format.balance) : undefined,
    note: note ? note[0].toUpperCase() + note.slice(1) : undefined,
  }
}
