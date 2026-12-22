import { inArray } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useEffect } from 'react'
import { PermissionsAndroid, Platform } from 'react-native'

import { db } from '@/db/client'
import { setSetting } from '@/db/repo'
import { settings } from '@/db/schema'
import { usePreferences } from '@/hooks/use-preferences'
import type { Lang } from '@/i18n'
import { FAKE_SMS_KEY } from '@/lib/fake-sms'
import { ensureNotificationPermission, setupNotifications } from '@/lib/notifications'
import { SMS_IMPORT_KEY } from '@/lib/sms-import'

export { SMS_IMPORT_KEY } from '@/lib/sms-import'

/** Ask for SMS and notification permission. True only when both are allowed. */
export async function askSmsPermissions(lang: Lang): Promise<boolean> {
  const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS)
  if (granted !== PermissionsAndroid.RESULTS.GRANTED) return false
  await setupNotifications(lang)
  return ensureNotificationPermission()
}

/**
 * Android-only: when "auto-import bank SMS" or the fake SMS warning is on, ensure the SMS + notification
 * permissions are granted and the notification category is set up. The actual
 * import runs in a manifest-declared headless task (see modules/sms-listener +
 * src/lib/sms-import), so it works even when the app has been swiped away.
 */
export function SmsImporter() {
  const { data } = useLiveQuery(
    db
      .select()
      .from(settings)
      .where(inArray(settings.key, [SMS_IMPORT_KEY, FAKE_SMS_KEY])),
  )
  const { lang } = usePreferences()
  const enabled = data?.some((s) => s.value === '1') ?? false
  const warning = data?.some((s) => s.key === FAKE_SMS_KEY && s.value === '1') ?? false

  useEffect(() => {
    if (Platform.OS !== 'android' || !enabled) return
    askSmsPermissions(lang).then((ok) => {
      // Without permission no warning can appear, so the switch must not say it is on.
      if (!ok && warning) setSetting(FAKE_SMS_KEY, '0')
    })
  }, [enabled, warning, lang])

  return null
}
