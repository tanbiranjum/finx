import { migrate } from 'drizzle-orm/expo-sqlite/migrator'

import { db } from '@/db/client'
import migrations from '@/db/migrations'

/**
 * For the widget and SMS tasks. After an app update they can run before the app
 * is opened, when the database still has the old layout. Does nothing if it is current.
 */
export function ensureMigrated(): Promise<void> {
  return migrate(db, migrations)
}
