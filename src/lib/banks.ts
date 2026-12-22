import { asciiDigits } from './format'
import { type ParsedSms, parseBkashSms, parseCityBankSms, parseStanChartSms } from './sms-parser'

/** Banks whose SMS we can map to a wallet. Add a parser to enable auto-import. */
export type BankId = 'citybank' | 'stanchart' | 'bkash'

export type Bank = {
  id: BankId
  /** Human label shown in the wallet form picker. */
  label: string
  /** Normalized sender tokens (uppercase letters only) that identify this bank. */
  senderAliases: string[]
  /** Parse a message body into a transaction, or null if unsupported/unmatched. */
  parse: (body: string) => ParsedSms | null
  /** False while the parser is still a stub (selectable, but won't import yet). */
  supported: boolean
}

export const BANKS: Bank[] = [
  {
    id: 'citybank',
    label: 'CITY BANK',
    // Real sender "CITY BANK" normalizes to CITYBANK.
    senderAliases: ['CITYBANK'],
    parse: parseCityBankSms,
    supported: true,
  },
  {
    id: 'stanchart',
    label: 'StanChartBD',
    senderAliases: ['STANCHARTBD', 'STANDARDCHARTERED', 'SCBANK', 'SCB'],
    parse: parseStanChartSms,
    supported: true,
  },
  {
    id: 'bkash',
    label: 'bKash',
    senderAliases: ['BKASH'],
    parse: parseBkashSms,
    supported: true,
  },
]

export function normalizeSender(sender: string): string {
  return sender.toUpperCase().replace(/[^A-Z]/g, '')
}

/** Find the bank a raw SMS sender belongs to, or null. */
export function bankForSender(sender: string): Bank | null {
  const n = normalizeSender(sender)
  return BANKS.find((b) => b.senderAliases.some((a) => n.includes(a))) ?? null
}

/**
 * How a sender is stored for a format the user taught: its letters, or a short code
 * such as 16216. Null for a phone number, because a person can fake those messages.
 */
export function taughtSender(sender: string): string | null {
  const letters = normalizeSender(sender)
  if (letters.length > 1) return letters
  const digits = asciiDigits(sender).replace(/\D/g, '')
  return digits.length >= 3 && digits.length <= 6 ? digits : null
}

/** What `wallets.smsSender` holds: a bank id, or `own:` and a taught sender. */
export function senderId(sender: string): string | null {
  const own = taughtSender(sender)
  return bankForSender(sender)?.id ?? (own && `own:${own}`)
}

export function bankById(id: string | null | undefined): Bank | null {
  return BANKS.find((b) => b.id === id) ?? null
}

/**
 * Read a bank message that was shared or copied, so without its sender. Only bKash is certain, by its TrxID.
 * The other readers know amounts but not whose message it is, so then the bank is left open.
 */
export function readShared(body: string): (ParsedSms & { bank?: string }) | null {
  if (/\bTrxID\b/i.test(body)) {
    const read = parseBkashSms(body)
    return read && { ...read, ...(!/nagad|rocket|upay/i.test(body) && { bank: 'bkash' }) }
  }
  return parseCityBankSms(body) ?? parseStanChartSms(body)
}
