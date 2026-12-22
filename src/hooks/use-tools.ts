import { eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'

import { db } from '@/db/client'
import { setSetting } from '@/db/repo'
import { settings } from '@/db/schema'
import { PINNED_TOOLS_KEY, TOOLS, type ToolKey } from '@/lib/tools'

/** The tools the user put on Home. None at first, so Home stays clean. */
export function useTools() {
  const { data } = useLiveQuery(db.select().from(settings).where(eq(settings.key, PINNED_TOOLS_KEY)))
  const keys = (data?.[0]?.value ?? '').split(',')
  const pinned = TOOLS.filter((tool) => keys.includes(tool.key))
  const toggle = (key: ToolKey, on: boolean) =>
    setSetting(
      PINNED_TOOLS_KEY,
      TOOLS.map((tool) => tool.key)
        .filter((k) => (k === key ? on : keys.includes(k)))
        .join(','),
    )
  return { pinned, toggle }
}
