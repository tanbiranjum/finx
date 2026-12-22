import type { Wallet } from '@/db/schema'
import type { WalletIconName } from '@/lib/categories'

export const WALLET_KINDS = ['cash', 'bank', 'mobile'] as const
export type WalletKind = (typeof WALLET_KINDS)[number]

export const KIND_ICONS = { cash: 'cash', bank: 'bank', mobile: 'cellphone' } as const

// Bangla letters such as "য়" can be stored in two ways, so both sides are normalized.
const words = (source: string) => new RegExp(source.normalize('NFC'), 'i')
const MOBILE = words('b-?kash|nagad|rocket|upay|cellfin|m-?cash|mobile|বিকাশ|রকেট|উপায়|মোবাইল')
const BANK = words('bank|\\bcard|visa|account|a/c|dbbl|brac|ব্যাংক|ব্যাঙ্ক|কার্ড|একাউন্ট|অ্যাকাউন্ট')
// "নগদ" alone is also a mobile brand, but as a wallet name it nearly always means cash.
const CASH = words('cash|নগদ|ক্যাশ')

/** Cash, bank or mobile money. The person's choice wins, otherwise the SMS sender and the name decide. */
export function walletKind(w: Pick<Wallet, 'name' | 'smsSender' | 'icon'> & { kind?: WalletKind | null }): WalletKind {
  if (w.kind) return w.kind
  const name = w.name.normalize('NFC')
  if (MOBILE.test(`${name} ${w.smsSender ?? ''}`)) return 'mobile'
  if (w.smsSender || BANK.test(name)) return 'bank'
  if (CASH.test(name)) return 'cash'
  return w.icon === 'bank' || w.icon === 'credit-card' ? 'bank' : 'cash'
}

/** The icon to draw. A wallet that still has the default one shows its kind, so cash and bKash look different. */
export function walletIcon(w: Parameters<typeof walletKind>[0]): WalletIconName {
  return w.icon === 'wallet' ? KIND_ICONS[walletKind(w)] : (w.icon as WalletIconName)
}
