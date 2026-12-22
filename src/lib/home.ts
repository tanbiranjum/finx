import { splitAmount } from '@/lib/split'

/** Bazar prices: what one kilo, piece or litre cost. */
export type Purchase = { name: string; qty: number; unit: string }
/** One line of the bazar list. Its price is in `amount`. */
export type BazarItem = { name: string; qty?: number; unit?: string; done?: boolean }

/** "ডিম ১ ডজন, চাল ৫ কেজি" as separate lines. The comma inside 1,200 does not split. */
export const bazarLines = (text: string) =>
  text
    .split(/\n|,(?![\d০-৯])|(?<![\d০-৯]),/)
    .map((line) => line.trim())
    .filter(Boolean)

type PriceRow = { id: number; amount: number; date: number; data: Purchase }

export const unitPrice = (amount: number, qty: number) => (qty > 0 ? Math.round(amount / qty) : 0)
const itemKey = (p: Pick<Purchase, 'name' | 'unit'>) => `${p.name.trim().toLowerCase().normalize('NFC')}|${p.unit}`

/** Every item with its purchases, newest first. The same thing by kilo and by piece are two items. */
export function priceItems<T extends PriceRow>(
  rows: T[],
): { key: string; rows: T[]; last: number; before: number | null }[] {
  const items = new Map<string, T[]>()
  for (const row of [...rows].sort((a, b) => b.date - a.date || b.id - a.id)) {
    const key = itemKey(row.data)
    items.set(key, [...(items.get(key) ?? []), row])
  }
  return [...items].map(([key, list]) => ({
    key,
    rows: list,
    last: unitPrice(list[0].amount, list[0].data.qty),
    before: list[1] ? unitPrice(list[1].amount, list[1].data.qty) : null,
  }))
}

/** A clay bank. Moves are plus for money in and minus for money out. Broken means it was full once and is empty now. */
export function jarState(goal: number, moves: { amount: number; date: number }[]) {
  let saved = 0
  let wasFull = false
  for (const m of [...moves].sort((a, b) => a.date - b.date)) {
    saved += m.amount
    if (saved >= goal) wasFull = true
  }
  return {
    saved,
    full: saved >= goal,
    broken: wasFull && saved <= 0,
    percent: Math.floor((Math.max(0, saved) / goal) * 100),
  }
}

export const ANA_IN_BHORI = 16

/** Value of gold at a price for one bhori. */
export function goldValue(bhori: number, ana: number, price: number): number {
  return Math.round((bhori + ana / ANA_IN_BHORI) * price)
}

export const REMIT_PARTS = ['family', 'house', 'savings', 'loan'] as const
export type RemitPart = (typeof REMIT_PARTS)[number]
/** Share in percent, and the wallet it goes to. Null means it stays where it arrived. */
export type RemitPlan = Record<RemitPart, { percent: number; walletId: number | null }>

export const REMIT_PLAN: RemitPlan = {
  family: { percent: 50, walletId: null },
  house: { percent: 20, walletId: null },
  savings: { percent: 20, walletId: null },
  loan: { percent: 10, walletId: null },
}

export function remitAmounts(amount: number, plan: RemitPlan): Record<RemitPart, number> {
  const parts = splitAmount(
    amount,
    REMIT_PARTS.map((k) => plan[k].percent),
  )
  return Object.fromEntries(REMIT_PARTS.map((k, i) => [k, parts[i]])) as Record<RemitPart, number>
}
