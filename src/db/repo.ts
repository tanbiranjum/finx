import { and, desc, eq, getTableName, gt, gte, lt, ne, sql } from 'drizzle-orm'

import { db } from '@/db/client'
import {
  categories,
  debtPayments,
  debts,
  type NewPerson,
  persons,
  records,
  recurring,
  settings,
  type ToolRecord,
  transactions,
  transfers,
  wallets,
} from '@/db/schema'
import { type BudgetLevel, budgetLevel, CATEGORY_BUDGETS_KEY, monthRange, parseBudgets } from '@/lib/budget'
import { categoryKey } from '@/lib/categories'
import { dayStart } from '@/lib/date-range'
import type { BazarItem } from '@/lib/home'
import { KHATA_YEAR_KEY } from '@/lib/khata'
import { isQuickNote, type NoteData } from '@/lib/note'
import { type Anchor, advance, type Frequency, firstOccurrence } from '@/lib/recurrence'
import type { WalletKind } from '@/lib/wallet-kind'

/** Epoch-ms helper kept in one place so tests/screens stay consistent. */
const now = () => Date.now()

// NOTE: every `db.transaction` callback here must stay synchronous (`.run()`,
// `.get()`, `.all()`, no `await`). The expo-sqlite driver commits as soon as the
// callback returns, so an async one runs outside the transaction and a failed
// step would not be rolled back.
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

// ----------------------------------------------------------------------------
// Wallets
// ----------------------------------------------------------------------------

/** One bank feeds one wallet, so take the sender from the wallet that has it now. */
async function releaseSender(smsSender: string, keep = -1) {
  await db
    .update(wallets)
    .set({ smsSender: null, smsBalance: null })
    .where(and(eq(wallets.smsSender, smsSender), ne(wallets.id, keep)))
}

export async function createWallet(input: {
  name: string
  color?: string
  icon?: string
  opening?: number
  smsSender?: string | null
  kind?: WalletKind | null
}) {
  if (input.smsSender) await releaseSender(input.smsSender)
  await db.insert(wallets).values({
    name: input.name,
    color: input.color,
    icon: input.icon,
    balance: input.opening ?? 0,
    smsSender: input.smsSender ?? null,
    kind: input.kind ?? null,
    createdAt: now(),
  })
}

export async function updateWallet(
  id: number,
  input: { name?: string; color?: string; icon?: string; smsSender?: string | null; kind?: WalletKind | null },
) {
  // A balance from another bank's SMS says nothing about this one.
  const smsBalance =
    input.smsSender === undefined
      ? undefined
      : sql`case when ${wallets.smsSender} is ${input.smsSender} then ${wallets.smsBalance} end`
  if (input.smsSender) await releaseSender(input.smsSender, id)
  await db
    .update(wallets)
    .set({ ...input, smsBalance })
    .where(eq(wallets.id, id))
}

export async function deleteWallet(id: number) {
  await db.delete(wallets).where(eq(wallets.id, id))
}

/** Find the wallet mapped to a given bank-SMS sender id. */
export async function findWalletBySmsSender(smsSender: string) {
  const [row] = await db.select().from(wallets).where(eq(wallets.smsSender, smsSender)).limit(1)
  return row ?? null
}

// ----------------------------------------------------------------------------
// Transactions — adjust wallet balance atomically
// ----------------------------------------------------------------------------

type TransactionInput = {
  walletId: number
  type: 'income' | 'expense'
  amount: number // positive minor units
  category?: string
  note?: string
  receipt?: string | null
  smsBody?: string | null
  shop?: string | null
  fee?: number | null
  date?: number
}

/** Insert a transaction and move its wallet's balance, inside the caller's db transaction. */
function postTransaction(tx: Tx, input: TransactionInput): number {
  const delta = input.type === 'income' ? input.amount : -input.amount
  const row = tx
    .insert(transactions)
    .values({
      walletId: input.walletId,
      type: input.type,
      amount: input.amount,
      category: input.category ?? 'other',
      note: input.note,
      receipt: input.receipt ?? null,
      smsBody: input.smsBody ?? null,
      shop: input.shop ?? null,
      fee: input.fee ?? null,
      date: input.date ?? now(),
      createdAt: now(),
    })
    .returning({ id: transactions.id })
    .get()
  tx.update(wallets)
    .set({ balance: sql`${wallets.balance} + ${delta}` })
    .where(eq(wallets.id, input.walletId))
    .run()
  return row.id
}

export async function addTransaction(input: TransactionInput) {
  return db.transaction((tx) => postTransaction(tx, input))
}

/** Save the entries of one typed reply and the words left over as a note: all of it, or nothing. */
export async function addReply(entries: TransactionInput[], note: string) {
  db.transaction((tx) => {
    for (const e of entries) postTransaction(tx, e)
    if (note)
      tx.insert(records)
        .values({ kind: 'note', amount: 0, date: now(), data: { text: note }, createdAt: now() })
        .run()
  })
}

/**
 * Add an entry from a bank SMS and remember the balance the bank stated.
 * It is not known for every message whether the fee is inside the amount, so the
 * balances decide: only when they fell by amount plus fee is it added. The first
 * message is compared with the wallet itself.
 */
export async function addSmsTransaction(input: TransactionInput & { balance?: number }) {
  return db.transaction((tx) => {
    const { balance, ...entry } = input
    const wallet = tx.select().from(wallets).where(eq(wallets.id, input.walletId)).get()
    const fee = input.type === 'expense' ? (input.fee ?? 0) : 0
    const before = wallet?.smsBalance ?? wallet?.balance
    const onTop = balance != null && before != null && before - input.amount - fee === balance
    // Without a balance in this message the old one is out of date, so forget it.
    tx.update(wallets)
      .set({ smsBalance: balance ?? null })
      .where(eq(wallets.id, input.walletId))
      .run()
    const amount = input.amount + (onTop ? fee : 0)
    return { id: postTransaction(tx, { ...entry, fee: fee || null, amount }), amount }
  })
}

