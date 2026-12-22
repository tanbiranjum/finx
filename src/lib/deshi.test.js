import { describe, expect, mock, test } from 'bun:test'

mock.module('react-native', () => ({ Platform: { select: (o) => o.default ?? o.web } }))

const { banglaYear, khataSeason, mobileNumber, nextDue, reminderText } = await import('./khata')
const { learnFormat, numbersIn, parseWithFormat } = await import('./sms-format')
const { senderId, taughtSender } = await import('./banks')
const { changedName, messTotals, namesIn, splitAmount, zakatDue } = await import('./split')
const { monthStory } = await import('./story')
const { goldValue, jarState, priceItems, REMIT_PLAN, remitAmounts } = await import('./home')
const { RECORD_FORMS } = await import('./record-forms')
const { en } = await import('../i18n/en')

const day = (y, m, d) => new Date(y, m - 1, d)

test('the Bangla year starts on 14 April', () => {
  expect([banglaYear(day(2027, 4, 13)), banglaYear(day(2027, 4, 14)), banglaYear(day(2027, 1, 1))]).toEqual([
    1433, 1434, 1433,
  ])
  expect([day(2027, 4, 13), day(2027, 4, 14), day(2027, 4, 30), day(2027, 5, 1)].map(khataSeason)).toEqual([
    false,
    true,
    true,
    false,
  ])
})

test('mobile numbers', () => {
  const out = '8801712345678'
  for (const n of ['01712345678', '+88 01712-345678', '008801712345678', '০১৭১২৩৪৫৬৭৮'])
    expect(mobileNumber(n)).toBe(out)
  for (const n of ['', null, '0212345', '01212345678', '+14155550100']) expect(mobileNumber(n)).toBeNull()
})

test('the reminder is in Bangla, with the date only when there is one', () => {
  const text = reminderText({ name: 'রহিম', amount: 50000, dueDate: day(2027, 1, 3).getTime(), currency: 'BDT' })
  expect(text).toContain('৳৫০০.০০')
  expect(text).toContain('২০২৭')
  expect(text).not.toMatch(/[0-9a-z]/i)
  expect(reminderText({ name: 'ক', amount: 1, dueDate: day(2020, 1, 3).getTime(), currency: 'BDT' })).toContain(
    'কথা ছিল',
  )
  expect(reminderText({ name: 'ক', amount: 1, dueDate: Date.now() + 9e8, currency: 'BDT' })).not.toContain('ছিল')
  expect(reminderText({ name: 'রহিম', amount: 1, dueDate: null, currency: 'BDT' })).not.toContain('তারিখে')
})

test('next instalment, also from the 31st', () => {
  const start = day(2027, 1, 31).getTime()
  expect(nextDue(start, 'monthly', 0)).toBe(start)
  expect(nextDue(start, 'monthly', 1)).toBe(day(2027, 2, 28).getTime())
  expect(nextDue(start, 'monthly', 2)).toBe(day(2027, 3, 31).getTime())
  expect(nextDue(start, 'weekly', 2)).toBe(day(2027, 2, 14).getTime())
})

