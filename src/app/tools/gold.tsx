import { useRouter } from 'expo-router'
import { useState } from 'react'

import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Card, Hero, Hint, Label, MoneyField, Page, Row } from '@/components/ui/kit'
import { setSetting } from '@/db/repo'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { useSetting } from '@/hooks/use-setting'
import { parseMoney } from '@/lib/format'
import { goldValue } from '@/lib/home'

const KEY = 'gold_prices'
const KARATS = ['k22', 'k21', 'k18', 'old'] as const
type Karat = (typeof KARATS)[number]

/** Gold in bhori and ana, valued at the price the person types. */
export default function GoldScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const raw = useSetting(KEY)
  const { rows, ready } = useRecords<{ name: string; karat: Karat; bhori: number; ana: number }>('gold')
  const [typed, setTyped] = useState<Partial<Record<Karat, string>>>({})
  const add = () => router.push('/modals/record-form?kind=gold')
  if (raw === undefined || !ready) return null

  if (!rows.length)
    return (
      <Page title={t.tools.items.gold.name}>
        <EmptyState
          icon="gold"
          title={t.gold.emptyTitle}
          message={t.gold.emptyMessage}
          actionLabel={t.forms.gold.title}
          onAction={add}
        />
      </Page>
    )

  const saved: Partial<Record<Karat, number>> = raw ? JSON.parse(raw) : {}
  const text = (k: Karat) => typed[k] ?? (saved[k] ? f.digits((saved[k] ?? 0) / 100) : '')
  const priceOf = (k: Karat) => parseMoney(text(k))
  const used = KARATS.filter((k) => rows.some((r) => r.data.karat === k))
  const worth = (r: (typeof rows)[number]) => goldValue(r.data.bhori, r.data.ana, priceOf(r.data.karat))
  const changed = Object.keys(typed).length > 0
  const weight = (bhori: number, ana: number) =>
    [bhori ? t.gold.bhori(f.digits(bhori)) : '', ana ? t.gold.ana(f.digits(ana)) : ''].filter(Boolean).join(' ')

  return (
    <Page
      title={t.tools.items.gold.name}
      action={
        changed
          ? {
              label: t.gold.save,
              onPress: async () => {
                await setSetting(
                  KEY,
                  JSON.stringify({ ...saved, ...Object.fromEntries(used.map((k) => [k, priceOf(k)])) }),
                )
                setTyped({})
              },
            }
          : { label: t.forms.gold.title, onPress: add }
      }>
      <Hero label={t.gold.value} value={f.money(rows.reduce((s, r) => s + worth(r), 0))} />
      {used.some((k) => !priceOf(k)) ? <Hint>{t.gold.needPrice}</Hint> : null}
      {used.map((k) => (
        <MoneyField
          key={k}
          label={t.gold.price(t.forms.options[k])}
          value={text(k)}
          onChangeText={(v) => setTyped((old) => ({ ...old, [k]: v }))}
        />
      ))}
      <Label>{t.gold.items}</Label>
      <Card>
        {rows.map((r) => (
          <Row
            key={r.id}
            icon="gold"
            title={r.data.name}
            subtitle={`${weight(r.data.bhori, r.data.ana)} · ${t.forms.options[r.data.karat]}`}
            value={priceOf(r.data.karat) ? f.money(worth(r)) : undefined}
            onPress={() => router.push(`/modals/record-form?kind=gold&id=${r.id}`)}
          />
        ))}
      </Card>
      <Hint>{t.gold.hint}</Hint>
      {changed ? <Button variant="outline" label={t.forms.gold.title} onPress={add} /> : null}
    </Page>
  )
}