/**
 * Edit an existing transaction. Reverses the old wallet effect and applies the
 * new one atomically, so changing the amount, type, or wallet keeps every
 * balance correct. Any field left undefined is preserved.
 */
export async function updateTransaction(
  id: number,
  input: {
    walletId?: number
    type?: 'income' | 'expense'
    amount?: number // positive minor units
    category?: string
    note?: string | null
    receipt?: string | null
    date?: number
  },
) {
  await db.transaction((tx) => {
    const old = tx.select().from(transactions).where(eq(transactions.id, id)).get()
    if (!old) throw new Error('transaction not found')

    const next = {
      walletId: input.walletId ?? old.walletId,
      type: input.type ?? old.type,
      amount: input.amount ?? old.amount,
    }

    // Reverse the old row's effect on its wallet, then apply the new one. Done
    // as two updates so a wallet change moves money off one and onto the other.
    const oldDelta = old.type === 'income' ? old.amount : -old.amount
    const newDelta = next.type === 'income' ? next.amount : -next.amount
    tx.update(wallets)
      .set({ balance: sql`${wallets.balance} - ${oldDelta}` })
      .where(eq(wallets.id, old.walletId))
      .run()
    tx.update(wallets)
      .set({ balance: sql`${wallets.balance} + ${newDelta}` })
      .where(eq(wallets.id, next.walletId))
      .run()

    tx.update(transactions)
      .set({
        walletId: next.walletId,
        type: next.type,
        amount: next.amount,
        category: input.category ?? old.category,
        note: input.note !== undefined ? input.note : old.note,
        receipt: input.receipt !== undefined ? input.receipt : old.receipt,
        date: input.date ?? old.date,
      })
      .where(eq(transactions.id, id))
      .run()
    const record = tx.select().from(records).where(eq(records.transactionId, id)).get()
    if (record)
      tx.update(records)
        .set({ amount: next.amount, date: input.date ?? old.date, data: fitLines(record, next.amount) })
        .where(eq(records.id, record.id))
        .run()
  })
}

/** The lines of a rent receipt must add up to its total: more goes to "other", less comes off line by line. */
function fitLines(record: ToolRecord, amount: number): ToolRecord['data'] {
  if (record.kind !== 'rent_paid') return record.data
  const data = { ...record.data }
  const lines = ['more', 'rent', 'power', 'water', 'gas']
  let diff = amount - lines.reduce((s, key) => s + Number(data[key] ?? 0), 0)
  for (const key of lines) {
    const line = Number(data[key] ?? 0)
    const change = Math.max(diff, -line)
    data[key] = line + change
    diff -= change
  }
  return data
}

/** Delete a transaction and move its money back, inside the caller's db transaction. */
function removeTransaction(tx: Tx, id: number) {
  const row = tx.select().from(transactions).where(eq(transactions.id, id)).get()
  if (!row) return
  // Money from abroad that was split: its transfers go too, because the record goes with this entry.
  const linked = tx.select().from(records).where(eq(records.transactionId, id)).get()
  if (linked) {
    tx.delete(records).where(eq(records.id, linked.id)).run()
    undoTransfers(tx, linked)
  }
  const reverse = row.type === 'income' ? -row.amount : row.amount
  tx.update(wallets)
    .set({ balance: sql`${wallets.balance} + ${reverse}` })
    .where(eq(wallets.id, row.walletId))
    .run()
  tx.delete(transactions).where(eq(transactions.id, id)).run()
}

export async function deleteTransaction(id: number) {
  db.transaction((tx) => removeTransaction(tx, id))
}

// ----------------------------------------------------------------------------
// Records — rows of the small tools
// ----------------------------------------------------------------------------

type RecordInput = {
  kind: string
  parentId?: number | null
  amount?: number
  date?: number
  data?: Record<string, unknown>
  /** Also post the amount to a wallet, as a normal entry. */
  entry?: { walletId: number; type: 'income' | 'expense'; category?: string; note?: string }
}

/** All rows of one kind, for code outside React. Screens use `useRecords`. */
export function listRecords(kind: string): ToolRecord[] {
  return db.select().from(records).where(eq(records.kind, kind)).orderBy(desc(records.id)).all()
}

export async function addRecord(input: RecordInput): Promise<number> {
  const { kind, parentId = null, amount = 0, date = now(), data = {}, entry } = input
  return db.transaction((tx) => {
    const transactionId = entry && amount > 0 ? postTransaction(tx, { ...entry, amount, date }) : null
    return tx
      .insert(records)
      .values({ kind, parentId, transactionId, amount, date, data, createdAt: now() })
      .returning({ id: records.id })
      .get().id
  })
}

/** Change a record that has no linked entry. A linked one follows `updateTransaction`. */
export async function updateRecord(
  id: number,
  input: { amount?: number; date?: number; data?: Record<string, unknown> },
) {
  await db.update(records).set(input).where(eq(records.id, id))
}

