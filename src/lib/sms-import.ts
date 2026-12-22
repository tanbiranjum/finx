import { and, eq, gte } from 'drizzle-orm'

import { db } from '@/db/client'
import { ensureMigrated } from '@/db/migrate'
import { addSmsTransaction, findWalletBySmsSender, getSetting, learnedCategory } from '@/db/repo'
import { transactions } from '@/db/schema'
import { runAutoBackup } from '@/lib/backup'
import { bankForSender } from '@/lib/banks'
import { detectFakeSms, FAKE_SMS_KEY } from '@/lib/fake-sms'
import { notifyFakeSms, notifyTxImported, setupNotifications } from '@/lib/notifications'
import { loadPreferences } from '@/lib/preferences'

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

  const bank = bankForSender(sender)
  if (!bank) return
  const parsed = bank.parse(body)
  if (!parsed) return

  const wallet = await findWalletBySmsSender(bank.id)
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
  const txId = await addSmsTransaction({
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
    amount: parsed.amount,
    walletName: wallet.name,
    note: parsed.note,
    currency,
    lang,
  })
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
export async function smsImportTask(data: IncomingSms) {
  await ensureMigrated().catch(() => {})
  // Each step stands alone: a failed one must not stop the next or crash the task.
  for (const step of [warnIfFake, importSms, () => runAutoBackup()]) await step(data).catch(() => {})
}
