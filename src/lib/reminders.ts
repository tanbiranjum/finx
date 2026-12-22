import * as Notifications from 'expo-notifications'

import { getSetting, listRecords } from '@/db/repo'
import { type Lang, strings } from '@/i18n'
import { formatDate } from '@/lib/format'
import type { NoteData } from '@/lib/note'
import { EVENING_CATEGORY, REMINDER_CHANNEL, setupNotifications } from '@/lib/notifications'
import { loadPreferences } from '@/lib/preferences'
import { type Warranty, warrantyEnd } from '@/lib/warranty'
import SmsListener from '../../modules/sms-listener'

/** Settings key: minutes after midnight for the evening question, or empty when it is off. */
export const EVENING_KEY = 'evening_at'
export const EVENING_DEFAULT = 21 * 60

/** The evening question and the answer to a reply share this, so the answer takes the question's place. */
export const EVENING_ID = 'finx-evening'
const PREFIX = 'finx-'
/** Days before a warranty ends. */
const WARRANTY_DAYS = [30, 3]

type Reminder = {
  id: string
  title: string
  body: string
  link: string
  /** One moment, or minutes after midnight for every day. */
  at?: number
  daily?: number
}
type Row<T> = { id: number; date: number; data: T }

/** Everything the phone should remind about, worked out from the data alone. */
export function wantedReminders(
  from: { notes: Row<NoteData>[]; warranties: Row<Warranty>[]; evening: string | null | undefined },
  lang: Lang,
  now: number,
): Reminder[] {
  const t = strings(lang)
  const list: Reminder[] = []
  for (const { id, data } of from.notes) {
    if (!data.remindAt || data.remindAt <= now) continue
    const [first = t.tools.items.notes.name, ...more] = [data.title ?? '', ...data.text.split('\n')].filter((l) =>
      l.trim(),
    )
    const body = more.join('\n').slice(0, 300)
    list.push({ id: `note-${id}`, at: data.remindAt, title: first, body, link: `/modals/note?id=${id}` })
  }
  for (const { id, date, data } of from.warranties) {
    const end = warrantyEnd(date, data.months)
    for (const days of WARRANTY_DAYS) {
      const day = new Date(end)
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate() - days, 10).getTime()
      if (at <= now) continue
      list.push({
        id: `warranty-${id}-${days}`,
        at,
        title: t.warranty.alert(data.name),
        body: t.warranty.ends(formatDate(end, lang)),
        link: '/tools/warranty',
      })
    }
  }
  if (from.evening)
    list.push({
      id: 'evening',
      daily: Number(from.evening),
      title: t.evening.question,
      body: t.evening.example,
      link: '/modals/transaction-form',
    })
  return list
}

/** Without leave for exact alarms, Android may ring this much later. */
const LATE = 60 * 60 * 1000

async function wantedSince(since: number, lang: Lang) {
  return wantedReminders(
    {
      notes: listRecords('note') as unknown as Row<NoteData>[],
      warranties: listRecords('warranty') as unknown as Row<Warranty>[],
      evening: await getSetting(EVENING_KEY),
    },
    lang,
    since,
  )
}

/** Whether anything is still to be reminded about. */
export const hasReminders = async () => (await wantedSince(Date.now(), 'en')).length > 0

let queue: Promise<void> = Promise.resolve()

/** Make the phone's list of reminders match the data. Safe to call at any time. */
export function syncReminders(): Promise<void> {
  queue = queue.then(sync, sync)
  return queue
}

async function sync() {
  const { lang } = loadPreferences()
  const now = Date.now()
  const all = await wantedSince(now - LATE, lang)
  const isLate = (r: Reminder) => r.at !== undefined && r.at <= now
  // Its time has passed but the phone has not rung yet. Cancelling it now would lose it.
  const late = new Set(all.filter(isLate).map((r) => PREFIX + r.id))
  const wanted = all.filter((r) => !isLate(r))
  // The whole reminder is its own mark: any change to it, also of language, sets it again.
  // So does leave to ring on time, because Android fixes that when a reminder is set.
  const onTime = SmsListener?.canRingOnTime?.() ?? true
  const marks = new Map(wanted.map((r) => [PREFIX + r.id, JSON.stringify({ ...r, onTime })]))
  const right = new Set<string>()
  for (const { identifier, content } of await Notifications.getAllScheduledNotificationsAsync()) {
    if (!identifier.startsWith(PREFIX) || late.has(identifier)) continue
    if (marks.get(identifier) === content.data?.mark) right.add(identifier)
    else await Notifications.cancelScheduledNotificationAsync(identifier)
  }
  if (!wanted.length) return
  await setupNotifications(lang)
  const { DATE, DAILY } = Notifications.SchedulableTriggerInputTypes
  for (const { id, title, body, link, at, daily } of wanted) {
    const identifier = PREFIX + id
    if (right.has(identifier)) continue
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title,
        body,
        data: { link, mark: marks.get(identifier) },
        ...(daily !== undefined && { categoryIdentifier: EVENING_CATEGORY }),
      },
      trigger:
        daily === undefined
          ? { type: DATE, date: at as number, channelId: REMINDER_CHANNEL }
          : { type: DAILY, hour: Math.floor(daily / 60), minute: daily % 60, channelId: REMINDER_CHANNEL },
    })
  }
}
