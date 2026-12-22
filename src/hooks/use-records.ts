import { desc, eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'

import { db } from '@/db/client'
import { records, type ToolRecord } from '@/db/schema'

/** Live rows of one tool, newest first. `ready` is false until the first load. */
export function useRecords<Data = Record<string, never>>(kind: string) {
  const { data, updatedAt } = useLiveQuery(
    db.select().from(records).where(eq(records.kind, kind)).orderBy(desc(records.date), desc(records.id)),
    [kind],
  )
  return { rows: data as (Omit<ToolRecord, 'data'> & { data: Data })[], ready: updatedAt !== undefined }
}
