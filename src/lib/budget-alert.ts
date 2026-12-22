import * as Notifications from 'expo-notifications'

import { db } from '@/db/client'
import { claimBudgetAlerts } from '@/db/repo'
import { categories } from '@/db/schema'
import { categoryKey, categoryLabel } from '@/lib/categories'
import { notifyBudget, setupNotifications } from '@/lib/notifications'
import { loadPreferences } from '@/lib/preferences'

/** Tell the user about each category budget that just got close to its limit or passed it. */
export async function notifyBudgets(): Promise<void> {
  // Without permission nobody would see the alert, so do not use it up.
  if (!(await Notifications.getPermissionsAsync()).granted) return
  const alerts = claimBudgetAlerts()
  if (!alerts.length) return
  const { lang, currency } = loadPreferences()
  await setupNotifications(lang)
  const own = new Map(
    db
      .select()
      .from(categories)
      .all()
      .map((c) => [categoryKey(c.id), c.name]),
  )
  for (const alert of alerts)
    await notifyBudget(
      { ...alert, name: own.get(alert.category) ?? categoryLabel(alert.category, lang) },
      currency,
      lang,
    )
}
