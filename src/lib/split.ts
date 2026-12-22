/** Split minor units by weight. The parts always add up to the total, to the last poisha. */
export function splitAmount(total: number, weights: number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0)
  if (sum <= 0) return weights.map(() => 0)
  const exact = weights.map((w) => (total * w) / sum)
  const parts = exact.map(Math.floor)
  let left = total - parts.reduce((s, p) => s + p, 0)
  // The leftover poisha go to the parts that lost the most by rounding down.
  const order = exact.map((e, i) => ({ i, lost: e - Math.floor(e) })).sort((a, b) => b.lost - a.lost || a.i - b.i)
  for (const { i } of order) {
    if (left <= 0) break
    parts[i]++
    left--
  }
  return parts
}

export type MessMeal = { member: string; count: number }
export type MessCost = { member: string; amount: number; split: 'meals' | 'equal' }
export type MessPerson = { name: string; meals: number; paid: number; cost: number; balance: number }

/** Names typed as one line: "Rafi, Sumon, Tareq". */
export function namesIn(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[,،\n]+/)
        .map((n) => n.trim())
        .filter(Boolean),
    ),
  ]
}

/** The one name that was changed in a list, or null. It can be a fixed spelling or a new person, so ask. */
export function changedName(before: string[], after: string[]): { from: string; to: string } | null {
  if (before.length !== after.length) return null
  const gone = before.filter((n) => !after.includes(n))
  const fresh = after.filter((n) => !before.includes(n))
  return gone.length === 1 && fresh.length === 1 ? { from: gone[0], to: fresh[0] } : null
}

/**
 * A mess month. Bazar is shared by meals eaten, bills such as gas or the cook are
 * shared equally. `balance` is what a person gets back, or still gives when below zero.
 */
export function messTotals(names: string[], meals: MessMeal[], costs: MessCost[]) {
  // Someone taken off the list keeps what they ate and paid.
  const all = [
    ...new Set([...names, ...meals.filter((m) => m.count).map((m) => m.member), ...costs.map((c) => c.member)]),
  ]
  const eaten = all.map((n) => meals.filter((m) => m.member === n).reduce((s, m) => s + m.count, 0))
  const totalMeals = eaten.reduce((s, n) => s + n, 0)
  const sum = (split: MessCost['split']) => costs.filter((c) => c.split === split).reduce((s, c) => s + c.amount, 0)
  const bazar = sum('meals')
  // With no meals written yet, share the bazar equally instead of losing it.
  const equal = names.length ? all.map((n) => (names.includes(n) ? 1 : 0)) : all.map(() => 1)
  const byMeals = splitAmount(bazar, totalMeals ? eaten : equal)
  const byHead = splitAmount(sum('equal'), equal)
  const people: MessPerson[] = all.map((name, i) => {
    const paid = costs.filter((c) => c.member === name).reduce((s, c) => s + c.amount, 0)
    const cost = byMeals[i] + byHead[i]
    return { name, meals: eaten[i], paid, cost, balance: paid - cost }
  })
  return { people, totalMeals, rate: totalMeals ? Math.round(bazar / totalMeals) : 0, total: bazar + sum('equal') }
}

/** Zakat is 2.5% of the net amount once it reaches nisab. */
export function zakatDue(net: number, nisab: number): number {
  return nisab > 0 && net >= nisab ? Math.round(net / 40) : 0
}