/** Add to or take from the meals one person ate on a day. Reads and writes in one step, so fast taps all count. */
export async function changeMeals(monthId: number, member: string, day: number, by: number) {
  db.transaction((tx) => {
    const old = tx
      .select()
      .from(records)
      .where(and(eq(records.kind, 'mess_meal'), eq(records.parentId, monthId), eq(records.date, day)))
      .all()
      .find((r) => r.data.member === member)
    const data = { member, count: Math.max(0, Number(old?.data.count ?? 0) + by) }
    if (old && !data.count) tx.delete(records).where(eq(records.id, old.id)).run()
    else if (old) tx.update(records).set({ data }).where(eq(records.id, old.id)).run()
    else if (data.count)
      tx.insert(records)
        .values({ kind: 'mess_meal', parentId: monthId, amount: 0, date: day, data, createdAt: now() })
        .run()
  })
}

/** Give the meals and costs of one person in a mess month to a new name. */
export async function renameMember(monthId: number, from: string, to: string) {
  db.transaction((tx) => {
    for (const row of tx.select().from(records).where(eq(records.parentId, monthId)).all())
      if (row.data.member === from)
        tx.update(records)
          .set({ data: { ...row.data, member: to } })
          .where(eq(records.id, row.id))
          .run()
  })
}

/**
 * Delete a record. Its own entry is undone. The rows inside it go too, but their
 * entries stay: that money was really spent, only the tracking ends.
 */
export async function deleteRecord(id: number) {
  db.transaction((tx) => {
    const row = tx.select().from(records).where(eq(records.id, id)).get()
    if (!row) return
    tx.delete(records).where(eq(records.id, id)).run()
    undoTransfers(tx, row)
    if (row.transactionId) removeTransaction(tx, row.transactionId)
  })
}

/**
 * Remove a quick note once it was added somewhere. A note with a list, a photo or a title stays. The id comes
 * from a link, so anything that is not a note is left alone.
 */
export async function finishNote(id: string | undefined) {
  if (!id) return
  const one = and(eq(records.id, Number(id)), eq(records.kind, 'note'))
  const [note] = await db.select().from(records).where(one)
  if (note && isQuickNote(note.data as NoteData)) await db.delete(records).where(one)
}

/**
 * Bazar done: the ticked items with a price become one expense, and the ones with an amount go to the
 * price book. Ticked items without a price stay on the list, so nothing bought is lost. Returns the entry.
 */
export async function finishBazar(walletId: number, title: string): Promise<number | null> {
  return db.transaction((tx) => {
    const bought = tx
      .select()
      .from(records)
      .where(and(eq(records.kind, 'bazar'), gt(records.amount, 0)))
      .orderBy(records.id)
      .all()
      .map((row) => ({ ...row, data: row.data as BazarItem }))
      .filter((row) => row.data.done)
    if (!bought.length) return null
    const date = now()
    const id = postTransaction(tx, {
      walletId,
      type: 'expense',
      amount: bought.reduce((s, row) => s + row.amount, 0),
      category: 'groceries',
      note: `${title}: ${bought.map((row) => row.data.name).join(', ')}`,
      date,
    })
    for (const { id: itemId, amount, data } of bought) {
      const { name, qty, unit } = data
      if (qty && unit)
        tx.insert(records).values({ kind: 'price', amount, date, data: { name, qty, unit }, createdAt: date }).run()
      tx.delete(records).where(eq(records.id, itemId)).run()
    }
    return id
  })
}

/** Set a wallet to a counted or stated balance. The difference is saved as an entry. */
export async function correctBalance(walletId: number, actual: number, note: string) {
  db.transaction((tx) => {
    const wallet = tx.select().from(wallets).where(eq(wallets.id, walletId)).get()
    const gap = wallet ? actual - wallet.balance : 0
    if (gap) postTransaction(tx, { walletId, type: gap > 0 ? 'income' : 'expense', amount: Math.abs(gap), note })
  })
}

// ----------------------------------------------------------------------------
// Categories
// ----------------------------------------------------------------------------

type CategoryInput = { type: 'income' | 'expense'; name: string; icon: string }

/** Returns the key that entries store. */
export async function createCategory(input: CategoryInput): Promise<string> {
  const row = db
    .insert(categories)
    .values({ ...input, createdAt: now() })
    .returning({ id: categories.id })
    .get()
  return categoryKey(row.id)
}

export async function updateCategory(id: number, input: { name: string; icon: string }) {
  await db.update(categories).set(input).where(eq(categories.id, id))
}

/** Delete a category. Its entries move to "Other", so no money disappears from reports. */
export async function deleteCategory(id: number) {
  const key = categoryKey(id)
  db.transaction((tx) => {
    tx.update(transactions).set({ category: 'other' }).where(eq(transactions.category, key)).run()
    tx.update(recurring).set({ category: 'other' }).where(eq(recurring.category, key)).run()
    tx.delete(categories).where(eq(categories.id, id)).run()
    const { [key]: gone, ...budgets } = parseBudgets(readSetting(tx, CATEGORY_BUDGETS_KEY))
    if (gone) writeSetting(tx, CATEGORY_BUDGETS_KEY, JSON.stringify(budgets))
  })
}

/** The category last used for the same shop, or the same note. Changing one entry teaches the next. */
export function learnedCategory(type: 'income' | 'expense', by: { shop: string } | { note: string }): string | null {
  const same = 'shop' in by ? eq(transactions.shop, by.shop) : sql`lower(${transactions.note}) = lower(${by.note})`
  const row = db
    .select({ category: transactions.category })
    .from(transactions)
    .where(and(eq(transactions.type, type), ne(transactions.category, 'other'), same))
    .orderBy(desc(transactions.id))
    .limit(1)
    .get()
  return row?.category ?? null
}

// ----------------------------------------------------------------------------
// Transfers — move money between two wallets atomically
// ----------------------------------------------------------------------------

