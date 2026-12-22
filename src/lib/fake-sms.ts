import { asciiDigits, parseMoney } from '@/lib/format'

/** Settings key for the "warn me about fake money SMS" switch. */
export const FAKE_SMS_KEY = 'fake_sms_alert'

export type FakeSms = { amount: number; number: string; brand: 'bKash' | 'Nagad' | 'Rocket' | null }

// Bangla letters such as য় can be stored in two ways. NFC makes both the same.
const re = (source: string) => new RegExp(source.normalize('NFC'), 'i')

const AMOUNT = re(
  String.raw`(?:\btk\.?|\bbdt|৳|টাকা)\s*(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(?:tk\b|bdt\b|taka\b|টাকা|৳)`,
)
const MONEY_IN = re(String.raw`\breceived\b|\bcash[\s-]*in\b|\bcredited\b|পেয়েছেন|জমা হয়েছে|ক্রেডিট হয়েছে|ক্যাশ[\s-]*ইন`)
// "নগদ" is left out: it also means "cash".
const PAYMENT = re(String.raw`\bt(?:rx|xn)\s*id|balance|bkash|nagad|rocket|ট্রানজেকশন|ব্যালেন্স|বিকাশ|রকেট`)
const SIDE_AMOUNT = new RegExp(
  re(String.raw`(?:balance|fee|charge|ব্যালেন্স|চার্জ)[^\d.।]{0,12}(?:tk\.?|bdt|৳)?[^\d.।]{0,3}\d[\d,]*(?:\.\d+)?`),
  'gi',
)
// People talking about money: "I received…", "did you receive…", "পেয়েছেন কি?"
const CHAT = new RegExp(
  re(
    String.raw`\b(?:i|we|i've|have you|did you|u)\s+(?:have\s+|just\s+|already\s+|not\s+)*received?\b|\bnot\s+(?:yet\s+)?received\b|পেয়েছেন\s*(?:কি|নাকি|তো|\?)`,
  ),
  'gi',
)
const BRANDS = [
  ['bKash', re('bkash|বিকাশ')],
  ['Nagad', re('nagad')],
  ['Rocket', re('rocket|রকেট')],
] as const

/**
 * A "you got money" message sent from a normal mobile number. It cannot see a
 * faked sender name, so null never means the message is safe.
 */
export function detectFakeSms({ sender, body }: { sender: string; body: string }): FakeSms | null {
  const number = asciiDigits(sender)
    .replace(/[\s()-]/g, '')
    .match(/^(?:\+?88|0088)?(01\d{9})$/)?.[1]
  if (!number) return null

  const text = asciiDigits(body).normalize('NFC')
  const amount = text.replace(SIDE_AMOUNT, '').match(AMOUNT) ?? text.match(AMOUNT)
  if (!amount || !PAYMENT.test(text) || !MONEY_IN.test(text.replace(CHAT, ''))) return null
  return {
    amount: parseMoney(amount[1] ?? amount[2]),
    number,
    brand: BRANDS.find(([, name]) => name.test(text))?.[0] ?? null,
  }
}
