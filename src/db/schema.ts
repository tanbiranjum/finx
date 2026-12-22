import { sql } from 'drizzle-orm'
import { type AnySQLiteColumn, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * All monetary amounts are stored as integer minor units (cents) to avoid
 * floating-point drift. Timestamps are epoch milliseconds.
 */

export const wallets = sqliteTable('wallets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  balance: integer('balance').notNull().default(0),
  color: text('color').notNull().default('#10B981'),
  icon: text('icon').notNull().default('wallet'),
  // Optional bank-SMS sender mapped to this wallet (bank id from lib/banks).
  smsSender: text('sms_sender'),
  kind: text('kind', { enum: ['cash', 'bank', 'mobile'] }), // null: guessed, see walletKind
  smsBalance: integer('sms_balance'), // what the bank's last SMS said is in the account
  createdAt: integer('created_at').notNull().default(sql`(unixepoch() * 1000)`),
})

export const transactions = sqliteTable('transactions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  walletId: integer('wallet_id')
    .notNull()
    .references(() => wallets.id, { onDelete: 'cascade' }),
  type: text('type', { enum: ['income', 'expense'] }).notNull(),
  amount: integer('amount').notNull(),
  category: text('category').notNull().default('other'),
  note: text('note'),
  receipt: text('receipt'), // local file uri of an attached receipt photo, optional
  smsBody: text('sms_body'), // raw bank SMS this tx was auto-imported from, optional
  shop: text('shop'), // who the SMS says was paid; used to learn categories
  fee: integer('fee'), // the fee named in the SMS, for the monthly total. See addSmsTransaction
  date: integer('date').notNull(),
  createdAt: integer('created_at').notNull().default(sql`(unixepoch() * 1000)`),
})

/**
 * A rule that auto-posts a transaction on a schedule. `nextRun` is the next due
 * epoch-ms; the runner posts every elapsed occurrence (catch-up) and advances it.
 * `endDate` (optional) stops the rule; `active` is toggled off when it ends.
 */
export const recurring = sqliteTable('recurring', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  walletId: integer('wallet_id')
    .notNull()
    .references(() => wallets.id, { onDelete: 'cascade' }),
  type: text('type', { enum: ['income', 'expense'] }).notNull(),
  amount: integer('amount').notNull(),
  category: text('category').notNull().default('other'),
  note: text('note'),
  frequency: text('frequency', { enum: ['daily', 'weekly', 'monthly', 'yearly'] }).notNull(),
  interval: integer('interval').notNull().default(1), // every N units of frequency
  // Anchor: which day the schedule lands on (only the field for `frequency` is used).
  weekday: integer('weekday'), // 0=Sun … 6=Sat (weekly)
  dayOfMonth: integer('day_of_month'), // 1…31 (monthly + yearly)
  month: integer('month'), // 0=Jan … 11=Dec (yearly)
  nextRun: integer('next_run').notNull(),
  endDate: integer('end_date'), // optional last day the rule may post
  lastPostedAt: integer('last_posted_at'),
  active: integer('active').notNull().default(1),
  createdAt: integer('created_at').notNull().default(sql`(unixepoch() * 1000)`),
})

/** Money moved between two wallets. Kept out of the income/expense ledger. */
export const transfers = sqliteTable('transfers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  fromWalletId: integer('from_wallet_id')
    .notNull()
    .references(() => wallets.id, { onDelete: 'cascade' }),
  toWalletId: integer('to_wallet_id')
    .notNull()
    .references(() => wallets.id, { onDelete: 'cascade' }),
  amount: integer('amount').notNull(),
  note: text('note'),
  date: integer('date').notNull(),
  // The fee is a normal expense entry, so reports count it.
  feeTransactionId: integer('fee_transaction_id').references(() => transactions.id, { onDelete: 'set null' }),
  createdAt: integer('created_at').notNull().default(sql`(unixepoch() * 1000)`),
})

export const persons = sqliteTable('persons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  phone: text('phone'),
  note: text('note'),
  avatar: text('avatar'), // local file uri, optional
  createdAt: integer('created_at').notNull().default(sql`(unixepoch() * 1000)`),
})

export const debts = sqliteTable('debts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  personId: integer('person_id')
    .notNull()
    .references(() => persons.id, { onDelete: 'cascade' }),
  // Optional: when null the debt is tracking-only and does not move any wallet.
  walletId: integer('wallet_id').references(() => wallets.id, { onDelete: 'set null' }),
  // 'lend' = you gave money out; 'borrow' = you took money in.
  type: text('type', { enum: ['lend', 'borrow'] }).notNull(),
  principal: integer('principal').notNull(),
  outstanding: integer('outstanding').notNull(),
  note: text('note'),
  date: integer('date').notNull(),
  dueDate: integer('due_date'), // when it should be paid back, optional
  // Halkhata: the debt in the new khata that took over what was still due here.
  carriedTo: integer('carried_to').references((): AnySQLiteColumn => debts.id, { onDelete: 'set null' }),
  status: text('status', { enum: ['open', 'settled'] })
    .notNull()
    .default('open'),
  createdAt: integer('created_at').notNull().default(sql`(unixepoch() * 1000)`),
})

export const debtPayments = sqliteTable('debt_payments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  debtId: integer('debt_id')
    .notNull()
    .references(() => debts.id, { onDelete: 'cascade' }),
  // Optional: a payment may be cash-only and not touch a tracked wallet.
  walletId: integer('wallet_id').references(() => wallets.id, { onDelete: 'set null' }),
  amount: integer('amount').notNull(),
  date: integer('date').notNull(),
  createdAt: integer('created_at').notNull().default(sql`(unixepoch() * 1000)`),
})

/** Categories people add themselves. Entries store them as `c<id>` in `category`. */
export const categories = sqliteTable('categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  type: text('type', { enum: ['income', 'expense'] }).notNull(),
  name: text('name').notNull(),
  icon: text('icon').notNull(),
  createdAt: integer('created_at').notNull().default(sql`(unixepoch() * 1000)`),
})

/**
 * Rows of the small tools (electricity meter and others). `kind` says which tool,
 * `data` holds its own fields. Money moves only through the linked transaction.
 */
export const records = sqliteTable('records', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind').notNull(),
  parentId: integer('parent_id').references((): AnySQLiteColumn => records.id, { onDelete: 'cascade' }),
  transactionId: integer('transaction_id').references(() => transactions.id, { onDelete: 'cascade' }),
  amount: integer('amount').notNull().default(0),
  date: integer('date').notNull(),
  data: text('data', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
  createdAt: integer('created_at').notNull().default(sql`(unixepoch() * 1000)`),
})

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})

export type Wallet = typeof wallets.$inferSelect
export type NewWallet = typeof wallets.$inferInsert
export type Transaction = typeof transactions.$inferSelect
export type NewTransaction = typeof transactions.$inferInsert
export type Person = typeof persons.$inferSelect
export type NewPerson = typeof persons.$inferInsert
export type Debt = typeof debts.$inferSelect
export type NewDebt = typeof debts.$inferInsert
export type DebtPayment = typeof debtPayments.$inferSelect
export type Transfer = typeof transfers.$inferSelect
export type NewTransfer = typeof transfers.$inferInsert
export type Recurring = typeof recurring.$inferSelect
export type CustomCategory = typeof categories.$inferSelect
export type ToolRecord = typeof records.$inferSelect
export type NewRecurring = typeof recurring.$inferInsert
