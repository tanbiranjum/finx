import { asciiDigits } from '@/lib/format'

type Type = 'income' | 'expense'
export type Quick = { amount: number; note: string; type: Type; category: string }

/** Everyday words for each category, in English, Bangla typed in English letters, and Bangla. */
const WORDS: [Type, string, string][] = [
  // Pay for helpers is spending, although "salary" alone is income.
  ['expense', 'other', 'bua buar maid driver darwan kajer বুয়া কাজের ড্রাইভার দারোয়ান'],
  [
    'expense',
    'food',
    'tea cha coffee kofi breakfast nasta lunch dinner khabar biryani biriyani burger pizza snacks biscuit singara restaurant hotel চা কফি নাস্তা নাশতা খাবার বিরিয়ানি বিস্কুট সিঙ্গারা সিঙাড়া বার্গার ভাত দুপুরের রাতের',
  ],
  [
    'expense',
    'groceries',
    'bazar bazaar grocery groceries rice chal dal egg dim fish mach meat mangsho vegetable sobji oil tel onion peyaj milk dudh বাজার চাল ডাল ডিম মাছ মাংস মুরগি সবজি তেল পেঁয়াজ আলু দুধ মুদি',
  ],
  [
    'expense',
    'transport',
    'rickshaw riksha rikshaw bus cng gari uber pathao taxi train metro launch fare vara bhara গাড়ি রিকশা রিক্সা বাস সিএনজি উবার পাঠাও ট্রেন মেট্রো লঞ্চ অটো',
  ],
  ['expense', 'gas', 'petrol octane diesel fuel পেট্রোল অকটেন ডিজেল'],
  ['expense', 'shopping', 'shopping gadget কেনাকাটা শপিং'],
  ['expense', 'clothing', 'shirt pant panjabi saree sari shoes shoe juta clothes kapor জামা কাপড় শার্ট প্যান্ট পাঞ্জাবি শাড়ি জুতা'],
  ['expense', 'bills', 'bill বিল'],
  ['expense', 'rent', 'rent basa বাসা ভাড়া'],
  ['expense', 'utilities', 'electricity gas current wasa titas desco dpdc cylinder বিদ্যুৎ কারেন্ট পানি গ্যাস সিলিন্ডার'],
  ['expense', 'phone', 'recharge flexiload flexi internet wifi mb data রিচার্জ ফ্লেক্সিলোড ইন্টারনেট ওয়াইফাই এমবি'],
  ['expense', 'subscriptions', 'netflix spotify youtube সাবস্ক্রিপশন'],
  ['expense', 'health', 'doctor medicine osudh oshudh hospital ডাক্তার ওষুধ ঔষধ হাসপাতাল'],
  ['expense', 'education', 'school college tuition book books khata coaching স্কুল কলেজ টিউশন বই খাতা কোচিং'],
  ['expense', 'travel', 'tour travel ticket ট্যুর ভ্রমণ টিকিট'],
  ['expense', 'fun', 'movie cinema game সিনেমা মুভি গেম'],
  ['expense', 'family', 'ma baba family মা বাবা পরিবার'],
  ['expense', 'savings', 'dps samity kisti সমিতি কিস্তি ডিপিএস সঞ্চয়'],
  ['expense', 'fees', 'fee fees charge ফি চার্জ'],
  ['income', 'salary', 'salary beton বেতন'],
  ['income', 'bonus', 'bonus বোনাস'],
  ['income', 'freelance', 'freelance ফ্রিল্যান্স'],
  ['income', 'refund', 'refund রিফান্ড'],
  ['income', 'remittance', 'remittance রেমিট্যান্স প্রবাসী'],
  ['income', 'pension', 'pension পেনশন'],
  ['income', 'other', 'received got pelam peyechi pailam paisi paichi income পেলাম পেয়েছি পাইলাম পাইছি পাইসি আয়'],
]
const nfc = (s: string) => s.normalize('NFC').toLowerCase()
const WORD_MAP = new Map(
  WORDS.flatMap(([type, category, words]) => words.split(' ').map((w) => [nfc(w), { type, category }] as const)),
)
// "রিকশায়" is "রিকশা" with an ending. Only known endings count, so "চাচা" is not "চা".
const ENDINGS = ['র', 'ের', 'য়ের', 'য়', 'ে', 'তে', 'টা', 'টি', 'ও', 'গুলো'].map(nfc)

// After a two-letter word most endings make another word: "চার" is four, "মাটি" is soil.
const SHORT_WORD_ENDING = nfc('য়ের')

