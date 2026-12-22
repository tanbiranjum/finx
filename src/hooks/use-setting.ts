import { eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'

import { db } from '@/db/client'
import { settings } from '@/db/schema'

/** One live setting. `undefined` while loading, `null` when it was never set. */
export function useSetting(key: string): string | null | undefined {
  const { data, updatedAt } = useLiveQuery(db.select().from(settings).where(eq(settings.key, key)), [key])
  return updatedAt === undefined ? undefined : (data[0]?.value ?? null)
}
