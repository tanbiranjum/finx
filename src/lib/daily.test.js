// The evening reply, reminders and warranties. Only native modules are replaced.
import { Database } from 'bun:sqlite'
import { beforeEach, expect, mock, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { migrate } from 'drizzle-orm/expo-sqlite/migrator'

const raw = new Database(':memory:')
mock.module('expo-sqlite', () => ({
  addDatabaseChangeListener: () => ({ remove() {} }),
  openDatabaseSync: () => ({
    execSync: (s) => raw.run(s),
    prepareSync: (s) => ({
      executeSync(params) {
        const { changes, lastInsertRowid } = raw.prepare(s).run(...params)
        return { changes, lastInsertRowId: Number(lastInsertRowid) }
      },
      executeForRawResultSync: (params) => {
        const rows = raw.prepare(s).values(...params)
        return { getAllSync: () => rows }
      },
    }),
  }),
}))
mock.module('react-native', () => ({ Platform: { OS: 'android', select: (o) => o.default ?? o.web } }))
mock.module('../../modules/sms-listener', () => ({ default: { canRingOnTime: () => onTime }, finishSms() {} }))

let onTime = false
const phone = new Map()
const calls = []
mock.module('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily' },
  setNotificationHandler() {},
  setNotificationChannelAsync: async () => {},
  setNotificationCategoryAsync: async () => {},
  getAllScheduledNotificationsAsync: async () => [...phone.values()],
  cancelScheduledNotificationAsync: async (id) => {
    calls.push(`cancel ${id}`)
    phone.delete(id)
  },
  scheduleNotificationAsync: async (n) => {
    calls.push(`set ${n.identifier}`)
    phone.set(n.identifier, n)
  },
}))

mock.module('@/db/migrations', () => ({ default: {} }))
const { db } = await import('../db/client')
const repo = await import('../db/repo')
const journal = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8'))
const migrations = Object.fromEntries(
  journal.entries.map((e) => [`m${String(e.idx).padStart(4, '0')}`, readFileSync(`drizzle/${e.tag}.sql`, 'utf8')]),
)
await migrate(db, { journal, migrations })
const { parseMany } = await import('./quick')
const { warrantyEnd } = await import('./warranty')
const { EVENING_KEY, syncReminders, wantedReminders } = await import('./reminders')
const { askedDay, saveReply } = await import('./evening')

const short = (text) => {
  const { entries, rest } = parseMany(text)
  return [entries.map((e) => `${e.note}=${e.amount / 100}`).join('|'), rest.join('|')]
}

beforeEach(() => {
  for (const t of ['transactions', 'records', 'wallets', 'settings']) raw.run(`delete from ${t}`)
  phone.clear()
  calls.length = 0
})

test('many entries in one reply', () => {
  expect(short('cha 20, rickshaw 60')).toEqual(['cha=20|rickshaw=60', ''])
  expect(short('চা ২০, রিকশা ৬০ আর ওষুধ ১,২০০ টাকা')).toEqual(['চা=20|রিকশা=60|ওষুধ=1200', ''])
  expect(short('cha 20,30 bus')).toEqual(['cha=20|bus=30', ''])
  expect(short('cha 20 rickshaw 60')).toEqual(['cha=20|rickshaw=60', ''])
  expect(short('cha 20 tk bus 30')).toEqual(['cha=20|bus=30', ''])
  expect(short('2 cha 40\nchal 5 kg 400')).toEqual(['2 cha=40|chal 5 kg=400', ''])
  expect(short('Rahim ar Karim 500')).toEqual(['Rahim ar Karim=500', ''])
  expect(short('500')).toEqual(['=500', ''])
  expect(short('noodles 2 packet 40')).toEqual(['noodles 2 packet=40', ''])
  expect(short('biscuit 10 tk cha 20')).toEqual(['biscuit=10|cha=20', ''])
  expect(short('পান ১০ টাকা সুপারি ২০ টাকা')).toEqual(['পান=10|সুপারি=20', ''])
  expect(short('bazar 1,20,000 tk')).toEqual(['bazar=120000', ''])
  expect(short('cha-20')).toEqual(['cha=20', ''])
  expect(short('mot 500')).toEqual(['mot=500', ''])
})