const UNITS: [RegExp, number][] = [
  [/^(k|hajar|hazar|হাজার)$/i, 1e3],
  [/^(শ|শো|শত|sho|shoto)$/i, 100],
  [/^(lakhs?|lacs?|লাখ|লক্ষ)$/i, 1e5],
  [/^(crores?|koti|কোটি)$/i, 1e7],
]
// ponytail: explicit letter ranges, because \p{L} is not safe to assume on Hermes.
const NUMBER =
  /(৳|\btk\.?|টাকা)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(k|hajar|hazar|sho|shoto|lakhs?|lacs?|crores?|koti|হাজার|শো|শত|শ|লাখ|লক্ষ|কোটি)(?![a-z\u0980-\u09ff]))?(?:\s*(৳|\/[-=]|tk\b\.?|taka\b|টাকা(?:র|\u09af\u09bc)?))?/gi
const NOT_MONEY =
  /^(?:[a-z\d]|\s*(?:kgs?|gm|grams?|litres?|liters?|pcs|pieces?|dozen|hali|ta|ti|tay|jon|cups?|packets?|plates?|pm|tarikhe?|ghonta|hours?|minutes?|km|number|কেজি|গ্রাম|লিটার|টা|টি|টা\u09af\u09bc|টার|পিস|ডজন|হালি|জন|কাপ|প্যাকেট|প্লেট|তারিখে?|ঘণ্টা|মিনিট|নম্বর)(?![a-z\u0980-\u09ff]))/i

type Found = { start: number; end: number; value: number; unit: number; money: boolean }

/** Every number that could be an amount. Weights, counts and phone numbers are left out. */
function amountsIn(text: string): Found[] {
  const found: Found[] = []
  for (const m of text.matchAll(NUMBER)) {
    const start = m.index
    const end = start + m[0].length
    if (/^(?:0|880)\d{9,}$/.test(m[2]) || NOT_MONEY.test(text.slice(end))) continue
    const unit = UNITS.find(([re]) => re.test(m[3] ?? ''))?.[1] ?? 1
    const value = Number(m[2].replace(/,/g, '')) * unit
    const money = Boolean(m[1] || m[4])
    const last = found.at(-1)
    const touches = last && !last.money && !text.slice(last.end, start).trim() && !m[1]
    // "1 hajar 500" is one amount, and so is "1 000".
    if (last && touches && last.unit > 1 && value < last.unit) {
      Object.assign(last, { end, value: last.value + value, unit, money })
    } else if (last && touches && last.unit === 1 && m[2] === '000') {
      Object.assign(last, { end, value: last.value * 1000 * unit, unit, money })
    } else found.push({ start, end, value, unit, money })
  }
  return found
}

function lookUp(word: string) {
  const found = WORD_MAP.get(word) ?? WORD_MAP.get(word.replace(/s$/, ''))
  if (found) return found
  for (const ending of ENDINGS) {
    const stem = word.slice(0, -ending.length)
    if (word.endsWith(ending) && (stem.length > 2 || ending === SHORT_WORD_ENDING) && WORD_MAP.has(stem))
      return WORD_MAP.get(stem)
  }
}

const wordsOf = (text: string) => nfc(text).split(/[\s,.;:!?()/।-]+/)

/** The category a text stands for, or null. The first known word decides, unless money was received. */
export function guessCategory(text: string): { type: Type; category: string } | null {
  const found = wordsOf(text).flatMap((w) => lookUp(w) ?? [])
  const received = found.find((c) => c.type === 'income' && c.category === 'other')
  if (received) return found.find((c) => c.type === 'income' && c.category !== 'other') ?? received
  return found[0] ?? null
}

/** Whether `name` is in `text` as whole words, so "Tea" is not found in "steak". */
export function hasWords(text: string, name: string): boolean {
  const joined = (s: string) => ` ${wordsOf(s).filter(Boolean).join(' ')} `
  return joined(name).trim() !== '' && joined(text).includes(joined(name))
}

/** The number in a search that is only a number, such as "৳১৮০" or "1,200 tk". Otherwise null. */
export function searchedAmount(query: string): string | null {
  const m = asciiDigits(query.trim()).match(/^(?:৳|tk\.?|taka|টাকা)?\s*(\d[\d,]*(?:\.\d{0,2})?)\s*(?:৳|tk\.?|taka|টাকা)?$/i)
  return m ? m[1].replace(/,/g, '') : null
}

/**
 * Read a line such as "cha 20" or "চা ২০". The number next to "tk" is the amount,
 * otherwise the last number is, so "2 cha 40" is 40 taka.
 */
