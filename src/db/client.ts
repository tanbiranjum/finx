import { drizzle } from 'drizzle-orm/expo-sqlite'
import { openDatabaseSync } from 'expo-sqlite'

import * as schema from '@/db/schema'

const expo = openDatabaseSync('finx.db', { enableChangeListener: true })

// Off by default in SQLite; without it no `onDelete` rule in the schema runs.
// Must be set per connection, so it lives here to also cover the headless tasks.
expo.execSync('PRAGMA foreign_keys = ON')

export const db = drizzle(expo, { schema })
export { schema }