export async function createTransfer(input: {
  fromWalletId: number
  toWalletId: number
  amount: number // positive minor units
  /** Taken from the first wallet on top of the amount, as an entry in "Fees". */
  fee?: { amount: number; note: string }
  note?: string
  date?: number
}) {
  if (input.fromWalletId === input.toWalletId) throw new Error('Pick two different wallets.')
  if (input.amount <= 0) throw new Error('Amount must be greater than zero.')
  await db.transaction((tx) => {
    const date = input.date ?? now()
    const feeTransactionId = input.fee?.amount
      ? postTransaction(tx, { ...input.fee, walletId: input.fromWalletId, type: 'expense', category: 'fees', date })
      : null
    tx.insert(transfers)
      .values({
        feeTransactionId,
        fromWalletId: input.fromWalletId,
        toWalletId: input.toWalletId,
        amount: input.amount,
        note: input.note,
        date,
        createdAt: now(),
      })
      .run()
    tx.update(wallets)
      .set({ balance: sql`${wallets.balance} - ${input.amount}` })
      .where(eq(wallets.id, input.fromWalletId))
      .run()
    tx.update(wallets)
      .set({ balance: sql`${wallets.balance} + ${input.amount}` })
      .where(eq(wallets.id, input.toWalletId))
      .run()
  })
}

/** Undo a transfer: move the money and its fee back and remove the record. */
export async function deleteTransfer(id: number) {
  await db.transaction((tx) => removeTransfer(tx, id))
}

function undoTransfers(tx: Tx, record: ToolRecord) {
  for (const id of (record.data.transfers as number[] | undefined) ?? []) removeTransfer(tx, id)
}

function removeTransfer(tx: Tx, id: number) {
  const row = tx.select().from(transfers).where(eq(transfers.id, id)).get()
  if (!row) return
  tx.update(wallets)
    .set({ balance: sql`${wallets.balance} + ${row.amount}` })
    .where(eq(wallets.id, row.fromWalletId))
    .run()
  tx.update(wallets)
    .set({ balance: sql`${wallets.balance} - ${row.amount}` })
    .where(eq(wallets.id, row.toWalletId))
    .run()
  tx.delete(transfers).where(eq(transfers.id, id)).run()
  if (row.feeTransactionId) removeTransaction(tx, row.feeTransactionId)
}

/**
 * Split money from abroad: transfers to the wallets of the plan, and the income itself
 * when it is not in FinX yet. Kept as one `remit` record, and `deleteRecord` undoes it all.
 */
export async function splitRemittance(input: {
  walletId: number
  amount: number
  /** The income entry, when it is already there. */
  arrivedId?: number
  parts: Record<string, number>
  moves: { toWalletId: number; amount: number; note: string }[]
}) {
  const { walletId, amount, arrivedId, parts, moves } = input
  db.transaction((tx) => {
    const transactionId =
      arrivedId === undefined ? postTransaction(tx, { walletId, type: 'income', amount, category: 'remittance' }) : null
    const ids = moves.map((m) => {
      const { id } = tx
        .insert(transfers)
        .values({
          fromWalletId: walletId,
          toWalletId: m.toWalletId,
          amount: m.amount,
          note: m.note,
          date: now(),
          createdAt: now(),
        })
        .returning({ id: transfers.id })
        .get()
      tx.update(wallets)
        .set({ balance: sql`${wallets.balance} - ${m.amount}` })
        .where(eq(wallets.id, walletId))
        .run()
      tx.update(wallets)
        .set({ balance: sql`${wallets.balance} + ${m.amount}` })
        .where(eq(wallets.id, m.toWalletId))
        .run()
      return id
    })
    tx.insert(records)
      .values({
        kind: 'remit',
        transactionId,
        amount,
        date: now(),
        data: { from: arrivedId ?? transactionId, parts, transfers: ids },
        createdAt: now(),
      })
      .run()
  })
}

// ----------------------------------------------------------------------------
// Recurring transactions — rules that auto-post on a schedule
// ----------------------------------------------------------------------------

export async function createRecurring(input: {
  walletId: number
  type: 'income' | 'expense'
  amount: number
  category?: string
  note?: string | null
  frequency: Frequency
  interval?: number
  // Anchor day: only the field for `frequency` is read (defaults to today's).
  weekday?: number | null
  dayOfMonth?: number | null
  month?: number | null
  endDate?: number | null
  /** Post one transaction immediately, without disturbing the anchored schedule. */
  postNow?: boolean
}) {
  const interval = Math.max(1, input.interval ?? 1)
  const anchor: Anchor = { weekday: input.weekday, dayOfMonth: input.dayOfMonth, month: input.month }
  const stamp = now()
  let nextRun = firstOccurrence(stamp, input.frequency, anchor)

  // If the first scheduled run is also today, skip it so the runner doesn't
  // double-post on the same day.
  if (input.postNow && nextRun <= stamp) nextRun = advance(nextRun, input.frequency, interval, anchor)

  db.transaction((tx) => {
    if (input.postNow) {
      postTransaction(tx, {
        walletId: input.walletId,
        type: input.type,
        amount: input.amount,
        category: input.category,
        note: input.note ?? undefined,
        date: dayStart(stamp), // like the ones the runner posts
      })
    }
    tx.insert(recurring)
      .values({
        walletId: input.walletId,
        type: input.type,
        amount: input.amount,
        category: input.category ?? 'other',
        note: input.note ?? null,
        frequency: input.frequency,
        interval,
        weekday: input.weekday ?? null,
        dayOfMonth: input.dayOfMonth ?? null,
        month: input.month ?? null,
        nextRun,
        endDate: input.endDate ?? null,
        lastPostedAt: input.postNow ? stamp : null,
        active: 1,
        createdAt: now(),
      })
      .run()
  })
}