test('what is not clear is kept as typed, never guessed', () => {
  expect(short('20 cha 60 rickshaw')).toEqual(['', '20 cha 60 rickshaw'])
  expect(short('Rahim ke dite hobe, cha 20')).toEqual(['cha=20', 'Rahim ke dite hobe'])
  for (const text of [
    'cha 20,100 rickshaw',
    'চা ২০,১০০ রিকশা',
    'cha 20,30,100 bus',
    'পান ১০ টাকা সুপারি ২০',
    'cha 10 taka kore 3 ta',
    'gorur mangsho 750 taka 2 kg 1500',
    '5 ta cha',
    '2 cup cha',
    '২২ তারিখে ভাড়া দিব',
    'সকাল ১০টায় ডাক্তার',
    'Karim er beton 3000',
    'বাবা ৫০০০ দিল',
    'bondhu theke 500 dhar nilam',
    'atm theke 5000 tullam',
    'kalke 500 dite hobe',
    'Rahim +8801712345678',
    'cha 20+30',
    '20+30',
    'baba 2000 pathaise',
  ])
    expect(short(text)[0], text).toBe('')
  expect(short('bus 30 tk, 2 jon')).toEqual(['bus=30', '2 jon'])
  expect(short('cha 20, bus 30, mot 50')).toEqual(['cha=20|bus=30', 'mot 50'])
  const type = (text) => parseMany(text).entries.map((e) => e.type)
  for (const text of ['কাজের মেয়ের বেতন ৩০০০', 'kajer lok er beton 3000', 'ma ke 500 dilam'])
    expect(type(text), text).toEqual(['expense'])
  for (const text of ['amar beton 30000', 'বাবার কাছ থেকে ৫০০০ পেলাম', 'Rahim theke 500 paisi'])
    expect(type(text), text).toEqual(['income'])
  for (const no of [
    'কোনো খরচ হয়নি',
    'kono khoroch nai',
    'nothing today',
    'aj khoroch hoy ni',
    'na',
    'kichu na',
    'না',
    'কিছু না।',
    'হয়নি',
    'no',
    '',
    ' ',
  ])
    expect(short(no), no).toEqual(['', ''])
})

test('a reply goes to the wallet last typed into', async () => {
  await repo.createWallet({ name: 'Cash', opening: 100000 })
  await repo.createWallet({ name: 'Bank', opening: 500000 })
  const [a, b] = raw.query('select id from wallets order by id').values().flat()
  await repo.addTransaction({ walletId: a, type: 'expense', amount: 1000, category: 'food', note: 'cha' })
  await repo.addSmsTransaction({ walletId: b, type: 'expense', amount: 5000, category: 'other', smsBody: 'x' })
  expect(await saveReply('cha 20, beton 300, kalke dekhbo')).toMatchObject({ wallet: 'Cash', rest: ['kalke dekhbo'] })
  const balance = (w) => raw.query('select balance from wallets where id = ?').get(w).balance
  expect([balance(a), balance(b)]).toEqual([100000 - 1000 - 2000 + 30000, 495000])
  expect(repo.listRecords('note').map((n) => n.data)).toEqual([{ text: 'kalke dekhbo' }])
})

test('a reply is saved whole or not at all, on the day that was asked about', async () => {
  await repo.createWallet({ name: 'Cash', opening: 100000 })
  raw.run("create trigger stop before insert on transactions when new.note = 'bus' begin select raise(abort, 'x'); end")
  await expect(saveReply('cha 20, bus 30')).rejects.toThrow()
  raw.run('drop trigger stop')
  expect(raw.query('select count(*) n, (select balance from wallets) b from transactions').get()).toEqual({
    n: 0,
    b: 100000,
  })
  expect(new Date(askedDay(new Date(2026, 11, 23, 0, 30))).toString()).toStartWith('Tue Dec 22 2026 23:59')
  expect(askedDay(new Date(2026, 11, 22, 21))).toBe(new Date(2026, 11, 22, 21).getTime())
})

