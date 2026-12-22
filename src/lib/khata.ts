import { type Lang, strings } from '@/i18n'
import { dayStart } from '@/lib/date-range'
import { asciiDigits, formatDate, formatMoney } from '@/lib/format'
import { advance } from '@/lib/recurrence'

/** Setting: the Bangla year whose khata is open. */
export const KHATA_YEAR_KEY = 'khata_year'
export const KHATA_SHOP_KEY = 'khata_shop'

/** The Bangla year. In Bangladesh it starts on 14 April every year. */
export function banglaYear(day: Date): number {
  const started = day.getMonth() > 3 || (day.getMonth() === 3 && day.getDate() >= 14)
  return day.getFullYear() - (started ? 593 : 594)
}

/** From Pohela Boishakh to the end of April, Home offers to open the new khata. */
export function khataSeason(day: Date): boolean {
  return day.getMonth() === 3 && day.getDate() >= 14
}

/** A Bangladeshi mobile number for links, such as 8801712345678. Null when it is not one. */
export function mobileNumber(phone: string | null | undefined): string | null {
  const digits = asciiDigits(phone ?? '').replace(/\D/g, '')
  const m = digits.match(/^(?:00)?(?:88)?(01[3-9]\d{8})$/)
  return m ? `88${m[1]}` : null
}

/** A polite reminder, always in Bangla. The person can change it before sending. */
export function reminderText(d: { name: string; amount: number; dueDate: number | null; currency: string }): string {
  const late = d.dueDate !== null && d.dueDate < dayStart(Date.now())
  const due = d.dueDate ? ` ${formatDate(d.dueDate, 'bn')} তারিখে দেওয়ার কথা${late ? ' ছিল' : ''}।` : ''
  return `প্রিয় ${d.name}, আশা করি ভালো আছেন। আপনার কাছে আমার ${formatMoney(d.amount, d.currency, 'bn')} পাওনা আছে।${due} সুবিধামতো দিলে উপকার হয়। ধন্যবাদ।`
}

/** The next instalment date after `paid` instalments. */
export function nextDue(start: number, every: 'weekly' | 'monthly', paid: number): number {
  const anchor = { dayOfMonth: new Date(start).getDate() }
  let date = start
  for (let i = 0; i < paid; i++) date = advance(date, every, 1, anchor)
  return date
}

/** "Due 3 Jan 2027", or that it is late. */
export function dueLabel(dueDate: number, today: number, lang: Lang): { text: string; late: boolean } {
  const t = strings(lang).debt
  const late = dueDate < today
  const date = formatDate(dueDate, lang)
  return { text: late ? t.lateSince(date) : t.dueOn(date), late }
}