export async function updateRecurring(
  id: number,
  input: {
    walletId?: number
    type?: 'income' | 'expense'
    amount?: number
    category?: string
    note?: string | null
    frequency: Frequency
    interval?: number
    weekday?: number | null
    dayOfMonth?: number | null
    month?: number | null
  },
) {
  const interval = Math.max(1, input.interval ?? 1)
  const anchor: Anchor = { weekday: input.weekday, dayOfMonth: input.dayOfMonth, month: input.month }
  // Editing the schedule re-anchors the next run from now.
  await db
    .update(recurring)
    .set({
      walletId: input.walletId,
      type: input.type,
      amount: input.amount,
      category: input.category,
      note: input.note,
      frequency: input.frequency,
      interval,
      weekday: input.weekday ?? null,
      dayOfMonth: input.dayOfMonth ?? null,
      month: input.month ?? null,
      nextRun: firstOccurrence(now(), input.frequency, anchor),
    })
    .where(eq(recurring.id, id))
}

export async function setRecurringActive(id: number, active: boolean) {
  await db
    .update(recurring)
    .set({ active: active ? 1 : 0 })
    .where(eq(recurring.id, id))
}

export async function deleteRecurring(id: number) {
  await db.delete(recurring).where(eq(recurring.id, id))
}

/**
 * Post every due occurrence of every active rule and advance its `nextRun`.
 * Each elapsed period (catch-up after the app was closed) posts one transaction.
 * A rule whose schedule passes its `endDate` is deactivated. Returns the count
 * of transactions posted. Safe to call repeatedly (e.g. on app foreground).
 */
export async function runDueRecurring(): Promise<number> {
  const stamp = now()
  const rules = db.select().from(recurring).where(eq(recurring.active, 1)).all()
  let posted = 0

  for (const r of rules) {
    // One db transaction per rule: the posts and the new `nextRun` are saved
    // together, so a crash midway can't make the next launch post them again.
    posted += db.transaction((tx) => {
      let next = r.nextRun
      let count = 0
      // Cap iterations so a long-dormant rule can't post thousands of rows.
      while (count < 120 && next <= stamp && (r.endDate == null || next <= r.endDate)) {
        postTransaction(tx, {
          walletId: r.walletId,
          type: r.type,
          amount: r.amount,
          category: r.category,
          note: r.note ?? undefined,
          date: next,
        })
        next = advance(next, r.frequency, r.interval, {
          weekday: r.weekday,
          dayOfMonth: r.dayOfMonth,
          month: r.month,
        })
        count++
      }

      const ended = r.endDate != null && next > r.endDate
      if (next !== r.nextRun || ended) {
        tx.update(recurring)
          .set({
            nextRun: next,
            lastPostedAt: count > 0 ? stamp : r.lastPostedAt,
            active: ended ? 0 : 1,
          })
          .where(eq(recurring.id, r.id))
          .run()
      }
      return count
    })
  }
  return posted
}

// ----------------------------------------------------------------------------
// Persons
// ----------------------------------------------------------------------------

export async function createPerson(input: Omit<NewPerson, 'id' | 'createdAt'>) {
  await db.insert(persons).values({ ...input, createdAt: now() })
}

export async function updatePerson(
  id: number,
  input: { name?: string; phone?: string | null; note?: string | null; avatar?: string | null },
) {
  await db.update(persons).set(input).where(eq(persons.id, id))
}

export async function deletePerson(id: number) {
  await db.delete(persons).where(eq(persons.id, id))
}

// ----------------------------------------------------------------------------
// Debts — lend deducts from wallet, borrow adds to wallet
// ----------------------------------------------------------------------------

export async function createDebt(input: {
  personId: number
  walletId?: number | null // null = tracking-only, does not move a wallet
  type: 'lend' | 'borrow'
  amount: number // positive minor units
  note?: string
  date?: number
  dueDate?: number | null
}) {
  const walletId = input.walletId ?? null
  // lend = money leaves wallet; borrow = money enters wallet.
  const delta = input.type === 'lend' ? -input.amount : input.amount
  await db.transaction((tx) => {
    tx.insert(debts)
      .values({
        personId: input.personId,
        walletId,
        type: input.type,
        principal: input.amount,
        outstanding: input.amount,
        note: input.note,
        date: input.date ?? now(),
        dueDate: input.dueDate ?? null,
        status: 'open',
        createdAt: now(),
      })
      .run()
    if (walletId !== null) {
      tx.update(wallets)
        .set({ balance: sql`${wallets.balance} + ${delta}` })
        .where(eq(wallets.id, walletId))
        .run()
    }
  })
}

/**
 * Record a repayment against a debt.
 * - lend (they repay you)  → wallet += amount, outstanding -= amount
 * - borrow (you repay them) → wallet -= amount, outstanding -= amount
 * Pays into the supplied wallet (defaults to the debt's wallet).
 */