// Made-up messages: they test the learning, not the real texts of any bank.
describe('taught SMS', () => {
  const sms = (kind, amount, balance, who = '01712345678') =>
    `${kind}.\nAmount: Tk ${amount}\nSender: ${who}\nTxnID: 7AB3X91\nBalance: Tk ${balance}\n12/05/2027 10:33`
  const body = sms('Money Received', '1,500.00', '2,750.50')
  const pick = (text) => numbersIn(body).find((n) => n.text === text).index
  const format = learnFormat(body, {
    sender: 'NAGAD',
    type: 'income',
    amount: pick('1,500.00'),
    balance: pick('2,750.50'),
  })

  test('offers only amounts', () => expect(numbersIn(body).map((n) => n.text)).toEqual(['1,500.00', '2,750.50']))
  test('reads the next message of that kind', () => {
    expect(parseWithFormat(format, sms('Money Received', '৮০', '20', '01899999999'))).toEqual({
      type: 'income',
      amount: 8000,
      balance: 2000,
      note: 'Money received',
    })
  })
  test('leaves other kinds alone', () => {
    expect(parseWithFormat(format, sms('Cash Out', '80', '20'))).toBeNull()
    expect(parseWithFormat(format, 'Money Received offer! Get Tk 50 bonus')).toBeNull()
    expect(parseWithFormat(format, '')).toBeNull()
  })
  test('same start, money in or out', () => {
    const text = 'Tk 500 credited to your account. Balance Tk 900'
    const f = learnFormat(text, { sender: 'X', type: 'income', amount: numbersIn(text)[0].index, balance: null })
    expect(parseWithFormat(f, 'Tk 70 credited to your account. Balance Tk 970').amount).toBe(7000)
    expect(parseWithFormat(f, 'Tk 70 debited from your account. Balance Tk 830')).toBeNull()
  })
  test('refuses a message it would read wrong', () => {
    const text = 'Paid Tk 10 and Tk 10 and Tk 99 and Tk 45 and'
    const last = numbersIn(text).at(-1).index
    expect(learnFormat(text, { sender: 'X', type: 'expense', amount: last, balance: null })).toBeNull()
  })
  test('never the wrong direction, and never a failed payment', () => {
    const learn = (text, type = 'income') =>
      learnFormat(text, { sender: 'X', type, amount: numbersIn(text).at(-1).index, balance: null })
    const credit = learn('Dear Customer, your A/C 1234 has been credited with BDT 5,000.00 on 12/05/2027')
    expect(
      parseWithFormat(credit, 'Dear Customer, your A/C 1234 has been credited with BDT 70.00 on 13/05/2027').amount,
    ).toBe(7000)
    expect(
      parseWithFormat(credit, 'Dear Customer, your A/C 1234 has been debited with BDT 2,000.00 on 13/05/2027'),
    ).toBeNull()
    const paid = learn('Your payment of Tk 500.00 to DESCO is successful', 'expense')
    expect(parseWithFormat(paid, 'Your payment of Tk 600.00 to DESCO is successful').amount).toBe(60000)
    expect(parseWithFormat(paid, 'Your payment of Tk 600.00 to DESCO has failed')).toBeNull()
    const bangla = learn('আপনার হিসাবে টাকা 500 জমা হয়েছে')
    expect(parseWithFormat(bangla, 'আপনার হিসাবে টাকা 500 জমা হয়নি')).toBeNull()
  })
  test('to and from, in and out, blocked; and names that only look like signal words', () => {
    const learn = (text) =>
      learnFormat(text, { sender: 'X', type: 'income', amount: numbersIn(text)[0].index, balance: null })
    for (const [taught, next] of [
      ['Tk 500 transferred to your account 1234', 'Tk 700 transferred from your account 1234'],
      ['Tk 500 Cash In at agent 1234', 'Tk 700 Cash Out at agent 1234'],
      ['Your account has been Cr. by BDT 500 today', 'Your account has been Dr. by BDT 700 today'],
      ['Payment of Tk 500 to DESCO was done', 'Payment of Tk 500 to DESCO was blocked'],
      ['আপনার হিসাবে 500 টাকা জমা হয়েছে', 'আপনার হিসাবে 500 টাকা জমা হয় নাই'],
    ]) {
      expect(parseWithFormat(learn(taught), taught.replace('500', '900')).amount).toBe(90000)
      expect(parseWithFormat(learn(taught), next), next).toBeNull()
    }
    const sent = learn('Money sent. Amount: Tk 500 to Rahim')
    expect(parseWithFormat(sent, 'Money sent. Amount: Tk 80 to Billal').amount).toBe(8000)
  })
  test('amounts written in other ways can be tapped, dates and codes not', () => {
    const offered = (text) => numbersIn(text).map((n) => n.text)
    expect(offered('Paid Tk 500/- Balance:600.00 Amt:1,500.00 and 700Tk')).toEqual(['500', '600.00', '1,500.00', '700'])
    expect(offered('on 12-May-27 12/05/2027 10:33 ref 7AB3 A-12')).toEqual([])
  })
  test('senders: names and short codes, never a phone number', () => {
    expect(['Nagad', '16216', '১৬২১৬', '01712345678', '+8801712345678', 'x'].map(taughtSender)).toEqual([
      'NAGAD',
      '16216',
      '16216',
      null,
      null,
      null,
    ])
    expect([senderId('bKash'), senderId('NAGAD'), senderId('01712345678')]).toEqual(['bkash', 'own:NAGAD', null])
  })
})

