// Run with `bun test`. Uses the real repo, drizzle driver and migrations; only
// the native expo-sqlite module is swapped for an in-memory bun:sqlite database.
import { Database } from 'bun:sqlite'
import { beforeEach, expect, mock, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { migrate } from 'drizzle-orm/expo-sqlite/migrator'

const raw = new Database(':memory:')
raw.run('PRAGMA foreign_keys = OFF') // same default as expo-sqlite
const MAX_VARIABLES = 32766 // limit in the SQLite bundled with expo-sqlite; bun's is higher
const checkLimit = (params) => {
  if (params.length > MAX_VARIABLES) throw new Error('too many SQL variables')
}

mock.module('expo-sqlite', () => ({
  addDatabaseChangeListener: () => ({ remove() {} }),
  openDatabaseSync: () => ({
    execSync: (source) => raw.run(source),
    prepareSync: (source) => ({
      executeSync(params) {
        checkLimit(params)
        const stmt = raw.prepare(source)
        if (stmt.columnNames.length) {
          const rows = stmt.all(...params)
          return { getAllSync: () => rows, getFirstSync: () => rows[0] ?? null }
        }
        const { changes, lastInsertRowid } = stmt.run(...params)
        return { changes, lastInsertRowId: Number(lastInsertRowid) }
      },
      executeForRawResultSync(params) {
        checkLimit(params)
        const rows = raw.prepare(source).values(...params)
        return { getAllSync: () => rows }
      },
    }),
  }),
}))

const { db } = await import('./client')
const repo = await import('./repo')

const journal = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8'))
const sqlFor = (entries) =>
  Object.fromEntries(
    entries.map((e) => [`m${String(e.idx).padStart(4, '0')}`, readFileSync(`drizzle/${e.tag}.sql`, 'utf8')]),
  )
const runMigrations = (entries) => migrate(db, { journal: { entries }, migrations: sqlFor(entries) })
await runMigrations(journal.entries)

const TABLES = [
  'debt_payments',
  'debts',
  'recurring',
  'transfers',
  'transactions',
  'wallets',
  'persons',
  'settings',
  'categories',
]
const rows = (table) => raw.query(`SELECT * FROM ${table}`).all()
const counts = () => Object.fromEntries(TABLES.map((t) => [t, rows(t).length]))
const balance = (id) => raw.query('SELECT balance FROM wallets WHERE id = ?').get(id)?.balance

/** Make the next writes of one kind fail, as a full disk or a crash would. */
async function failingOn(event, table, run) {
  raw.run(`CREATE TRIGGER boom BEFORE ${event} ON ${table} BEGIN SELECT RAISE(ABORT, 'boom'); END`)
  try {
    await expect(run()).rejects.toThrow()
  } finally {
    raw.run('DROP TRIGGER boom')
  }
}

// Two wallets, one of everything pointing at them. Ids are all 1 or 2.
beforeEach(async () => {
  for (const t of TABLES) raw.run(`DELETE FROM ${t}`)
  raw.run('DELETE FROM sqlite_sequence')
  await repo.createWallet({ name: 'Cash', opening: 1000 })
  await repo.createWallet({ name: 'Bank', opening: 1000 })
  await repo.addTransaction({ walletId: 1, type: 'income', amount: 100 })
  await repo.createTransfer({ fromWalletId: 1, toWalletId: 2, amount: 50 })
  await repo.createPerson({ name: 'Sam' })
  await repo.createDebt({ personId: 1, walletId: 1, type: 'lend', amount: 200 })
  await repo.recordPayment({ debtId: 1, amount: 80 })
  await repo.createRecurring({ walletId: 1, type: 'expense', amount: 10, frequency: 'daily' })
})

test('balances add up', async () => {
  expect([balance(1), balance(2)]).toEqual([930, 1050])
  await repo.updateTransaction(1, { type: 'expense', walletId: 2 })
  expect([balance(1), balance(2)]).toEqual([830, 950])
  await repo.deleteTransaction(1)
  await repo.deleteTransfer(1)
  await repo.deletePayment(1)
  expect([balance(1), balance(2)]).toEqual([800, 1000])
  expect(rows('debts')[0]).toMatchObject({ outstanding: 200, status: 'open' })
})

test('addTransaction returns the new id', async () => {
  expect(await repo.addTransaction({ walletId: 2, type: 'expense', amount: 5 })).toBe(2)
})

for (const [name, event, table, run] of [
  ['addTransaction', 'UPDATE', 'wallets', () => repo.addTransaction({ walletId: 1, type: 'income', amount: 1 })],
  ['updateTransaction', 'UPDATE', 'transactions', () => repo.updateTransaction(1, { amount: 5 })],
  ['deleteTransaction', 'DELETE', 'transactions', () => repo.deleteTransaction(1)],
  ['createTransfer', 'UPDATE', 'wallets', () => repo.createTransfer({ fromWalletId: 1, toWalletId: 2, amount: 1 })],
  ['deleteTransfer', 'DELETE', 'transfers', () => repo.deleteTransfer(1)],
  ['createDebt', 'UPDATE', 'wallets', () => repo.createDebt({ personId: 1, walletId: 1, type: 'lend', amount: 1 })],
  ['recordPayment', 'UPDATE', 'debts', () => repo.recordPayment({ debtId: 1, amount: 1 })],
  ['deletePayment', 'DELETE', 'debt_payments', () => repo.deletePayment(1)],
  ['runDueRecurring', 'UPDATE', 'recurring', () => repo.runDueRecurring()],
  [
    'createRecurring',
    'INSERT',
    'recurring',
    () => repo.createRecurring({ walletId: 1, type: 'income', amount: 1, frequency: 'daily', postNow: true }),
  ],
  ['resetData', 'DELETE', 'transactions', () => repo.resetData({ people: true, transactions: true })],
]) {
  test(`${name} undoes everything when a step fails`, async () => {
    const before = TABLES.map(rows)
    await failingOn(event, table, run)
    expect(TABLES.map(rows)).toEqual(before)
  })
}

test('a failed import keeps the existing data', async () => {
  const backup = await repo.exportData()
  const before = TABLES.map(rows)
  await failingOn('INSERT', 'transactions', () => repo.importData(backup))
  expect(TABLES.map(rows)).toEqual(before)
})

test('deleting a wallet removes its rows and unlinks debts', async () => {
  await repo.deleteWallet(1)
  expect(counts()).toMatchObject({
    wallets: 1,
    transactions: 0,
    transfers: 0,
    recurring: 0,
    debts: 1,
    debt_payments: 1,
  })
  expect(rows('debts')[0].wallet_id).toBeNull()
  expect(rows('debt_payments')[0].wallet_id).toBeNull()
})

test('deleting a person removes their debts and payments', async () => {
  await repo.deletePerson(1)
  expect(counts()).toMatchObject({ persons: 0, debts: 0, debt_payments: 0 })
})

test('export then import gives the same data', async () => {
  const before = TABLES.map(rows)
  const backup = JSON.parse(JSON.stringify(await repo.exportData()))
  await repo.resetData({ wallets: true, people: true })
  await repo.importData(backup)
  expect(TABLES.map(rows)).toEqual(before)
})

/** Rows left behind by app versions that did not enforce foreign keys. */
function addLeftovers() {
  raw.run('PRAGMA foreign_keys = OFF')
  raw.run("INSERT INTO transactions (id, wallet_id, type, amount, date) VALUES (90, 99, 'income', 1, 1)")
  raw.run('INSERT INTO transfers (id, from_wallet_id, to_wallet_id, amount, date) VALUES (90, 1, 99, 1, 1)')
  raw.run('INSERT INTO transfers (id, from_wallet_id, to_wallet_id, amount, date) VALUES (91, 99, 1, 1, 1)')
  raw.run(
    "INSERT INTO recurring (id, wallet_id, type, amount, frequency, next_run) VALUES (90, 99, 'income', 1, 'daily', 1)",
  )
  // Debt of a deleted person, its payment, and a payment of a deleted debt.
  raw.run("INSERT INTO debts (id, person_id, type, principal, outstanding, date) VALUES (90, 99, 'lend', 1, 1, 1)")
  raw.run('INSERT INTO debt_payments (id, debt_id, amount, date) VALUES (90, 90, 1, 1)')
  raw.run('INSERT INTO debt_payments (id, debt_id, amount, date) VALUES (91, 99, 1, 1)')
  // Valid debt and payment whose wallet was deleted: kept, but unlinked.
  raw.run('UPDATE debts SET wallet_id = 99 WHERE id = 1')
  raw.run('UPDATE debt_payments SET wallet_id = 99 WHERE id = 1')
  raw.run('PRAGMA foreign_keys = ON')
}

function expectClean() {
  for (const t of TABLES) if (t !== 'settings') expect(rows(t).filter((r) => r.id >= 90)).toEqual([])
  expect(counts()).toMatchObject({ transactions: 1, transfers: 1, recurring: 1, debts: 1, debt_payments: 1 })
  expect(rows('debts')[0].wallet_id).toBeNull()
  expect(rows('debt_payments')[0].wallet_id).toBeNull()
  expect(raw.query('PRAGMA foreign_key_check').all()).toEqual([])
}

test('the update cleans up leftover rows and touches nothing else', async () => {
  addLeftovers()
  const wallets = rows('wallets')
  const cleanup = journal.entries.find((e) => e.tag.endsWith('remove_orphans'))
  raw.run(`DELETE FROM __drizzle_migrations WHERE created_at >= ${cleanup.when}`)
  await runMigrations(journal.entries.filter((e) => e.idx <= cleanup.idx))
  expectClean()
  expect(rows('wallets')).toEqual(wallets)
})

test('an old backup with leftover rows still imports', async () => {
  addLeftovers()
  const backup = JSON.parse(JSON.stringify(await repo.exportData()))
  expect(await repo.importData(backup)).toEqual({ wallets: 2, transactions: 1, persons: 1, debts: 1 })
  expectClean()
})

test('due recurring rules post each missed day once', async () => {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - 3)
  raw.run('UPDATE recurring SET next_run = ?', [start.getTime()])
  const before = balance(1)
  expect(await repo.runDueRecurring()).toBe(4)
  expect(balance(1)).toBe(before - 40)
  expect(await repo.runDueRecurring()).toBe(0)
  expect(rows('transactions')).toHaveLength(5)
})

