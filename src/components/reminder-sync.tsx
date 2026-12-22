import { eq, inArray } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useEffect } from 'react'
import { AppState, Platform } from 'react-native'

import { db } from '@/db/client'
import { records, settings } from '@/db/schema'
import { usePreferences } from '@/hooks/use-preferences'
import { EVENING_KEY, syncReminders } from '@/lib/reminders'

/** Sets the phone's reminders again whenever notes, warranties, the evening question or the language change. */
export function ReminderSync() {
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(records)
      .where(inArray(records.kind, ['note', 'warranty'])),
  )
  const { data: evening, updatedAt: ready } = useLiveQuery(
    db.select().from(settings).where(eq(settings.key, EVENING_KEY)),
  )
  const { lang } = usePreferences()

  // The sync reads the data itself. These only say when.
  useEffect(() => {
    if (Platform.OS !== 'web' && updatedAt && ready) syncReminders().catch(() => {})
  }, [data, evening, lang, updatedAt, ready])

  // Back from the phone's settings, where exact alarms can be allowed.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncReminders().catch(() => {})
    })
    return () => sub.remove()
  }, [])

  return null
}
