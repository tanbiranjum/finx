import { describe, expect, mock, test } from 'bun:test'

mock.module('react-native', () => ({ Platform: { select: (o) => o.default ?? o.web } }))

const { banglaYear, khataSeason, mobileNumber, nextDue, reminderText } = await import('./khata')
const { learnFormat, numbersIn, parseWithFormat } = await import('./sms-format')
const { senderId, taughtSender } = await import('./banks')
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

test('every form field and option has a label', () => {
  for (const [kind, { fields }] of Object.entries(RECORD_FORMS)) {
    expect(en.forms[kind].title).toBeTruthy()
    for (const { key, options } of fields) {
      expect(en.forms[kind][key], `${kind}.${key}`).toBeTruthy()
      for (const o of options ?? []) expect(en.forms.options[o], o).toBeTruthy()
    }
  }
})