export async function recordPayment(input: {
  debtId: number
  amount: number
  walletId?: number | null // null = cash, does not move a wallet
  date?: number
}) {
  await db.transaction((tx) => {
    const debt = tx.select().from(debts).where(eq(debts.id, input.debtId)).get()
    if (!debt) throw new Error('debt not found')

    const pay = Math.min(input.amount, debt.outstanding)
    // Explicit wallet wins; else fall back to the debt's wallet (may itself be null).
    const walletId = input.walletId !== undefined ? input.walletId : debt.walletId
    const delta = debt.type === 'lend' ? pay : -pay
    const newOutstanding = debt.outstanding - pay

    tx.insert(debtPayments)
      .values({
        debtId: debt.id,
        walletId: walletId ?? null,
        amount: pay,
        date: input.date ?? now(),
        createdAt: now(),
      })
      .run()
    if (walletId != null) {
      tx.update(wallets)
        .set({ balance: sql`${wallets.balance} + ${delta}` })
        .where(eq(wallets.id, walletId))
        .run()
    }
    tx.update(debts)
      .set({ outstanding: newOutstanding, status: newOutstanding <= 0 ? 'settled' : 'open' })
      .where(eq(debts.id, debt.id))
      .run()
  })
}

export async function setDebtDue(id: number, dueDate: number | null) {
  await db.update(debts).set({ dueDate }).where(eq(debts.id, id))
}

/**
 * Delete a debt. If it came from an old khata, the debts it took over are open again,
 * or belong to the newer khata when this one was carried on too. Returns false, and
 * deletes nothing, while it has payments: the old debts would forget those.
 */
export async function deleteDebt(id: number): Promise<boolean> {
  return db.transaction((tx) => {
    const debt = tx.select().from(debts).where(eq(debts.id, id)).get()
    const older = tx.select().from(debts).where(eq(debts.carriedTo, id)).all()
    if (older.length && tx.select().from(debtPayments).where(eq(debtPayments.debtId, id)).get()) return false
    if (debt?.carriedTo) {
      tx.update(debts).set({ carriedTo: debt.carriedTo }).where(eq(debts.carriedTo, id)).run()
      tx.delete(debts).where(eq(debts.id, id)).run()
      return true
    }
    // The khata was undone, so offer to open it again.
    if (older.length) tx.delete(settings).where(eq(settings.key, KHATA_YEAR_KEY)).run()
    for (const old of older) {
      const paid = tx.select().from(debtPayments).where(eq(debtPayments.debtId, old.id)).all()
      const outstanding = old.principal - paid.reduce((s, p) => s + p.amount, 0)
      tx.update(debts)
        .set({ carriedTo: null, outstanding, status: outstanding > 0 ? 'open' : 'settled' })
        .where(eq(debts.id, old.id))
        .run()
    }
    tx.delete(debts).where(eq(debts.id, id)).run()
    return true
  })
}

/**
 * Halkhata: close the old khata. What each person still owes moves into one new
 * debt. No wallet changes, because no money moves. Returns how many people it was.
 */
export async function openNewKhata(note: string): Promise<number> {
  return db.transaction((tx) => {
    const open = tx
      .select()
      .from(debts)
      .where(and(eq(debts.type, 'lend'), eq(debts.status, 'open')))
      .all()
    const people = new Set(open.map((d) => d.personId))
    for (const personId of people) {
      const theirs = open.filter((d) => d.personId === personId)
      const total = theirs.reduce((s, d) => s + d.outstanding, 0)
      const dates = theirs.flatMap((d) => (d.dueDate ? [d.dueDate] : []))
      const dueDate = dates.length ? Math.min(...dates) : null
      const fresh = tx
        .insert(debts)
        .values({
          personId,
          type: 'lend',
          principal: total,
          outstanding: total,
          note,
          dueDate,
          date: now(),
          createdAt: now(),
        })
        .returning({ id: debts.id })
        .get()
      for (const d of theirs)
        tx.update(debts).set({ outstanding: 0, status: 'settled', carriedTo: fresh.id }).where(eq(debts.id, d.id)).run()
    }
    return people.size
  })
}

/** Undo a repayment: restore outstanding, reverse the wallet move, reopen if needed. */
export async function deletePayment(paymentId: number) {
  await db.transaction((tx) => {
    const pay = tx.select().from(debtPayments).where(eq(debtPayments.id, paymentId)).get()
    if (!pay) return
    const debt = tx.select().from(debts).where(eq(debts.id, pay.debtId)).get()
    // Its rest is counted in the new khata now, so opening it again would count it twice.
    if (debt?.carriedTo) return
    if (debt) {
      const newOutstanding = debt.outstanding + pay.amount
      if (pay.walletId != null) {
        // Reverse the original effect: lend added to wallet, borrow subtracted.
        const delta = debt.type === 'lend' ? -pay.amount : pay.amount
        tx.update(wallets)
          .set({ balance: sql`${wallets.balance} + ${delta}` })
          .where(eq(wallets.id, pay.walletId))
          .run()
      }
      tx.update(debts)
        .set({ outstanding: newOutstanding, status: newOutstanding > 0 ? 'open' : 'settled' })
        .where(eq(debts.id, debt.id))
        .run()
    }
    tx.delete(debtPayments).where(eq(debtPayments.id, paymentId)).run()
  })
}

// ----------------------------------------------------------------------------
// Settings (key/value)
// ----------------------------------------------------------------------------

export async function getSetting(key: string): Promise<string | null> {
  const [row] = await db.select().from(settings).where(eq(settings.key, key))
  return row?.value ?? null
}

export async function setSetting(key: string, value: string) {
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } })
}

function readSetting(tx: Tx, key: string): string | null {
  return tx.select().from(settings).where(eq(settings.key, key)).get()?.value ?? null
}

function writeSetting(tx: Tx, key: string, value: string) {
  tx.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } }).run()
}

// ----------------------------------------------------------------------------
// Category budgets
// ----------------------------------------------------------------------------

export type BudgetAlert = { category: string; level: BudgetLevel; spent: number; limit: number }

const BUDGET_ALERTS_KEY = 'budget_alerts'

