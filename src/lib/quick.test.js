import { describe, expect, mock, test } from 'bun:test'

mock.module('react-native', () => ({ Platform: { select: (o) => o.default ?? o.web } }))

const { frequentEntries, guessCategory, hasWords, parsePrice, parseQuick, searchedAmount } = await import('./quick')
const { banglaNumber, takaInWords } = await import('./words')
const { parseBkashSms, parseCityBankSms, parseStanChartSms } = await import('./sms-parser')

test.each([
  ['চাল ৫ কেজি ৪০০', { name: 'চাল', amount: 40000, qty: '5', unit: 'kg' }],
  ['2 hali dim 100', { name: 'dim', amount: 10000, qty: '2', unit: 'hali' }],
  ['oil 1.5 litre 270 tk', { name: 'oil', amount: 27000, qty: '1.5', unit: 'litre' }],
  ['onion 60', { name: 'onion', amount: 6000 }],
  ['call the shop', { name: 'call the shop', amount: 0 }],
])('a bazar note: %s', (text, bought) => {
  expect(parsePrice(text)).toEqual(bought)
})

describe('one line entry', () => {
  test.each([
    ['cha 20', 2000, 'cha', 'expense', 'food'],
    ['চা ২০', 2000, 'চা', 'expense', 'food'],
    ['20 চা', 2000, 'চা', 'expense', 'food'],
    ['চাল ৬৫০', 65000, 'চাল', 'expense', 'groceries'],
    ['রিকশায় ৪০ টাকা', 4000, 'রিকশায়', 'expense', 'transport'],
    ['2 cha 40', 4000, '2 cha', 'expense', 'food'],
    ['২টা ডিম ৳30', 3000, '২টা ডিম', 'expense', 'groceries'],
    ['tk 50 bus to 27 number', 5000, 'bus to 27 number', 'expense', 'transport'],
    ['rent 12k', 1200000, 'rent', 'expense', 'rent'],
    ['বেতন ৬৫ হাজার', 6500000, 'বেতন', 'income', 'salary'],
    ['salary 1,20,000', 12000000, 'salary', 'income', 'salary'],
    ['coffee 180.50', 18050, 'coffee', 'expense', 'food'],
    ['চাচা ৫০০', 50000, 'চাচা', 'expense', 'other'],
    ['something', 0, 'something', 'expense', 'other'],
    ['100', 10000, '', 'expense', 'other'],
    ['', 0, '', 'expense', 'other'],
    ['cha 20tk', 2000, 'cha', 'expense', 'food'],
    ['cha 20taka', 2000, 'cha', 'expense', 'food'],
    ['cha 20/-', 2000, 'cha', 'expense', 'food'],
    ['চা ২০ টাকার', 2000, 'চা', 'expense', 'food'],
    ['বাজার ১ হাজার ৫০০ টাকা', 150000, 'বাজার', 'expense', 'groceries'],
    ['বাজার ৫শ', 50000, 'বাজার', 'expense', 'groceries'],
    ['২ লাখ ৫০ হাজার', 25000000, '', 'expense', 'other'],
    ['২ কোটি', 2000000000, '', 'expense', 'other'],
    ['loan 2 lakhs', 20000000, 'loan', 'expense', 'other'],
    ['chal 350 5 kg', 35000, 'chal 5 kg', 'expense', 'groceries'],
    ['chal 5kg 350', 35000, 'chal 5kg', 'expense', 'groceries'],
    ['cha 1 000', 100000, 'cha', 'expense', 'food'],
    ['২ শার্ট ৯০০', 90000, '২ শার্ট', 'expense', 'clothing'],
    ['recharge 50 01712345678', 5000, 'recharge 01712345678', 'expense', 'phone'],
    ['বাবার কাছ থেকে ৫০০০ পেলাম', 500000, 'বাবার কাছ থেকে পেলাম', 'income', 'other'],
    ['বুয়ার বেতন ৩০০০', 300000, 'বুয়ার বেতন', 'expense', 'other'],
    ['মাটি ৫০০', 50000, 'মাটি', 'expense', 'other'],
    ['চার ডিম ৫০', 5000, 'চার ডিম', 'expense', 'groceries'],
    ['মায়ের ৫০০', 50000, 'মায়ের', 'expense', 'family'],
    ['গাড়ি ভাড়া ৫০০', 50000, 'গাড়ি ভাড়া', 'expense', 'transport'],
    ['বাসা ভাড়া ৯০০০', 900000, 'বাসা ভাড়া', 'expense', 'rent'],
    ['gas 1200', 120000, 'gas', 'expense', 'utilities'],
  ])('%s', (text, amount, note, type, category) => {
    expect(parseQuick(text)).toEqual({ amount, note, type, category })
  })
  test('whole words only', () => {
    expect(guessCategory('business card')).toBeNull()
    expect(guessCategory('Rickshaws!')).toEqual({ type: 'expense', category: 'transport' })
  })
})

