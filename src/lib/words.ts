/** Bangla has its own word for every number up to 99. */
const SMALL =
  'শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ এগারো বারো তেরো চৌদ্দ পনেরো ষোলো সতেরো আঠারো উনিশ বিশ একুশ বাইশ তেইশ চব্বিশ পঁচিশ ছাব্বিশ সাতাশ আটাশ ঊনত্রিশ ত্রিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ ঊনচল্লিশ চল্লিশ একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ ঊনপঞ্চাশ পঞ্চাশ একান্ন বাহান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন ঊনষাট ষাট একষট্টি বাষট্টি তেষট্টি চৌষট্টি পঁয়ষট্টি ছেষট্টি সাতষট্টি আটষট্টি ঊনসত্তর সত্তর একাত্তর বাহাত্তর তিয়াত্তর চুয়াত্তর পঁচাত্তর ছিয়াত্তর সাতাত্তর আটাত্তর ঊনআশি আশি একাশি বিরাশি তিরাশি চুরাশি পঁচাশি ছিয়াশি সাতাশি আটাশি ঊননব্বই নব্বই একানব্বই বিরানব্বই তিরানব্বই চুরানব্বই পঁচানব্বই ছিয়ানব্বই সাতানব্বই আটানব্বই নিরানব্বই'.split(
    ' ',
  )

/** A whole number in Bangla words: 124560 is "এক লাখ চব্বিশ হাজার পাঁচশ ষাট". */
export function banglaNumber(n: number): string {
  if (n < 100) return SMALL[n]
  const parts: string[] = []
  let rest = n
  for (const [size, name] of [
    [1e7, ' কোটি'],
    [1e5, ' লাখ'],
    [1e3, ' হাজার'],
    [100, 'শ'],
  ] as const) {
    const count = Math.floor(rest / size)
    if (count) parts.push(banglaNumber(count) + name)
    rest %= size
  }
  if (rest) parts.push(SMALL[rest])
  return parts.join(' ')
}

/** Minor units as taka and poisha in words, for cheques and receipts. */
export function takaInWords(minor: number): string {
  const taka = Math.floor(minor / 100)
  const poisha = minor % 100
  const parts = taka || !poisha ? [`${banglaNumber(taka)} টাকা`] : []
  if (poisha) parts.push(`${banglaNumber(poisha)} পয়সা`)
  return parts.join(' ')
}