/** A money sign or word next to a number. "500tk" and "500/-" count, "catkin 5" does not. */
export const hasMoneyWord = (text: string) => /৳|টাকা|\d\/[-=]|(?:^|[^a-z])(?:tk|taka)(?![a-z])/i.test(asciiDigits(text))

/** With `plain`, a number is not money: the words are kept and the amount stays empty. */
export function parseQuick(input: string, plain = false): Quick {
  const numbers = amountsIn(asciiDigits(input))
  const m = plain ? undefined : (numbers.find((n) => n.money) ?? numbers.at(-1))
  // Cut from the original, so other digits keep the script the person typed.
  const rest = m ? `${input.slice(0, m.start)} ${input.slice(m.end)}` : input
  const note = rest
    .replace(/\s+/g, ' ')
    .replace(/[\s=:-]+$/, '')
    .trim()
  const guess = guessCategory(note) ?? { type: 'expense', category: 'other' }
  return { amount: m ? Math.round(m.value * 100) : 0, note, ...guess }
}

/** Between two things: a new line, "ar", or a comma. The comma inside 1,200 stays. */
const BETWEEN = /[\n;।]|,(?!(?:\d\d,)*\d{3}(?!\d))|(?<!\d),|(?<=\d[^\n,;।]*)\s+(?:ar|and|আর|এবং)\s+/i
const setOf = (words: string) => new Set(nfc(words).split(' '))
const NO = setOf('na nah nai nei no none nope nothing not hoyni hoini hoy ni না নাই নেই নি হয়নি')
/** Words that may stand around a "no", as in "kono khoroch hoyni". */
const AROUND_NO = setOf(
  'aj ajke ar kichu kichui kono khoroch khoros i did spend spent anything today আজ আজকে আর কিছু কিছুই কোনো কোন খরচ হয়',
)

// ponytail: word lists, not real language. A new unclear word costs one wrong entry, which the answer shows.
/** A plan, a loan, or money that only changed place: not spent today. */
const NOT_SPENT = setOf(
  'dhar udhar karz loan ferot atm cashout tullam joma dibo debo dite hobe lagbe pabo pabe per proti ধার উধার কর্জ লোন ঋণ ফেরত এটিএম ক্যাশআউট তুললাম জমা দিব দিবো দেব দেবো দিতে হবে লাগবে পাব পাবো পাবে প্রতি',
)
/** Someone gave, or it came from someone. That is income, unless it is a shop. */
const FROM = setOf(
  'dil dilo dise diyeche pathalo pathaise pathaiche pathiyeche theke দিল দিলো দিয়েছে দিছে দিসে পাঠালো পাঠাইছে পাঠাইসে পাঠিয়েছে থেকে',
)
const RECEIVED = setOf(WORDS.at(-1)?.[2] ?? '')
const MY = setOf('amar masher ei আমার মাসের এই')
const TOTAL = setOf('mot total shob sob মোট সর্বমোট সব')
const LETTER = /[a-z\u0980-\u09ff]/i
const EACH = /\d\s*(?:৳|\/[-=]|tk\.?|taka|টাকা)?\s*(?:kore|each|করে)(?![a-z\u0980-\u09ff])/i
/** "cha 20,100 rickshaw" is 20 and 100, or 20,100. Only the thousands in "1,20,000 pelam" are sure. */
const TWO_OR_ONE = /[a-z\u0980-\u09ff]\s*৳?\s*\d{1,3}(?:,\d\d)*,(?!000)\d{3}\s*(?!tk|taka|টাকা)[a-z\u0980-\u09ff]/i

const has = (text: string, set: Set<string>) => wordsOf(text).some((w) => set.has(w))

/** Whether these words can be saved without a person looking at it first. */
function isClear(text: string): boolean {
  if (EACH.test(text) || TWO_OR_ONE.test(text) || has(text, NOT_SPENT)) return false
  return !has(text, FROM) || has(text, RECEIVED)
}

/** "beton 30000" is my salary. With other words, "Karim er beton 3000", it may be one I paid. */
function isMine({ type, note }: Quick): boolean {
  if (type === 'expense' || has(note, RECEIVED)) return true
  return wordsOf(note).every((w) => !w || MY.has(w) || lookUp(w)?.type === 'income')
}

/** "cha 20 rickshaw 60" as two parts, when each has its own known words. Otherwise null. */
function byKnownWords(text: string, found: Found[]): string[] | null {
  const parts = found.map((m, i) => text.slice(found[i - 1]?.end ?? 0, m.end).trim())
  const tail = text.slice(found.at(-1)?.end).trim()
  const allMoney = found.every((m) => m.money)
  return !tail && parts.every((p) => allMoney || guessCategory(parseQuick(p).note)) ? parts : null
}

