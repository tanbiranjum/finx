import { describe, expect, mock, test } from 'bun:test'

mock.module('react-native', () => ({ Platform: { select: (o) => o.default ?? o.web } }))

const { balanceGap, budgetLevel, feesIn, meterEnds, parseBudgets, safeToday, upcoming } = await import('./budget')
const { bounds, periodLabel, shiftAnchor } = await import('./date-range')
const { parseBkashSms, parseStanChartSms } = await import('./sms-parser')

const at = (y, m, d, h = 0) => new Date(y, m - 1, d, h).getTime()
const rule = (o) => ({
  type: 'expense',
  amount: 100,
  frequency: 'monthly',
  interval: 1,
  dayOfMonth: 25,
  active: 1,
  ...o,
})
const now = at(2026, 12, 22, 15)
const spend = (amount, date) => ({ type: 'expense', amount, date })

describe('safe to spend today', () => {
  test('shares what is left over the days left', () => {
    const entries = [
      spend(4000, at(2026, 12, 3)),
      spend(9999, at(2026, 11, 30)),
      { ...spend(5000, now), type: 'income' },
    ]
    // 10000 - 4000 spent - 1000 bill = 5000 over 10 days
    expect(safeToday(10000, entries, [rule({ amount: 1000, nextRun: at(2026, 12, 25) })], now)).toEqual({
      today: 500,
      spent: 4000,
      bills: 1000,
      daysLeft: 10,
    })
  })
  test('spending today lowers it one for one, and can go below zero', () => {
    expect(safeToday(10000, [spend(300, now)], [], now).today).toBe(700)
    expect(safeToday(10000, [spend(1300, now)], [], now).today).toBe(-300)
  })
  test('rent day does not look like overspending', () => {
    const before = safeToday(10000, [], [rule({ amount: 5000, nextRun: at(2026, 12, 22) })], now).today
    const next = (amount) => rule({ amount, nextRun: at(2027, 1, 22), lastPostedAt: now })
    expect(before).toBe(500)
    expect(safeToday(10000, [spend(5000, at(2026, 12, 22))], [next(5000)], now).today).toBe(500)
    // the rule was deleted, or changed, after it posted
    expect(safeToday(10000, [spend(5000, at(2026, 12, 22))], [], now).today).toBe(500)
    expect(safeToday(10000, [spend(5000, at(2026, 12, 22)), spend(100, now)], [next(9000)], now).today).toBe(400)
    // posted today for an earlier day
    expect(safeToday(10000, [spend(5000, at(2026, 12, 20)), spend(100, now)], [next(5000)], now).today).toBe(400)
  })
  test('last day of the month', () => expect(safeToday(900, [], [], at(2026, 12, 31, 23)).daysLeft).toBe(1))
})

test('upcoming bills: every time, in order, not after they end or while paused', () => {
  const until = at(2027, 1, 1)
  const weekly = rule({ frequency: 'weekly', weekday: 2, nextRun: at(2026, 12, 22) })
  const list = upcoming(
    [rule({ nextRun: at(2026, 12, 25) }), weekly, rule({ nextRun: at(2026, 12, 24), active: 0 })],
    until,
  )
  expect(list.map((x) => new Date(x.date).getDate())).toEqual([22, 25, 29])
  expect(upcoming([{ ...weekly, endDate: at(2026, 12, 23) }], until)).toHaveLength(1)
})

test('fees: inside entries, and entries that are a fee', () => {
  const e = (o) => ({ type: 'expense', category: 'other', amount: 100, fee: null, ...o })
  expect(feesIn([e({ fee: 7 }), e({ category: 'fees', amount: 5 }), e({}), e({ type: 'income', fee: 9 })])).toBe(12)
})

test('electricity: earlier recharges give the use per day', () => {
  const r = (amount, d) => ({ amount, date: at(2026, 12, d) })
  expect(meterEnds([r(500, 1)])).toBeNull()
  expect(meterEnds([r(500, 1), r(500, 1)])).toBeNull()
  // 1000 used in 10 days, so 500 lasts 5 days
  expect(meterEnds([r(500, 11), r(1000, 1)])).toBe(at(2026, 12, 16))
  expect(meterEnds([r(250, 11), r(250, 11), r(1000, 1)])).toBe(at(2026, 12, 16))
})

test('balance gap', () => {
  expect(balanceGap({ balance: 1000, smsBalance: null })).toBe(0)
  expect(balanceGap({ balance: 1050, smsBalance: 1000 })).toBe(0)
  expect(balanceGap({ balance: 36000, smsBalance: 1000 })).toBe(-35000)
})

describe('fiscal year', () => {
  const span = (y, m, d) => {
    const { start, end } = bounds('fiscal', new Date(y, m - 1, d))
    return [start, end]
  }
  test.each([
    [[2026, 12, 22], at(2026, 7, 1), at(2027, 7, 1)],
    [[2027, 6, 30], at(2026, 7, 1), at(2027, 7, 1)],
    [[2027, 7, 1], at(2027, 7, 1), at(2028, 4, 1)],
    [[2028, 3, 31], at(2027, 7, 1), at(2028, 4, 1)],
    [[2028, 4, 1], at(2028, 4, 1), at(2029, 4, 1)],
    [[2029, 3, 31], at(2028, 4, 1), at(2029, 4, 1)],
    [[2029, 4, 1], at(2029, 4, 1), at(2030, 4, 1)],
  ])('%p', (day, start, end) => expect(span(...day)).toEqual([start, end]))
  test('steps through every year and back', () => {
    let d = new Date(2026, 11, 22)
    const names = []
    for (let i = 0; i < 4; i++) {
      names.push(periodLabel('fiscal', d, 'en'))
      d = shiftAnchor('fiscal', d, 1)
    }
    expect(names).toEqual(['2026–27', '2027–28', '2028–29', '2029–30'])
    for (let i = 0; i < 4; i++) d = shiftAnchor('fiscal', d, -1)
    expect(periodLabel('fiscal', d, 'bn')).toBe('২০২৬–২৭')
  })
})

test('SMS: fee and balance', () => {
  const out = 'Cash Out Tk 2,500.00 to 01700000000 successful. Fee Tk 46.25. Balance Tk 100.00. TrxID X'
  expect(parseBkashSms(out)).toMatchObject({ amount: 250000, fee: 4625, balance: 10000 })
  expect(parseBkashSms('Payment of Tk 20 to X. Fee Tk 0.00. Balance Tk 1').fee).toBeUndefined()
  const card =
    'BDT 1485.00 transaction was made on card ending 2054 at BEST BUY on 1 Jan. Available credit: BDT 61262.16'
  expect(parseStanChartSms(card).balance).toBeUndefined()
  const acc = 'BDT 33,000.00 was deposited to Acc. ending xxx3901. Available balance is now BDT 39,181.30'
  expect(parseStanChartSms(acc).balance).toBe(3918130)
})

describe('category budgets', () => {
  test('levels', () => {
    expect([0, 7999, 8000, 10000, 10001].map((spent) => budgetLevel(spent, 10000))).toEqual([0, 0, 80, 80, 100])
  })
  test('a broken or missing setting is no budget', () => {
    for (const bad of [null, undefined, '', 'x', 'null', '[]', '{"food":0,"rent":"a"}'])
      expect(parseBudgets(bad)).toEqual({})
    expect(parseBudgets('{"food":500}')).toEqual({ food: 500 })
  })
})