/** Budgets that went past 80% or 100% since the last call. Each step is returned once a month. */
function claimAlerts(tx: Tx, at: number): BudgetAlert[] {
  const budgets = Object.entries(parseBudgets(readSetting(tx, CATEGORY_BUDGETS_KEY)))
  if (!budgets.length) return []
  const { start, end } = monthRange(at)
  const spent = new Map(
    tx
      .select({ category: transactions.category, total: sql<number>`sum(${transactions.amount})` })
      .from(transactions)
      .where(and(eq(transactions.type, 'expense'), gte(transactions.date, start), lt(transactions.date, end)))
      .groupBy(transactions.category)
      .all()
      .map((row) => [row.category, row.total]),
  )
  const saved = readSetting(tx, BUDGET_ALERTS_KEY)
  const seen = saved ? JSON.parse(saved) : null
  const before: Record<string, BudgetLevel> = seen?.start === start ? seen.levels : {}
  const states = budgets.map(([category, limit]) => {
    const total = spent.get(category) ?? 0
    return { category, limit, spent: total, level: budgetLevel(total, limit) }
  })
  const next = JSON.stringify({ start, levels: Object.fromEntries(states.map((s) => [s.category, s.level])) })
  if (next !== saved) writeSetting(tx, BUDGET_ALERTS_KEY, next)
  return states.filter((s) => s.level > (before[s.category] ?? 0))
}

export function claimBudgetAlerts(at = now()): BudgetAlert[] {
  return db.transaction((tx) => claimAlerts(tx, at))
}

/** Set the monthly limit of one category. Zero removes it. */
export async function setCategoryBudget(category: string, limit: number) {
  db.transaction((tx) => {
    const { [category]: _, ...rest } = parseBudgets(readSetting(tx, CATEGORY_BUDGETS_KEY))
    writeSetting(tx, CATEGORY_BUDGETS_KEY, JSON.stringify(limit > 0 ? { ...rest, [category]: limit } : rest))
    // The person sees the state while setting it, so only later spending should alert.
    claimAlerts(tx, now())
  })
}

// ----------------------------------------------------------------------------
// Bulk reset
// ----------------------------------------------------------------------------

export type ResetSelection = {
  wallets?: boolean
  people?: boolean
  debts?: boolean
  transactions?: boolean
}

/**
 * Permanently delete the selected data sets.
 * - wallets       → wallets + their transactions (cascade); debt links nulled
 * - people        → persons + their debts + payments (cascade)
 * - debts         → all debts + payments (cascade)
 * - transactions  → all transactions, and every remaining wallet balance reset to 0
 */
export async function resetData(sel: ResetSelection) {
  // NOTE: a bare `DELETE FROM t` triggers SQLite's truncate optimization, which
  // skips the row update-hook — so expo-sqlite's change listener never fires and
  // useLiveQuery won't refresh until restart. An always-true WHERE forces
  // per-row deletes and proper change notifications.
  const all = sql`1 = 1`
  await db.transaction((tx) => {
    if (sel.wallets) tx.delete(wallets).where(all).run() // cascades to transfers
    if (sel.people) tx.delete(persons).where(all).run()
    if (sel.debts) tx.delete(debts).where(all).run()
    if (sel.transactions) {
      tx.delete(transactions).where(all).run()
      // Transfers also move balances; clear them so zeroed balances stay consistent.
      tx.delete(transfers).where(all).run()
      tx.update(wallets).set({ balance: 0, smsBalance: null }).run()
    }
  })
}

// ----------------------------------------------------------------------------
// Backup: export / import
// ----------------------------------------------------------------------------

export type BackupData = {
  app: 'finx'
  version: number
  exportedAt: number
  wallets: (typeof wallets.$inferSelect)[]
  transactions: (typeof transactions.$inferSelect)[]
  transfers: (typeof transfers.$inferSelect)[]
  persons: (typeof persons.$inferSelect)[]
  debts: (typeof debts.$inferSelect)[]
  debtPayments: (typeof debtPayments.$inferSelect)[]
  recurring: (typeof recurring.$inferSelect)[]
  /** Newer tables by name. Missing in backups before v4. */
  extra?: Record<string, unknown[]>
  settings: (typeof settings.$inferSelect)[]
}

/** Tables added after v3, parents before children. Backup and restore loop over them. */
const EXTRA_TABLES = [categories, records]

export async function exportData(): Promise<BackupData> {
  const extra = Object.fromEntries(EXTRA_TABLES.map((table) => [getTableName(table), db.select().from(table).all()]))
  const [w, t, tr, p, d, dp, rec, s] = await Promise.all([
    db.select().from(wallets),
    db.select().from(transactions),
    db.select().from(transfers),
    db.select().from(persons),
    db.select().from(debts),
    db.select().from(debtPayments),
    db.select().from(recurring),
    db.select().from(settings),
  ])
  return {
    app: 'finx',
    version: 4,
    exportedAt: now(),
    wallets: w,
    transactions: t,
    transfers: tr,
    persons: p,
    debts: d,
    debtPayments: dp,
    recurring: rec,
    settings: s,
    extra,
  }
}

function isBackup(x: unknown): x is BackupData {
  const b = x as Partial<BackupData> | null
  // `transfers` was added in v2; older backups omit it, so it's not required.
  return (
    !!b &&
    b.app === 'finx' &&
    Array.isArray(b.wallets) &&
    Array.isArray(b.transactions) &&
    Array.isArray(b.persons) &&
    Array.isArray(b.debts) &&
    Array.isArray(b.debtPayments) &&
    Array.isArray(b.settings)
  )
}

