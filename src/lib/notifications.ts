import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

import { type Lang, strings } from '@/i18n'
import type { FakeSms } from './fake-sms'
import { formatMoney, localDigits, shortMoney } from './format'

/** Category whose two action buttons appear on auto-imported SMS transactions. */
export const SMS_TX_CATEGORY = 'sms_tx'
export const ACTION_UNDO = 'undo'
export const ACTION_VIEW = 'view'

const WARNING_CHANNEL = 'fake_sms'
export const REMINDER_CHANNEL = 'reminders'

/** The evening question, which can be answered in the notification. `ReplyReceiver.kt` knows the button by name. */
export const EVENING_CATEGORY = 'evening'
const ACTION_REPLY = 'evening_reply'

let configuredLang: Lang | null = null

/**
 * Setup: show banners while foregrounded, register the Undo/View
 * action category, and (Android) create the default channel. Safe to call
 * repeatedly: work runs once per language, so the buttons follow a language change.
 */
export async function setupNotifications(lang: Lang): Promise<void> {
  if (configuredLang === lang) return
  configuredLang = lang
  const t = strings(lang).notifications

  Notifications.setNotificationHandler({
    handleNotification: async ({ request }) => ({
      shouldPlaySound: request.content.data?.warning === true || request.content.data?.mark !== undefined,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  })

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: t.channel,
      importance: Notifications.AndroidImportance.DEFAULT,
    })
    await Notifications.setNotificationChannelAsync(WARNING_CHANNEL, {
      name: strings(lang).fakeSms.channel,
      importance: Notifications.AndroidImportance.HIGH,
    })
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
      name: strings(lang).reminders.channel,
      importance: Notifications.AndroidImportance.HIGH,
    })
  }

  await Notifications.setNotificationCategoryAsync(SMS_TX_CATEGORY, [
    // Undo opens the app too. In a closed app Android keeps only the last tapped button,
    // so a second Undo would silently cancel the first.
    { identifier: ACTION_VIEW, buttonTitle: t.view, options: { opensAppToForeground: true } },
    { identifier: ACTION_UNDO, buttonTitle: t.undo, options: { opensAppToForeground: true, isDestructive: true } },
  ])
  const { reply, example } = strings(lang).evening
  await Notifications.setNotificationCategoryAsync(EVENING_CATEGORY, [
    {
      identifier: ACTION_REPLY,
      buttonTitle: reply,
      textInput: { placeholder: example, submitButtonTitle: reply },
      options: { opensAppToForeground: false },
    },
  ])
}

/** Ask for notification permission once; returns whether it's granted. */
export async function ensureNotificationPermission(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync()
  if (status === 'granted') return true
  const req = await Notifications.requestPermissionsAsync()
  return req.status === 'granted'
}

/** Post the "transaction added from SMS" notification with Undo + View actions. */
export async function notifyTxImported(input: {
  txId: number
  type: 'income' | 'expense'
  amount: number
  walletName: string
  note?: string
  currency: string
  lang: Lang
}): Promise<void> {
  const sign = input.type === 'income' ? '+' : '−'
  const title = `${sign}${formatMoney(input.amount, input.currency, input.lang)} · ${input.walletName}`
  const t = strings(input.lang).notifications
  const body = input.note?.trim() || (input.type === 'income' ? t.received : t.payment)
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data: { txId: input.txId },
      categoryIdentifier: SMS_TX_CATEGORY,
    },
    trigger: null,
  })
}

/** Loud warning about a "you got money" SMS that came from a normal number. */
export async function notifyFakeSms({ amount, number, brand }: FakeSms, lang: Lang): Promise<void> {
  const t = strings(lang).fakeSms
  await Notifications.scheduleNotificationAsync({
    content: {
      title: t.title,
      body: t.body(formatMoney(amount, 'BDT', lang), localDigits(number, lang), brand),
      data: { warning: true },
    },
    trigger: { channelId: WARNING_CHANNEL },
  })
}

/** A category budget is nearly used up, or was passed. */
export async function notifyBudget(
  input: { name: string; level: number; spent: number; limit: number },
  currency: string,
  lang: Lang,
): Promise<void> {
  const t = strings(lang).budget
  const money = (minor: number) => shortMoney(formatMoney(minor, currency, lang))
  const { name, spent, limit } = input
  await Notifications.scheduleNotificationAsync({
    content: {
      title: input.level === 100 ? t.alertOver(name, money(spent - limit)) : t.alertNear(name, money(limit - spent)),
      body: t.used(money(spent), money(limit)),
      data: { budget: true },
    },
    trigger: null,
  })
}