test('a very large backup imports completely', async () => {
  const backup = await repo.exportData()
  const [tx] = backup.transactions
  backup.transactions = Array.from({ length: 10_001 }, (_, i) => ({ ...tx, id: i + 1 }))
  expect(await repo.importData(backup)).toMatchObject({ transactions: 10_001 })
  expect(await repo.exportData()).toMatchObject({ transactions: backup.transactions })
})

test('own categories: the entry keeps its money when the category is deleted', async () => {
  const key = await repo.createCategory({ type: 'expense', name: 'টিউশনি', icon: 'school' })
  expect(key).toBe('c1')
  await repo.addTransaction({ walletId: 1, type: 'expense', amount: 70, category: key })
  const before = balance(1)
  await repo.deleteCategory(1)
  expect(rows('transactions').at(-1).category).toBe('other')
  expect(balance(1)).toBe(before)
})

test('a changed category teaches the next entry from the same shop or with the same note', async () => {
  const sms = { walletId: 1, type: 'expense', amount: 5, shop: 'BEST BUY', note: 'Payment' }
  const id = await repo.addTransaction(sms)
  expect(repo.learnedCategory('expense', { shop: 'BEST BUY' })).toBeNull()
  await repo.updateTransaction(id, { category: 'groceries' })
  expect(repo.learnedCategory('expense', { shop: 'BEST BUY' })).toBe('groceries')
  expect(repo.learnedCategory('income', { shop: 'BEST BUY' })).toBeNull()
  expect(repo.learnedCategory('expense', { shop: 'OTHER SHOP' })).toBeNull()
  expect(repo.learnedCategory('expense', { note: 'payment' })).toBe('groceries')
})

test('correcting a balance adds one entry for the difference', async () => {
  const before = rows('transactions').length
  await repo.correctBalance(2, 1000, 'Cash count')
  expect(balance(2)).toBe(1000)
  expect(rows('transactions')).toHaveLength(before + 1)
  await repo.correctBalance(2, 1000, 'Cash count')
  expect(rows('transactions')).toHaveLength(before + 1)
})

test('a backup brings own categories back, and an old backup without them still opens', async () => {
  await repo.createCategory({ type: 'income', name: 'Tips', icon: 'star' })
  const backup = JSON.parse(JSON.stringify(await repo.exportData()))
  await repo.deleteCategory(1)
  await repo.importData(backup)
  expect(rows('categories').map((c) => c.name)).toEqual(['Tips'])
  backup.transactions[0].category = 'c999'
  delete backup.extra
  await repo.importData(backup)
  expect(rows('categories')).toEqual([])
  expect(rows('transactions').some((t) => /^c\d+$/.test(t.category))).toBe(false)
})