describe('shared costs', () => {
  test('parts always add up', () => {
    expect(splitAmount(10000, [1, 1, 1])).toEqual([3334, 3333, 3333])
    expect(splitAmount(100, [2, 0, 1])).toEqual([67, 0, 33])
    expect(splitAmount(100, [0, 0])).toEqual([0, 0])
    for (const total of [1, 7, 99999, 12345678]) {
      expect(splitAmount(total, [1.5, 30, 28.5, 7]).reduce((s, p) => s + p, 0)).toBe(total)
    }
  })
  test('a mess month', () => {
    const meals = [
      { member: 'A', count: 20 },
      { member: 'A', count: 10 },
      { member: 'B', count: 30 },
    ]
    const costs = [
      { member: 'A', amount: 60000, split: 'meals' },
      { member: 'C', amount: 3000, split: 'equal' },
    ]
    const m = messTotals(['A', 'B', 'C'], meals, costs)
    expect(m).toMatchObject({ rate: 1000, totalMeals: 60, total: 63000 })
    expect(m.people.map((p) => [p.name, p.cost, p.balance])).toEqual([
      ['A', 31000, 29000],
      ['B', 31000, -31000],
      ['C', 1000, 2000],
    ])
  })
  test('nobody disappears: a person taken off the list, or bazar before any meal', () => {
    const gone = messTotals(['A'], [{ member: 'B', count: 1 }], [{ member: 'A', amount: 500, split: 'meals' }])
    expect(gone.people.find((p) => p.name === 'B')).toMatchObject({ cost: 500, balance: -500 })
    const early = messTotals(['A', 'B'], [], [{ member: 'A', amount: 500, split: 'meals' }])
    expect(early.people.map((p) => p.balance)).toEqual([250, -250])
  })
  test('names', () => expect(namesIn('Rafi, সুমন ,, Rafi\nTareq')).toEqual(['Rafi', 'সুমন', 'Tareq']))
  test('zakat', () => {
    expect([zakatDue(100000, 100000), zakatDue(99999, 100000), zakatDue(100000, 0)]).toEqual([2500, 0, 0])
  })
})

test('month story', () => {
  const at = (d, h = 9) => new Date(2026, 11, d, h).getTime()
  const e = (o) => ({ type: 'expense', amount: 100, category: 'food', note: null, date: at(1), ...o })
  const month = [
    e({}),
    e({ date: at(1, 20) }),
    e({ amount: 600, category: 'rent', date: at(3) }),
    e({ type: 'income', amount: 1000 }),
  ]
  const s = monthStory(month, [e({ amount: 1000 })], at(1, 0), at(6, 0))
  expect(s).toMatchObject({ income: 1000, spent: 800, change: -20, quietDays: 3, count: 4, spendCount: 3 })
  expect(monthStory([e({ date: at(20) })], [], at(1, 0), at(6, 0)).quietDays).toBe(5)
  expect(s.top).toEqual({ category: 'rent', amount: 600, percent: 75 })
  expect(monthStory([], [], at(1, 0), at(2, 0))).toMatchObject({ spent: 0, change: null, top: null, biggest: null })
})

