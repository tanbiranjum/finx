// Run with `bun test`. Uses the real repo, drizzle driver and migrations; only
// the native expo-sqlite module is swapped for an in-memory bun:sqlite database.
import { Database } from 'bun:sqlite'
import { beforeEach, describe, expect, mock, test } from 'bun:test'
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

describe('1.5', () => {
  let a
  let b
  beforeEach(async () => {
    await repo.createWallet({ name: 'bKash', opening: 100000 })
    await repo.createWallet({ name: 'Cash' })
    ;[a, b] = rows('wallets')
      .slice(-2)
      .map((w) => w.id)
  })
  const wallet = (id) => rows('wallets').find((w) => w.id === id)
  const sms = (amount, fee, bank) =>
    repo.addSmsTransaction({ walletId: a, type: 'expense', amount, fee, balance: bank, smsBody: 'x' })

  test('a fee is added only when the bank balances prove it', async () => {
    await sms(10000, 500, 89400) // the balances do not explain the fee
    expect(wallet(a)).toMatchObject({ balance: 90000, sms_balance: 89400 })
    await repo.addSmsTransaction({ walletId: a, type: 'income', amount: 100, balance: 89500 })
    const { id, amount } = await sms(20000, 500, 69000)
    expect(amount).toBe(20500)
    // fell by amount and fee
    expect(rows('transactions').at(-1)).toMatchObject({ amount: 20500, fee: 500 })
    await sms(1000, 500, 68000) // fell by the amount only
    expect(rows('transactions').at(-1)).toMatchObject({ amount: 1000, fee: 500 })
    expect(wallet(a).balance).toBe(68600)
    await repo.deleteTransaction(id)
    expect(wallet(a).balance).toBe(89100)
  })

  test('the first message is compared with the wallet, and one without a balance forgets the old', async () => {
    await sms(10000, 500, 89500)
    expect(rows('transactions').at(-1)).toMatchObject({ amount: 10500, fee: 500 })
    await sms(700, 0, undefined)
    expect(wallet(a).sms_balance).toBeNull()
    await sms(100, 0, 1)
    await repo.resetData({ transactions: true })
    expect(wallet(a)).toMatchObject({ balance: 0, sms_balance: null })
  })

  test('changing the bank of a wallet forgets the old balance, saving it unchanged does not', async () => {
    await repo.updateWallet(a, { smsSender: 'bkash' })
    await sms(100, 0, 5000)
    await repo.updateWallet(a, { name: 'bKash 2', smsSender: 'bkash' })
    expect(wallet(a).sms_balance).toBe(5000)
    await repo.updateWallet(a, { name: 'bKash 3' })
    expect(wallet(a).sms_balance).toBe(5000)
    await repo.updateWallet(a, { smsSender: null })
    expect(wallet(a).sms_balance).toBeNull()
  })

  test('a transfer fee is an expense, and goes with the transfer', async () => {
    const before = [balance(a), balance(b), rows('transactions').length]
    const make = () =>
      repo.createTransfer({ fromWalletId: a, toWalletId: b, amount: 5000, fee: { amount: 90, note: 'Fee' } })
    await make()
    expect([balance(a), balance(b)]).toEqual([before[0] - 5090, before[1] + 5000])
    const fee = rows('transactions').at(-1)
    expect(fee).toMatchObject({ category: 'fees', amount: 90, wallet_id: a })
    await repo.deleteTransfer(rows('transfers').at(-1).id)
    expect([balance(a), balance(b), rows('transactions').length]).toEqual(before)
    await make()
    await repo.deleteTransaction(rows('transactions').at(-1).id) // the fee alone
    expect(rows('transfers').at(-1).fee_transaction_id).toBeNull()
    expect(balance(a)).toBe(before[0] - 5000)
  })

  test('finishing a note removes that note and nothing else', async () => {
    const start = balance(a)
    const note = await repo.addRecord({ kind: 'note', data: { text: 'রহিম ৫০০' } })
    const entry = { walletId: a, type: 'expense', category: 'other' }
    const other = await repo.addRecord({ kind: 'cost', amount: 300, entry })
    await repo.finishNote(undefined)
    await repo.finishNote(String(other)) // not a note
    expect(rows('records').map((r) => r.id)).toEqual([note, other])
    const kept = await repo.addRecord({ kind: 'note', data: { text: 'চাল', photos: ['notes/1.jpg'] } })
    await repo.finishNote(String(kept)) // has a photo
    expect(rows('records').map((r) => r.id)).toEqual([note, other, kept])
    await repo.deleteRecord(kept)
    await repo.finishNote(String(note))
    expect(rows('records').map((r) => r.id)).toEqual([other])
    await repo.deleteRecord(other)
    expect(balance(a)).toBe(start)
  })

  test('records move money only through their entry', async () => {
    const start = balance(a)
    const entry = { walletId: a, type: 'expense', category: 'utilities' }
    const top = await repo.addRecord({ kind: 'cow', data: { name: 'লাল গরু' } })
    const paid = await repo.addRecord({ kind: 'cost', parentId: top, amount: 300, entry })
    expect(balance(a)).toBe(start - 300)
    const txId = rows('records').at(-1).transaction_id
    await repo.updateTransaction(txId, { amount: 400 })
    expect(rows('records').at(-1).amount).toBe(400)
    await repo.deleteRecord(paid)
    expect(balance(a)).toBe(start)
    await repo.addRecord({ kind: 'cost', parentId: top, amount: 50, entry })
    await repo.deleteRecord(top) // the money was spent, only the tracking ends
    expect(rows('records')).toEqual([])
    expect(balance(a)).toBe(start - 50)
  })

  test('records survive a backup, and broken links are dropped', async () => {
    const top = await repo.addRecord({ kind: 'cow', data: { name: 'লাল গরু' } })
    await repo.addRecord({ kind: 'cost', parentId: top, amount: 5, entry: { walletId: a, type: 'expense' } })
    const file = JSON.parse(JSON.stringify(await repo.exportData()))
    await repo.importData(file)
    expect(JSON.parse(rows('records')[0].data)).toEqual({ name: 'লাল গরু' })
    expect(rows('records')[1].transaction_id).not.toBeNull()
    file.extra.records[0].transactionId = 99999
    file.extra.records[1].parentId = 99999
    file.extra.records.reverse()
    await repo.importData(file)
    expect(rows('records').map((r) => [r.kind, r.transaction_id])).toEqual([['cow', null]])
  })
})

