import { describe, expect, mock, test } from 'bun:test'

mock.module('react-native', () => ({ Platform: { select: (o) => o.default ?? o.web } }))

const { formatDate, formatMoney, hiddenMoney, localDigits, parseMoney } = await import('./format')
const { dayLabel, periodLabel } = await import('./date-range')
const { scheduleLabel } = await import('./recurrence')
const { contrast, readableOn } = await import('./color')
const { Colors } = await import('../constants/theme')
const { WALLET_COLORS, EXPENSE_CATEGORIES, INCOME_CATEGORIES } = await import('./categories')
const { en } = await import('../i18n/en')
const { bn } = await import('../i18n/bn')

const { walletIcon, walletKind } = await import('./wallet-kind')
const { reportHtml } = await import('./report')
const { shortMoney } = await import('./format')

test('wallet kind is guessed from the name and SMS, and the choice wins', () => {
  const kind = (name, more) => walletKind({ name, icon: 'wallet', smsSender: null, ...more })
  for (const name of ['bKash', 'বিকাশ', 'Nagad', 'রকেট', 'উপায়']) expect(kind(name), name).toBe('mobile')
  for (const name of ['City Bank', 'ব্যাংক এশিয়া', 'Visa card']) expect(kind(name), name).toBe('bank')
  for (const name of ['Cash', 'নগদ টাকা', 'নগদ', 'Pocket']) expect(kind(name), name).toBe('cash')
  expect(kind('Amar', { smsSender: 'bkash' })).toBe('mobile')
  expect(kind('Amar', { smsSender: 'own:NAGAD' })).toBe('mobile')
  expect(kind('Amar', { smsSender: 'citybank' })).toBe('bank')
  expect(kind('Amar', { icon: 'bank' })).toBe('bank')
  expect(kind('bKash', { kind: 'cash' })).toBe('cash')
})

test('a note cannot put its own code into the PDF page', () => {
  const html = reportHtml({
    title: 'T',
    period: 'P',
    tables: [{ rows: [['<img src=x onerror=1>', '৳5 & "up"']] }, { title: 'Empty', rows: [] }],
  })
  expect(html).not.toContain('<img')
  expect(html).toContain('&lt;img src=x onerror=1&gt;')
  expect(html).toContain('৳5 &amp; &quot;up&quot;')
  expect(html).not.toContain('Empty')
})

test('short money', () => {
  expect(['৳1,200.00', '৳১,২০০.০০', '৳5.50'].map(shortMoney)).toEqual(['৳1,200', '৳১,২০০', '৳5.50'])
})

describe('money', () => {
  test.each([
    [12456000, 'BDT', '৳1,24,560.00', '৳১,২৪,৫৬০.০০'],
    [12456000, 'USD', '$124,560.00', '$১২৪,৫৬০.০০'],
    [12456000, 'INR', '₹1,24,560.00', '₹১,২৪,৫৬০.০০'],
    [12456000, 'PKR', '₨1,24,560.00', '₨১,২৪,৫৬০.০০'],
    [0, 'BDT', '৳0.00', '৳০.০০'],
    [5, 'BDT', '৳0.05', '৳০.০৫'],
    [99999, 'BDT', '৳999.99', '৳৯৯৯.৯৯'],
    [100000, 'BDT', '৳1,000.00', '৳১,০০০.০০'],
    [-250050, 'BDT', '−৳2,500.50', '−৳২,৫০০.৫০'],
    [123456789012, 'BDT', '৳1,23,45,67,890.12', '৳১,২৩,৪৫,৬৭,৮৯০.১২'],
    [123456789012, 'USD', '$1,234,567,890.12', '$১,২৩৪,৫৬৭,৮৯০.১২'],
    [100, 'AED', 'AED 1.00', 'AED ১.০০'],
  ])('%d %s', (minor, currency, english, bangla) => {
    expect(formatMoney(minor, currency, 'en')).toBe(english)
    expect(formatMoney(minor, currency, 'bn')).toBe(bangla)
    expect(parseMoney(bangla)).toBe(Math.abs(minor))
  })

  test('typing Bangla digits works', () => {
    expect(parseMoney('২০')).toBe(2000)
    expect(parseMoney('১,২৩৪.৫৬')).toBe(123456)
    expect(parseMoney('1২.৫')).toBe(1250)
    expect(parseMoney('')).toBe(0)
  })

  test('hidden amounts show no digits', () => {
    expect(hiddenMoney('BDT')).toBe('৳••••')
  })
})