test('common entries need three uses, and ones FinX repeats are left out', () => {
  const e = (note, amount = 40) => ({ walletId: 1, type: 'expense', amount, category: 'transport', note })
  const list = [
    e('Rickshaw'),
    e('rickshaw '),
    e('Rickshaw'),
    e('Bus'),
    e('Bus'),
    e('Rent', 9),
    e('Rent', 9),
    e('Rent', 9),
  ]
  const sms = { ...e('Mobile Recharge'), smsBody: 'x' }
  expect(frequentEntries([sms, sms, sms], [])).toEqual([])
  expect(frequentEntries(list, [e('Rent', 9)]).map((x) => x.note)).toEqual(['Rickshaw'])
})

describe('Bangla words', () => {
  test('every number up to 99 has its own word', () => {
    expect(new Set(Array.from({ length: 100 }, (_, n) => banglaNumber(n))).size).toBe(100)
    expect(banglaNumber(99)).toBe('নিরানব্বই')
  })
  test.each([
    [12456000, 'এক লাখ চব্বিশ হাজার পাঁচশ ষাট টাকা'],
    [0, 'শূন্য টাকা'],
    [50, 'পঞ্চাশ পয়সা'],
    [10025, 'একশ টাকা পঁচিশ পয়সা'],
    [1000000000, 'এক কোটি টাকা'],
    [123456789000, 'একশ তেইশ কোটি পঁয়তাল্লিশ লাখ সাতষট্টি হাজার আটশ নব্বই টাকা'],
  ])('%d', (minor, words) => expect(takaInWords(minor)).toBe(words))
})

test('search: amounts only when the search is a number, names only as whole words', () => {
  expect(['৳১,২০০', '180 tk', '27', 'bus 27', 'cha 20', '20/-', ''].map(searchedAmount)).toEqual([
    '1200',
    '180',
    '27',
    null,
    null,
    null,
    null,
  ])
  expect([
    hasWords('steak', 'Tea'),
    hasWords('চাল', 'চা'),
    hasWords('Green tea, hot', 'Tea'),
    hasWords('x', ' '),
  ]).toEqual([false, false, true, false])
})

test('shops in SMS', () => {
  expect(parseBkashSms('Payment of Tk 20 to Dr. Rahman Clinic is successful. Fee Tk 0').shop).toBe('DR. RAHMAN CLINIC')
  const pay = 'Payment of Tk 200.00 to Agora Super Shop is successful. Fee Tk 0.00. Balance Tk 713.57. TrxID X'
  expect(parseBkashSms(pay)).toMatchObject({ type: 'expense', amount: 20000, shop: 'AGORA SUPER SHOP' })
  expect(parseBkashSms('Payment of Tk 200.00 to 01712345678. Fee Tk 1.66. Balance Tk 7').shop).toBe('01712345678')
  expect(parseBkashSms('Mobile Recharge of Tk 50 sent. Balance Tk 7').category).toBe('phone')
  expect(parseBkashSms('You have received Tk 303.00 from X. Fee Tk 0.00.').shop).toBeUndefined()
  expect(
    parseStanChartSms(
      'BDT 1485.00 transaction was made on card ending 2054 at BEST BUY on 1 Jan. Available credit: BDT 61.16',
    ).shop,
  ).toBe('BEST BUY')
  expect(parseCityBankSms('CITY\nATM TXN\nTk. 3,015 Withdrawal\nTk. 11,316 Balance').shop).toBeUndefined()
})

test('a trip abroad is spending, not income', () => {
  for (const text of ['bidesh tour 50000', 'বিদেশ ভ্রমণ ৫০০০০']) expect(parseQuick(text).type).not.toBe('income')
})
