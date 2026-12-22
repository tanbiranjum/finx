import { and, eq, gte } from 'drizzle-orm'

import { db } from '@/db/client'
import { ensureMigrated } from '@/db/migrate'
import { addSmsTransaction, findWalletBySmsSender, getSetting, learnedCategory, listRecords } from '@/db/repo'
import { transactions } from '@/db/schema'
import { runAutoBackup } from '@/lib/backup'
import { bankForSender, senderId, taughtSender } from '@/lib/banks'
import { notifyBudgets } from '@/lib/budget-alert'
import { detectFakeSms, FAKE_SMS_KEY } from '@/lib/fake-sms'
import { notifyFakeSms, notifyTxImported, setupNotifications } from '@/lib/notifications'
import { loadPreferences } from '@/lib/preferences'
import { parseWithFormat, SMS_FORMAT, type SmsFormat } from '@/lib/sms-format'
import { finishSms } from '../../modules/sms-listener'

/** Settings key for the "auto-import bank SMS" toggle. */
export const SMS_IMPORT_KEY = 'sms_import'

export type IncomingSms = { sender: string; body: string }

/**
 * Import a single bank SMS: match the bank, parse it, add a transaction to the
 * mapped wallet, and post a notification. Shared by the live in-app listener and
 * the headless (app-killed) receiver, so it is dedup- and toggle-aware.
 */
export async function importSms({ sender, body }: IncomingSms): Promise<void> {
  if ((await getSetting(SMS_IMPORT_KEY)) !== '1') return

  const source = senderId(sender)
  if (!source) return
  // The built-in reader goes first: it also knows fees and shops.
  const parsed = bankForSender(sender)?.parse(body) ?? parseTaught(taughtSender(sender), body)
  if (!parsed) return

  const wallet = await findWalletBySmsSender(source)
  if (!wallet) return

  // Skip if the same message was already imported in the last 2 minutes — the
  // live listener and the headless receiver can both fire for one SMS.
  const since = Date.now() - 120_000
  const [dupe] = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(eq(transactions.smsBody, body), gte(transactions.createdAt, since)))
    .limit(1)
  if (dupe) return

  const { shop } = parsed
  const { id: txId, amount } = await addSmsTransaction({
    walletId: wallet.id,
    type: parsed.type,
    amount: parsed.amount,
    category: (shop && learnedCategory(parsed.type, { shop })) ?? parsed.category ?? 'other',
    note: parsed.note,
    smsBody: body,
    shop,
    fee: parsed.fee,
    balance: parsed.balance,
  })

  const { lang, currency } = loadPreferences()
  await setupNotifications(lang)
  await notifyTxImported({
    txId,
    type: parsed.type,
    amount,
    walletName: wallet.name,
    note: parsed.note,
    currency,
    lang,
  })
}

/** Try the formats the user taught for this sender. */
function parseTaught(sender: string | null, body: string) {
  for (const { data } of listRecords(SMS_FORMAT)) {
    const format = data as SmsFormat
    const parsed = format.sender === sender ? parseWithFormat(format, body) : null
    if (parsed) return parsed
  }
  return null
}

/** Warn when a "you got money" SMS came from a normal number. The message is not kept. */
async function warnIfFake(sms: IncomingSms): Promise<void> {
  if ((await getSetting(FAKE_SMS_KEY)) !== '1') return
  const fake = detectFakeSms(sms)
  if (!fake) return
  const { lang } = loadPreferences()
  await setupNotifications(lang)
  await notifyFakeSms(fake, lang)
}

/** Headless task entry (registered in index.js) for every SMS, also when the app is killed. */
export async function smsImportTask({ startId, ...data }: IncomingSms & { startId?: number }) {
  await ensureMigrated().catch(() => {})
  // Each step stands alone: a failed one must not stop the next or crash the task.
  for (const step of [warnIfFake, importSms, notifyBudgets, () => runAutoBackup({ photos: false })])
    await step(data).catch(() => {})
  finishSms(startId)
}