describe('dates', () => {
  const day = new Date(2026, 11, 22).getTime()
  test('both languages', () => {
    expect(formatDate(day, 'en')).toBe('22 Dec 2026')
    expect(formatDate(day, 'bn')).toBe('২২ ডিসেম্বর ২০২৬')
    expect(dayLabel(day, day, 'bn')).toBe('আজ')
    expect(dayLabel(day, day + 9 * 86400000, 'en')).toBe('Tuesday, 22 Dec')
    expect(dayLabel(day, day + 9 * 86400000, 'bn')).toBe('মঙ্গলবার, ২২ ডিসে')
    expect(periodLabel('week', new Date(day), 'en')).toBe('21 Dec – 27 Dec')
    expect(periodLabel('month', new Date(day), 'bn')).toBe('ডিসে ২০২৬')
    expect(scheduleLabel('monthly', 1, { dayOfMonth: 15 }, 'en')).toBe('Monthly · day 15')
    expect(scheduleLabel('weekly', 2, { weekday: 0 }, 'bn')).toBe('২ সপ্তাহ পরপর · রবি')
    expect(scheduleLabel('yearly', 1, { dayOfMonth: 16, month: 11 }, 'bn')).toBe('প্রতি বছর · ১৬ ডিসেম্বর')
  })
})

describe('text files', () => {
  // The type check catches missing keys; this catches empty text and short lists.
  const walk = (a, b, path = '') => {
    for (const key of Object.keys(a)) {
      const at = `${path}.${key}`
      if (typeof a[key] === 'object') {
        expect(Object.keys(b[key]), at).toEqual(Object.keys(a[key]))
        walk(a[key], b[key], at)
      } else if (typeof a[key] === 'string') {
        expect(b[key].trim(), at).not.toBe('')
        expect(b[key], `${at} has English digits`).not.toMatch(/[0-9]/)
      }
    }
  }
  test('Bangla matches English', () => walk(en, bn))
  test('every category has a name', () => {
    for (const c of [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]) expect(en.categories[c.key]).toBeTruthy()
  })
  test('digits', () => expect(localDigits('1.2.0', 'bn')).toBe('১.২.০'))
})

describe('text contrast is at least 4.5', () => {
  const pairs = [
    ...['background', 'backgroundElement', 'backgroundSelected'].flatMap((bg) => [
      ['text', bg],
      ['textSecondary', bg],
    ]),
    ...['background', 'backgroundElement'].flatMap((bg) => [
      ['accent', bg],
      ['income', bg],
      ['expense', bg],
    ]),
    ['onAccent', 'accent'],
    ['onAccent', 'income'],
    ['onAccent', 'expense'],
    ['heroText', 'hero'],
    ['heroAccent', 'hero'],
  ]
  for (const [look, modes] of Object.entries(Colors)) {
    for (const [mode, c] of Object.entries(modes)) {
      test(`${look} ${mode}`, () => {
        for (const [fg, bg] of pairs) expect(contrast(c[fg], c[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
      })
    }
  }
  // Icons need 3 to 1. Their box is 15% of the same color.
  test('Home button icons', () => {
    const mix = (fg, bg, part) =>
      `#${[1, 3, 5]
        .map((i) =>
          Math.round(
            Number.parseInt(fg.slice(i, i + 2), 16) * part + Number.parseInt(bg.slice(i, i + 2), 16) * (1 - part),
          ),
        )
        .map((n) => n.toString(16).padStart(2, '0'))
        .join('')}`
    for (const modes of Object.values(Colors))
      for (const c of Object.values(modes)) {
        for (const tint of ['red', 'green', 'blue', 'teal', 'orange', 'violet', 'pink', 'grey'])
          expect(contrast(c[tint], mix(c[tint], c.background, 0.15)), tint).toBeGreaterThanOrEqual(3)
        for (const type of ['income', 'expense'])
          expect(contrast(c.text, mix(c[type], c.background, 0.14)), type).toBeGreaterThanOrEqual(4.5)
        expect(contrast(c.warning, c.backgroundElement)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(c.heroAccent, mix('#ffffff', c.hero, 0.12))).toBeGreaterThanOrEqual(4.5)
      }
  })
  test('wallet cards', () => {
    for (const bg of [...WALLET_COLORS, '#777777', '#808080']) {
      expect(contrast(readableOn(bg), bg), bg).toBeGreaterThanOrEqual(4.5)
    }
  })
})

test('a wallet with the default icon shows its kind, a chosen icon stays', () => {
  const icon = (name, icon = 'wallet') => walletIcon({ name, icon, smsSender: null })
  expect([icon('Cash'), icon('City Bank'), icon('bKash')]).toEqual(['cash', 'bank', 'cellphone'])
  expect(icon('bKash', 'safe')).toBe('safe')
})
