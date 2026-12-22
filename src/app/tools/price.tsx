import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'

import { EmptyState } from '@/components/empty-state'
import { Card, Field, Hero, Hint, Label, Page, Row } from '@/components/ui/kit'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { type Purchase, priceItems, unitPrice } from '@/lib/home'

/** What rice, onion or eggs cost last time. */
export default function PriceScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const { item: open } = useLocalSearchParams<{ item?: string }>()
  const { rows, ready } = useRecords<Purchase>('price')
  const [query, setQuery] = useState('')
  const units: Record<string, string> = t.forms.options
  const items = priceItems(rows)
  const add = (preset?: Partial<Purchase>) =>
    router.push(`/modals/record-form?kind=price&preset=${encodeURIComponent(JSON.stringify(preset ?? {}))}`)
  const change = (last: number, before: number | null) =>
    before === null || before === last
      ? undefined
      : last > before
        ? t.price.up(f.money(last - before))
        : t.price.down(f.money(before - last))

  const item = items.find((x) => x.key === open)
  // The item was renamed or its last price deleted, so this page has nothing to show.
  const gone = open !== undefined && ready && !item
  useEffect(() => {
    if (gone) router.back()
  }, [gone, router])
  if (item) {
    const { name, unit } = item.rows[0].data
    const moved = change(item.last, item.before)
    return (
      <Page title={name} action={{ label: t.forms.price.title, onPress: () => add({ name, unit }) }}>
        <Hero label={t.price.lastLabel(units[unit])} value={f.money(item.last)} />
        {moved ? <Hint>{moved}</Hint> : null}
        <Label>{t.price.history}</Label>
        <Card>
          {item.rows.map((r) => (
            <Row
              key={r.id}
              title={f.date(r.date)}
              subtitle={t.price.bought(f.digits(r.data.qty), units[unit], f.money(r.amount))}
              value={f.money(unitPrice(r.amount, r.data.qty))}
              onPress={() => router.push(`/modals/record-form?kind=price&id=${r.id}`)}
            />
          ))}
        </Card>
      </Page>
    )
  }

  if (ready && !rows.length)
    return (
      <Page title={t.tools.items.price.name}>
        <EmptyState
          icon="basket"
          title={t.price.emptyTitle}
          message={t.price.emptyMessage}
          actionLabel={t.forms.price.title}
          onAction={() => add()}
        />
      </Page>
    )

  const q = query.trim().toLowerCase().normalize('NFC')
  const shown = items.filter((x) => x.rows[0].data.name.toLowerCase().normalize('NFC').includes(q))
  return (
    <Page title={t.tools.items.price.name} action={{ label: t.forms.price.title, onPress: () => add() }}>
      <Field label={t.price.search} value={query} onChangeText={setQuery} />
      {shown.length ? (
        <Card>
          {shown.map((x) => (
            <Row
              key={x.key}
              icon="basket"
              title={x.rows[0].data.name}
              subtitle={[change(x.last, x.before), f.date(x.rows[0].date)].filter(Boolean).join(' · ')}
              value={t.price.per(f.money(x.last), units[x.rows[0].data.unit])}
              onPress={() => router.push(`/tools/price?item=${encodeURIComponent(x.key)}`)}
            />
          ))}
        </Card>
      ) : ready ? (
        <Hint>{t.gift.notFound}</Hint>
      ) : null}
    </Page>
  )
}