test('bazar prices: newest first, by unit, whatever the letter case', () => {
  const row = (id, name, unit, qty, amount, date) => ({ id, amount, date, data: { name, unit, qty } })
  const items = priceItems([
    row(1, 'Rice', 'kg', 5, 50000, 1),
    row(2, 'rice ', 'kg', 2, 22000, 9),
    row(3, 'Egg', 'hali', 1, 4800, 5),
    row(4, 'Egg', 'piece', 10, 12500, 5),
  ])
  expect(items.map((x) => [x.key, x.last, x.before])).toEqual([
    ['rice|kg', 11000, 10000],
    ['egg|piece', 1250, null],
    ['egg|hali', 4800, null],
  ])
})

test('clay bank: broken only after it was full once', () => {
  const moves = (...list) => list.map((amount, date) => ({ amount, date }))
  expect(jarState(1000, moves(500, -500, 500, -500))).toMatchObject({ saved: 0, broken: false })
  expect(jarState(1000, moves(500, 600))).toMatchObject({ full: true, broken: false, percent: 110 })
  expect(jarState(1000, moves(500, 600, -1100))).toMatchObject({ full: false, broken: true, percent: 0 })
})

test('one changed name can be a new spelling', () => {
  expect(changedName(['A', 'B'], ['A', 'C'])).toEqual({ from: 'B', to: 'C' })
  for (const after of [['A'], ['A', 'B', 'C'], ['C', 'D'], ['B', 'A']])
    expect(changedName(['A', 'B'], after)).toBeNull()
})

test('gold: 16 ana make a bhori', () => {
  expect([goldValue(1, 8, 20000000), goldValue(0, 16, 20000000), goldValue(2.5, 0, 100)]).toEqual([
    30000000, 20000000, 250,
  ])
})

test('money from abroad is split to the last poisha', () => {
  const parts = remitAmounts(1000001, REMIT_PLAN)
  expect(Object.values(parts).reduce((s, p) => s + p, 0)).toBe(1000001)
  expect(parts.family).toBe(500001)
})

test('every form field and option has a label', () => {
  for (const [kind, { fields }] of Object.entries(RECORD_FORMS)) {
    expect(en.forms[kind].title).toBeTruthy()
    for (const { key, options } of fields) {
      expect(en.forms[kind][key], `${kind}.${key}`).toBeTruthy()
      for (const o of options ?? []) expect(en.forms.options[o], o).toBeTruthy()
    }
  }
})

test('bazar lines', async () => {
  const { bazarLines } = await import('./home')
  expect(bazarLines('ডিম ১ ডজন, চাল ৫ কেজি,তেল\n\nঘি ১,২০০,')).toEqual(['ডিম ১ ডজন', 'চাল ৫ কেজি', 'তেল', 'ঘি ১,২০০'])
  expect(bazarLines('চাল ৫ কেজি,২ ডজন ডিম')).toEqual(['চাল ৫ কেজি', '২ ডজন ডিম'])
})

test('a number in the bazar list is a price only when it is clear', async () => {
  const { parseBazar } = await import('./quick')
  const plain = ['2 packet noodles', 'Coke 250 ml', 'তেল ৫০০ মিলি', 'ধনেপাতা ২ আঁটি', 'Coke 250 ml 2 pcs', '500']
  for (const line of plain) expect(parseBazar(line), line).toEqual({ name: line, amount: 0 })
  expect(parseBazar('ডিম ১ ডজন ১৪৫')).toEqual({ name: 'ডিম', amount: 14500, qty: 1, unit: 'dozen' })
  expect(parseBazar('চাল ৫ কেজি')).toEqual({ name: 'চাল', amount: 0, qty: 5, unit: 'kg' })
  expect(parseBazar('soap 50 tk')).toEqual({ name: 'soap', amount: 5000 })
})
