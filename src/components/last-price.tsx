import { Hint } from '@/components/ui/kit'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { type Purchase, priceItems } from '@/lib/home'

/** While writing a price: what this item cost last time. */
export function LastPrice({ name, skip }: { name: string; skip?: number }) {
  const t = useT()
  const f = useFormat()
  const { rows } = useRecords<Purchase>('price')
  const typed = name.trim().toLowerCase().normalize('NFC')
  if (!typed) return null
  const options: Record<string, string> = t.forms.options
  return priceItems(rows.filter((r) => r.id !== skip))
    .filter((item) => item.key.startsWith(`${typed}|`))
    .map((item) => <Hint key={item.key}>{t.price.last(f.money(item.last), options[item.rows[0].data.unit])}</Hint>)
}