describe('1.6 khata', () => {
  let person
  const debtRows = () => rows('debts').filter((d) => d.person_id === person)
  const lend = (amount) => repo.createDebt({ personId: person, walletId: null, type: 'lend', amount })
  beforeEach(async () => {
    await repo.createPerson({ name: 'রহিম' })
    person = rows('persons').at(-1).id
    await lend(1000)
    await lend(500)
    await repo.createDebt({ personId: person, walletId: null, type: 'borrow', amount: 70 })
    await repo.recordPayment({ debtId: debtRows()[0].id, amount: 300, walletId: null })
  })
  const open = () => debtRows().filter((d) => d.status === 'open' && d.type === 'lend')

  test('a new khata keeps what is due in one line, and no wallet moves', async () => {
    const money = [balance(1), balance(2)]
    await repo.openNewKhata('1434')
    expect(open()).toHaveLength(1)
    expect(open()[0]).toMatchObject({ principal: 1200, outstanding: 1200, note: '1434', wallet_id: null })
    expect(debtRows().find((d) => d.type === 'borrow').outstanding).toBe(70)
    expect([balance(1), balance(2)]).toEqual(money)
  })

  test('a payment in the closed khata cannot be deleted, which would count it twice', async () => {
    await repo.openNewKhata('1434')
    await repo.deletePayment(rows('debt_payments').at(-1).id)
    expect(open().reduce((s, d) => s + d.outstanding, 0)).toBe(1200)
  })

  test('deleting the new line opens the old ones again', async () => {
    await repo.openNewKhata('1434')
    await repo.deleteDebt(open()[0].id)
    expect(open().map((d) => d.outstanding)).toEqual([700, 500])
    expect(open().every((d) => d.carried_to === null)).toBe(true)
  })

  test('two khatas: deleting the first keeps one line, deleting the last opens it again', async () => {
    await repo.setDebtDue(debtRows()[0].id, 5)
    await repo.openNewKhata('1434')
    const first = open()[0].id
    await repo.openNewKhata('1435')
    expect(open()[0].due_date).toBe(5)
    expect(await repo.deleteDebt(first)).toBe(true)
    expect(open().map((d) => d.outstanding)).toEqual([1200])
    await repo.setSetting('khata_year', '1435')
    expect(await repo.deleteDebt(open()[0].id)).toBe(true)
    expect(open().map((d) => d.outstanding)).toEqual([700, 500])
    expect(rows('settings').some((s) => s.key === 'khata_year')).toBe(false)
  })

  test('a new line with payments stays, or the old debt would forget them', async () => {
    await repo.openNewKhata('1434')
    await repo.recordPayment({ debtId: open()[0].id, amount: 200, walletId: null })
    expect(await repo.deleteDebt(open()[0].id)).toBe(false)
    await repo.deletePayment(rows('debt_payments').at(-1).id)
    expect(await repo.deleteDebt(open()[0].id)).toBe(true)
    expect(open().map((d) => d.outstanding)).toEqual([700, 500])
  })

  test('survives a backup, also a damaged one', async () => {
    await repo.setDebtDue(debtRows()[0].id, 5)
    await repo.openNewKhata('1434')
    const file = JSON.parse(JSON.stringify(await repo.exportData()))
    const before = rows('debts')
    await repo.importData(file)
    expect(rows('debts')).toEqual(before)
    file.debts = file.debts.filter((d) => d.note !== '1434')
    await repo.importData(file)
    expect(rows('debts').every((d) => d.carried_to === null)).toBe(true)
  })
})

