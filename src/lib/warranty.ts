export type Warranty = { name: string; months: number; photo?: string; shop?: string }

/** The last day. Bought on 31 August with 6 months, it ends on the last day of February. */
export function warrantyEnd(bought: number, months: number): number {
  const d = new Date(bought)
  const last = new Date(d.getFullYear(), d.getMonth() + months + 1, 0).getDate()
  return new Date(d.getFullYear(), d.getMonth() + months, Math.min(d.getDate(), last)).getTime()
}
