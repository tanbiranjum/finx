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
  return tokens(body).flatMap((t, index) => {
    const prev = body[t.start - 1] ?? ' '
    const next = body[t.end] ?? ' '
    const inCode = /[a-z]/i.test(next) || (/[a-z]/i.test(prev) && !/(?:tk|bdt)$/i.test(body.slice(0, t.start)))
    const inDate = /[/:-]/.test(next) || /[/:-]/.test(prev)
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
    amount: placeOf(list, input.amount),
    balance: input.balance === null ? null : placeOf(list, input.balance),
  }
  const back = parseWithFormat(format, body)
  const right =
    back?.amount === minor(list[input.amount]?.text ?? '') &&
    (input.balance === null || back?.balance === minor(list[input.balance].text))
  return right ? format : null
}

/** Read a message with a taught format. Null unless its first words and the words around the amount match. */
export function parseWithFormat(format: SmsFormat, body: string): ParsedSms | null {
  const list = tokens(body)
  if (headOf(list) !== format.head) return null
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