test('one bank feeds one wallet', async () => {
  const [a, b] = rows('wallets').map((w) => w.id)
  await repo.updateWallet(a, { smsSender: 'own:NAGAD' })
  await repo.updateWallet(b, { smsSender: 'own:NAGAD' })
  expect(
    rows('wallets')
      .filter((w) => w.sms_sender === 'own:NAGAD')
      .map((w) => w.id),
  ).toEqual([b])
})

test('meals: fast taps all count, and zero leaves nothing behind', async () => {
  const month = await repo.addRecord({ kind: 'mess', data: { name: 'Jan', members: 'A, B' } })
  const meals = () =>
    rows('records')
      .filter((r) => r.kind === 'mess_meal')
      .map((r) => JSON.parse(r.data))
  await Promise.all([1, 2, 3].map(() => repo.changeMeals(month, 'A', 1000, 0.5)))
  await repo.changeMeals(month, 'B', 1000, 0.5)
  expect(meals()).toEqual([
    { member: 'A', count: 1.5 },
    { member: 'B', count: 0.5 },
  ])
  await repo.changeMeals(month, 'B', 1000, -0.5)
  await repo.changeMeals(month, 'B', 1000, -0.5)
  expect(meals()).toEqual([{ member: 'A', count: 1.5 }])
  await repo.renameMember(month, 'A', 'Rafi')
  expect(meals()).toEqual([{ member: 'Rafi', count: 1.5 }])
})

describe('1.8 money from abroad', () => {
  const total = () => rows('wallets').map((w) => w.balance)
  const parts = { family: 500, house: 200, savings: 200, loan: 100 }
  test('adds the income, moves the parts, and undoes both', async () => {
    const [a, b] = rows('wallets').map((w) => w.id)
    const before = total()
    await repo.splitRemittance({ walletId: a, amount: 1000, parts, moves: [{ toWalletId: b, amount: 200, note: 'x' }] })
    expect(
      total()
        .map((n, i) => n - before[i])
        .slice(0, 2),
    ).toEqual([800, 200])
    await repo.deleteRecord(rows('records').find((r) => r.kind === 'remit').id)
    expect(total()).toEqual(before)
  })
  test('money that is already there is not added again', async () => {
    const [a, b] = rows('wallets').map((w) => w.id)
    const arrivedId = await repo.addTransaction({ walletId: a, type: 'income', amount: 1000 })
    const before = total()
    await repo.splitRemittance({
      walletId: a,
      amount: 1000,
      arrivedId,
      parts,
      moves: [{ toWalletId: b, amount: 200, note: 'x' }],
    })
    expect(
      total()
        .map((n, i) => n - before[i])
        .slice(0, 2),
    ).toEqual([-200, 200])
    await repo.deleteRecord(rows('records').find((r) => r.kind === 'remit').id)
    expect(total()).toEqual(before)
    expect(rows('transactions').some((x) => x.id === arrivedId)).toBe(true)
  })
  test('deleting the income by hand undoes the transfers too', async () => {
    const [a, b] = rows('wallets').map((w) => w.id)
    const before = total()
    await repo.splitRemittance({ walletId: a, amount: 1000, parts, moves: [{ toWalletId: b, amount: 200, note: 'x' }] })
    await repo.deleteTransaction(rows('records').find((r) => r.kind === 'remit').transaction_id)
    expect(total()).toEqual(before)
    expect(rows('records').some((r) => r.kind === 'remit')).toBe(false)
  })
  test('a backup forgets transfers that were deleted', async () => {
    const [a, b] = rows('wallets').map((w) => w.id)
    await repo.splitRemittance({ walletId: a, amount: 1000, parts, moves: [{ toWalletId: b, amount: 200, note: 'x' }] })
    await repo.splitRemittance({ walletId: a, amount: 1000, parts, moves: [{ toWalletId: b, amount: 300, note: 'x' }] })
    const kept = rows('transfers').at(-1).id
    await repo.deleteTransfer(rows('transfers').at(-2).id)
    await repo.importData(JSON.parse(JSON.stringify(await repo.exportData())))
    const ids = rows('records')
      .filter((r) => r.kind === 'remit')
      .map((r) => JSON.parse(r.data).transfers)
    expect(ids).toEqual([[], [kept]])
  })
})