test('a reminder the phone is late with is not cancelled', async () => {
  const id = await repo.addRecord({ kind: 'note', data: { text: 'a', remindAt: Date.now() - 60_000 } })
  phone.set(`finx-note-${id}`, { identifier: `finx-note-${id}`, content: { data: { mark: 'x' } } })
  await syncReminders()
  expect([...phone.keys()]).toEqual([`finx-note-${id}`])
  expect(calls).toEqual([])
  await repo.deleteRecord(id)
  await syncReminders()
  expect(phone.size).toBe(0)
})

test('without a wallet the reply is kept as a note', async () => {
  expect((await saveReply('cha 20')).entries).toEqual([])
  expect(repo.listRecords('note')[0].data).toEqual({ text: 'cha 20' })
})

test('the last day of a warranty', () => {
  const end = (y, m, d, months) => new Date(warrantyEnd(new Date(y, m - 1, d).getTime(), months)).toDateString()
  expect(end(2026, 8, 31, 6)).toBe('Sun Feb 28 2027')
  expect(end(2026, 12, 22, 12)).toBe('Wed Dec 22 2027')
  expect(end(2024, 2, 29, 24)).toBe('Sat Feb 28 2026')
})

test('only what is still ahead is reminded', () => {
  const now = new Date(2026, 11, 22, 12).getTime()
  const at = now + 60_000
  const notes = [
    { id: 1, date: now, data: { text: 'bari bhara\n5000', remindAt: at } },
    { id: 2, date: now, data: { text: 'old', remindAt: now - 1 } },
    { id: 3, date: now, data: { text: 'none' } },
    { id: 4, date: now, data: { text: '', photos: ['notes/1.jpg'], remindAt: at } },
  ]
  const warranties = [{ id: 9, date: new Date(2025, 11, 31).getTime(), data: { name: 'Fan', months: 12 } }]
  const list = wantedReminders({ notes, warranties, evening: '1290' }, 'en', now)
  expect(list.map((r) => r.id)).toEqual(['note-1', 'note-4', 'warranty-9-3', 'evening'])
  expect(list[0]).toMatchObject({ title: 'bari bhara', body: '5000', link: '/modals/note?id=1' })
  expect(list[1].title).toBe('Notes')
  expect(new Date(list[2].at).toString()).toStartWith('Mon Dec 28 2026 10:00')
  expect(list[3].daily).toBe(1290)
})

test('the phone gets each reminder once, and loses the ones not wanted', async () => {
  phone.set('other', { identifier: 'other', content: { data: {} } })
  const id = await repo.addRecord({ kind: 'note', data: { text: 'a', remindAt: Date.now() + 3_600_000 } })
  await repo.setSetting(EVENING_KEY, '1260')
  await Promise.all([syncReminders(), syncReminders()])
  expect(calls).toEqual([`set finx-note-${id}`, 'set finx-evening'])
  expect(phone.get('finx-evening').trigger).toMatchObject({ type: 'daily', hour: 21, minute: 0 })
  // Android fixes how exact a reminder is when it is set, so it is set again once that is allowed.
  calls.length = 0
  onTime = true
  await syncReminders()
  expect(calls.filter((c) => c.startsWith('set'))).toHaveLength(2)
  await repo.updateRecord(id, { data: { text: 'b', remindAt: Date.now() + 3_600_000 } })
  await repo.setSetting(EVENING_KEY, '')
  await syncReminders()
  expect(phone.get(`finx-note-${id}`).content.title).toBe('b')
  await repo.deleteRecord(id)
  await syncReminders()
  expect([...phone.keys()]).toEqual(['other'])
})

test('a shared bank message', async () => {
  const { readShared } = await import('./banks')
  const pay =
    'Payment of Tk 450.00 to SHWAPNO-RM1234 is successful. Fee Tk 0.00. Balance Tk 6,189.07. TrxID AB1 at 22/12/2026'
  expect(readShared(pay)).toMatchObject({ bank: 'bkash', type: 'expense', amount: 45000 })
  expect(readShared('Nagad: Cash In successful. You have received Tk 500.00 TrxID X1')?.bank).toBeUndefined()
  // Another bank's words can look the same, so no wallet is chosen.
  expect(readShared('Tk. 500 withdrawal from your account')).toMatchObject({ type: 'expense', amount: 50000 })
  expect(readShared('Tk. 500 withdrawal from your account')?.bank).toBeUndefined()
  expect(readShared('Rahim ke 500 taka dibo')).toBeNull()
})
