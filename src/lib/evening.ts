import { desc, isNull } from 'drizzle-orm'
import * as Notifications from 'expo-notifications'

import { db } from '@/db/client'
import { ensureMigrated } from '@/db/migrate'
import { addReply, learnedCategory } from '@/db/repo'
import { transactions, wallets } from '@/db/schema'
import { strings } from '@/i18n'
import { notifyBudgets } from '@/lib/budget-alert'
import { formatMoney, shortMoney } from '@/lib/format'
import { REMINDER_CHANNEL, setupNotifications } from '@/lib/notifications'
import { loadPreferences } from '@/lib/preferences'
import { parseMany } from '@/lib/quick'
import { EVENING_ID } from '@/lib/reminders'
import { finishSms } from '../../modules/sms-listener'

/** An answer after midnight is still about the day that was asked about. */
export function askedDay(now: Date): number {
  if (now.getHours() >= 5) return now.getTime()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59).getTime()
}

/** Save what was typed. Words that are not clear become a note, so nothing typed is lost. */
export async function saveReply(text: string) {
  const { entries, rest } = parseMany(text)
  const all = db.select().from(wallets).all()
  // The wallet last typed into. An SMS says nothing about where the small change comes from.
  const last = db
    .select({ id: transactions.walletId })
    .from(transactions)
    .where(isNull(transactions.smsBody))
    .orderBy(desc(transactions.id))
    .limit(1)
    .get()
  const wallet = all.find((w) => w.id === last?.id) ?? all[0]
  if (!wallet) {
    await addReply([], text.trim())
    return { entries: [], rest: [text.trim()], wallet: null }
  }
  const date = askedDay(new Date())
  await addReply(
    entries.map(({ type, amount, note, category }) => ({
      walletId: wallet.id,
      type,
      amount,
      category: (note && learnedCategory(type, { note })) || category,
      note: note || undefined,
      date,
    })),
    rest.join('\n'),
  )
  return { entries, rest, wallet: wallet.name }
}

/** Headless task (registered in index.js) for a reply typed in the evening question, also when the app is closed. */
export async function eveningTask({ text, startId }: { text: string; startId?: number }) {
  try {
    await ensureMigrated()
    const { lang, currency } = loadPreferences()
    const t = strings(lang)
    const money = (minor: number) => shortMoney(formatMoney(minor, currency, lang))
    await setupNotifications(lang)
    let title = t.evening.failed
    let body = text
    try {
      const { entries, rest, wallet } = await saveReply(text)
      const list = entries.map((e) => `${e.type === 'income' ? '+' : ''}${money(e.amount)} ${e.note}`.trim())
      if (rest.length) list.push(t.evening.kept(rest.join(', ')))
      title = entries.length ? t.evening.saved(wallet ?? '') : rest.length ? t.evening.asNote : t.evening.nothing
      body = list.join('\n')
    } catch {
      // The answer then says it was not saved, and shows the typed words again.
    }
    // It takes the place of the question, which otherwise shows a turning wheel forever.
    await Notifications.scheduleNotificationAsync({
      identifier: EVENING_ID,
      content: { title, body, data: { link: '/activity' } },
      trigger: { channelId: REMINDER_CHANNEL },
    })
    await notifyBudgets().catch(() => {})
  } finally {
    finishSms(startId)
  }
}