/**
 * Everything in a reply such as "cha 20, rickshaw 60". A part where it is not clear which number is the money
 * is never guessed: it comes back in `rest`, as typed.
 */
export function parseMany(input: string): { entries: Quick[]; rest: string[] } {
  const entries: Quick[] = []
  const rest: string[] = []
  // Digits are one character in both scripts, so places in the plain text fit the typed one.
  const plain = asciiDigits(input.normalize('NFC'))
  const words = wordsOf(plain).filter(Boolean)
  if (words.every((w) => NO.has(w) || AROUND_NO.has(w)) && (!words.length || has(plain, NO))) return { entries, rest }
  const totals: string[] = []
  for (const part of plain.split(BETWEEN)) {
    const text = part.trim()
    if (!text) continue
    const found = amountsIn(text)
    // "2 cha 40": a number in front is how many.
    const counted =
      found.length === 2 &&
      found[0].start === 0 &&
      found[1].end === text.length &&
      LETTER.test(text.slice(found[0].end, found[1].start))
    const parts = found.length > 1 && !counted ? byKnownWords(text, found) : null
    const read = (parts ?? (found.length === 1 || counted ? [text] : [])).map((p) => parseQuick(p))
    if (!read.length || !isClear(text) || !read.every(isMine)) rest.push(text)
    else if (has(text, TOTAL)) totals.push(text)
    else entries.push(...read)
  }
  // "cha 20, bus 30, mot 50": the total is already counted. Alone it is the entry.
  if (entries.length || totals.length > 1) rest.push(...totals)
  else entries.push(...totals.map((p) => parseQuick(p)))
  // "0 taka" is not an entry.
  return { entries: entries.filter((e) => e.amount > 0), rest }
}

const PRICE_UNITS: [RegExp, string][] = [
  [/^(kgs?|kilo|কেজি|কিলো)$/i, 'kg'],
  [/^(lit(?:re|er)s?|লিটার)$/i, 'litre'],
  [/^(pcs|pieces?|পিস|টা|টি)$/i, 'piece'],
  [/^(hali|হালি)$/i, 'hali'],
  [/^(dozen|ডজন)$/i, 'dozen'],
]

/** Read "চাল ৫ কেজি ৪০০" as something bought: the item, how much of it, and the money. */
export function parsePrice(input: string): { name: string; amount: number; qty?: string; unit?: string } {
  const { amount, note } = parseQuick(input)
  for (const m of asciiDigits(note).matchAll(/(\d+(?:[.,]\d+)?)\s*([a-z\u0980-\u09ff]+)/gi)) {
    const unit = PRICE_UNITS.find(([re]) => re.test(m[2]))?.[1]
    if (!unit) continue
    const name = `${note.slice(0, m.index)} ${note.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim()
    return { name, amount, qty: m[1], unit }
  }
  return { name: note, amount }
}

/**
 * One line of the bazar list. A number is a price only next to "tk", or at the end after an amount
 * ("egg 1 dozen 145"). Otherwise the line stays as typed: "2 packet noodles" does not cost ৳2.
 */
export function parseBazar(line: string): { name: string; amount: number; qty?: number; unit?: string } {
  const { name, amount, qty, unit } = parsePrice(line)
  const priced = hasMoneyWord(line) || (unit && /\d$/.test(asciiDigits(line.trim())))
  if (!name || (amount && !priced)) return { name: line.trim(), amount: 0 }
  return { name, amount, ...(qty && unit && { qty: Number(asciiDigits(qty).replace(',', '.')), unit }) }
}

type Row = {
  walletId: number
  type: Type
  amount: number
  category: string
  note: string | null
  smsBody?: string | null
}

/**
 * Entries typed at least three times, most used first. Ones FinX adds by itself, from
 * a repeating rule or an SMS, are left out so a tap cannot count the money twice.
 */
export function frequentEntries<T extends Row>(rows: T[], repeating: Row[], limit = 4): T[] {
  const sign = (r: Row) => [r.walletId, r.type, r.amount, r.category, nfc(r.note?.trim() ?? '')].join('|')
  const skip = new Set(repeating.map(sign))
  const seen = new Map<string, { row: T; count: number }>()
  for (const row of rows) {
    const key = sign(row)
    if (row.smsBody || skip.has(key)) continue
    const s = seen.get(key)
    if (s) s.count++
    else seen.set(key, { row, count: 1 })
  }
  return [...seen.values()]
    .filter((s) => s.count >= 3)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((s) => s.row)
}