/** Split rows into small inserts: SQLite allows at most 32766 values per statement. */
function chunks<T>(rows: T[], size = 500): T[][] {
  return Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size))
}

/** Replace ALL existing data with the backup. Throws on an invalid payload. */
export async function importData(raw: unknown): Promise<{
  wallets: number
  transactions: number
  persons: number
  debts: number
}> {
  if (!isBackup(raw)) throw new Error('Not a valid FinX backup file.')
  const data = raw
  const all = sql`1 = 1`
  const transfersIn = Array.isArray(data.transfers) ? data.transfers : []
  // `recurring` was added in v3; older backups omit it.
  const recurringIn = Array.isArray(data.recurring) ? data.recurring : []

  // Backups from before foreign keys were enforced can hold rows whose wallet,
  // person or debt was deleted. Skip those (or unlink an optional wallet), since
  // a single one would make the whole import fail.
  const walletIds = new Set(data.wallets.map((w) => w.id))
  const personIds = new Set(data.persons.map((p) => p.id))
  const linkedWallet = (id: number | null) => (id != null && walletIds.has(id) ? id : null)
  // An entry whose own category is not in the file must not join the next one made.
  const own = data.extra?.[getTableName(categories)]
  const ownKeys = new Set(Array.isArray(own) ? (own as { id: number }[]).map((c) => categoryKey(c.id)) : [])
  const knownCategory = <T extends { category: string }>(row: T): T =>
    /^c\d+$/.test(row.category) && !ownKeys.has(row.category) ? { ...row, category: 'other' } : row
  const transactionsIn = data.transactions.filter((t) => walletIds.has(t.walletId)).map(knownCategory)
  const txIds = new Set(transactionsIn.map((t) => t.id))
  const linkedTx = (id?: number | null) => (id != null && txIds.has(id) ? id : null)
  const transfersOk = transfersIn
    .filter((t) => walletIds.has(t.fromWalletId) && walletIds.has(t.toWalletId))
    .map((t) => ({ ...t, feeTransactionId: linkedTx(t.feeTransactionId) }))
  // An id that is not in the backup could later belong to another row, so forget it.
  const transferIds = new Set(transfersOk.map((t) => t.id))
  const linkedData = (r: ToolRecord) =>
    r.kind === 'remit' && Array.isArray(r.data?.transfers)
      ? {
          ...r.data,
          from: linkedTx(r.data.from as number | null),
          transfers: r.data.transfers.filter((id) => transferIds.has(id)),
        }
      : r.data
  const extraRows = (table: (typeof EXTRA_TABLES)[number]): unknown[] => {
    const rows = data.extra?.[getTableName(table)]
    if (!Array.isArray(rows)) return []
    if (table !== records) return rows
    // Parents are always older than the rows inside them, so sort and drop orphans.
    const kept = new Set<number>()
    return [...(rows as ToolRecord[])]
      .sort((a, b) => a.id - b.id)
      .filter((r) => (r.parentId == null || kept.has(r.parentId)) && kept.add(r.id))
      .map((r) => ({ ...r, transactionId: linkedTx(r.transactionId), data: linkedData(r) }))
  }
  const recurringOk = recurringIn.filter((r) => walletIds.has(r.walletId)).map(knownCategory)
  const debtsIn = data.debts
    .filter((d) => personIds.has(d.personId))
    .map((d) => ({ ...d, walletId: linkedWallet(d.walletId) }))
    // A debt points at a newer one (`carriedTo`), so the newest go in first.
    .sort((a, b) => b.id - a.id)
  const debtIds = new Set(debtsIn.map((d) => d.id))
  for (const d of debtsIn) if (d.carriedTo != null && !debtIds.has(d.carriedTo)) d.carriedTo = null
  const paymentsIn = data.debtPayments
    .filter((p) => debtIds.has(p.debtId))
    .map((p) => ({ ...p, walletId: linkedWallet(p.walletId) }))

  await db.transaction((tx) => {
    // Wipe children → parents (FK order). WHERE 1=1 keeps live queries fresh.
    tx.delete(debtPayments).where(all).run()
    tx.delete(debts).where(all).run()
    tx.delete(recurring).where(all).run()
    tx.delete(transfers).where(all).run()
    tx.delete(transactions).where(all).run()
    tx.delete(wallets).where(all).run()
    tx.delete(persons).where(all).run()
    tx.delete(settings).where(all).run()
    for (const table of [...EXTRA_TABLES].reverse()) tx.delete(table).where(all).run()

    // Insert parents → children. Explicit ids preserve the FK graph.
    for (const rows of chunks(data.persons)) tx.insert(persons).values(rows).run()
    for (const rows of chunks(data.wallets)) tx.insert(wallets).values(rows).run()
    for (const rows of chunks(data.settings)) tx.insert(settings).values(rows).run()
    for (const rows of chunks(debtsIn)) tx.insert(debts).values(rows).run()
    for (const rows of chunks(transactionsIn)) tx.insert(transactions).values(rows).run()
    for (const rows of chunks(transfersOk)) tx.insert(transfers).values(rows).run()
    for (const rows of chunks(recurringOk)) tx.insert(recurring).values(rows).run()
    for (const rows of chunks(paymentsIn)) tx.insert(debtPayments).values(rows).run()
    for (const table of EXTRA_TABLES)
      for (const part of chunks(extraRows(table)))
        tx.insert(table)
          .values(part as never)
          .run()
  })
  return {
    wallets: data.wallets.length,
    transactions: transactionsIn.length,
    persons: data.persons.length,
    debts: debtsIn.length,
  }
}

export { and, eq, sql }