test('the lines of a rent receipt follow its total', async () => {
  const id = await repo.addRecord({
    kind: 'rent_paid',
    amount: 1100,
    data: { rent: 1000, gas: 100, water: 0, power: 0, more: 0 },
    entry: { walletId: rows('wallets')[0].id, type: 'income' },
  })
  const row = () => rows('records').find((r) => r.id === id)
  const change = async (amount) => {
    await repo.updateTransaction(row().transaction_id, { amount })
    return JSON.parse(row().data)
  }
  expect(await change(1200)).toMatchObject({ rent: 1000, gas: 100, more: 100 })
  expect(await change(50)).toMatchObject({ rent: 0, gas: 50, more: 0 })
})

describe('bazar list', () => {
  const list = (name, amount, data) => repo.addRecord({ kind: 'bazar', amount, data: { name, ...data } })
  const rows = (kind) => repo.listRecords(kind).map((r) => [r.data.name, r.amount])
  test('ticked and priced items become one expense, the rest stay', async () => {
    raw.run('DELETE FROM records')
    await repo.createWallet({ name: 'Cash', opening: 100000 })
    const { id: walletId } = raw.query('SELECT id FROM wallets ORDER BY id DESC').get()
    await list('Egg', 14500, { qty: 1, unit: 'dozen', done: true })
    await list('Onion', 13000, { done: true })
    await list('Oil', 38000, { qty: 2, unit: 'litre' })
    await list('Fish', 0, { done: true })
    const id = await repo.finishBazar(walletId, 'Bazar')
    expect(raw.query('SELECT type, amount, category, note FROM transactions WHERE id = ?').get(id)).toEqual({
      type: 'expense',
      amount: 27500,
      category: 'groceries',
      note: 'Bazar: Egg, Onion',
    })
    expect(raw.query('SELECT balance FROM wallets WHERE id = ?').get(walletId).balance).toBe(72500)
    expect(rows('bazar')).toEqual([
      ['Fish', 0],
      ['Oil', 38000],
    ])
    expect(rows('price')).toEqual([['Egg', 14500]])
    // A second tap adds nothing.
    expect(await repo.finishBazar(walletId, 'Bazar')).toBeNull()
    expect(raw.query('SELECT balance FROM wallets WHERE id = ?').get(walletId).balance).toBe(72500)
  })
})

describe('category budget alerts', () => {
  test('each step once a month, and again after spending went down', async () => {
    raw.run('DELETE FROM transactions')
    raw.run('DELETE FROM settings')
    await repo.createWallet({ name: 'Cash' })
    const { id: walletId } = raw.query('SELECT id FROM wallets ORDER BY id DESC').get()
    const spend = (amount, category = 'food', type = 'expense') =>
      repo.addTransaction({ walletId, type, amount, category })
    const levels = (at) => repo.claimBudgetAlerts(at).map((a) => [a.category, a.level])
    await spend(5000)
    expect(levels()).toEqual([])
    await repo.setCategoryBudget('food', 10000)
    await repo.setCategoryBudget('rent', 5000)
    expect(levels()).toEqual([])
    await spend(9000, 'food', 'income')
    await spend(9000, 'transport')
    expect(levels()).toEqual([])
    await spend(3000)
    expect(levels()).toEqual([['food', 80]])
    expect(levels()).toEqual([])
    const over = await spend(3000)
    expect(repo.claimBudgetAlerts()).toEqual([{ category: 'food', level: 100, spent: 11000, limit: 10000 }])
    await repo.deleteTransaction(over)
    expect(levels()).toEqual([])
    await spend(2500)
    expect(levels()).toEqual([['food', 100]])
    // Next month starts from nothing.
    const d = new Date()
    expect(levels(new Date(d.getFullYear(), d.getMonth() + 1, 5).getTime())).toEqual([])
  })
  test('setting a limit that is already passed does not alert, removing it works', async () => {
    await repo.setCategoryBudget('transport', 100)
    expect(repo.claimBudgetAlerts()).toEqual([])
    await repo.setCategoryBudget('transport', 0)
    expect(JSON.parse(await repo.getSetting('category_budgets'))).not.toHaveProperty('transport')
  })
  test('deleting an own category removes its limit', async () => {
    const key = await repo.createCategory({ name: 'Tea', icon: 'tea', type: 'expense' })
    await repo.setCategoryBudget(key, 500)
    await repo.deleteCategory(Number(key.slice(1)))
    expect(JSON.parse(await repo.getSetting('category_budgets'))).not.toHaveProperty(key)
  })
})
