import { eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'
import { useState } from 'react'

import { Card, Hero, Hint, Page, Row } from '@/components/ui/kit'
import { db } from '@/db/client'
import { recurring, wallets } from '@/db/schema'
import { useCategories } from '@/hooks/use-categories'
import { useFormat, useT } from '@/hooks/use-preferences'
import { monthRange, upcoming } from '@/lib/budget'

/** What may be left on the last day of the month, after the repeating entries still to come. */
export default function AheadScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const categories = useCategories()
  const [end] = useState(() => monthRange(Date.now()).end)
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  const { data: rules } = useLiveQuery(db.select().from(recurring).where(eq(recurring.active, 1)))

  const list = upcoming(rules, end)
  const now = walletRows.reduce((s, w) => s + w.balance, 0)
  const left = list.reduce((s, u) => s + (u.rule.type === 'income' ? u.rule.amount : -u.rule.amount), now)

  return (
    <Page
      title={t.tools.items.ahead.name}
      action={{ label: t.ahead.add, onPress: () => router.push('/modals/recurring-form') }}>
      <Hero label={t.ahead.left(f.date(end - 1))} value={f.money(left)} />
      <Hint>{t.ahead.hint}</Hint>
      <Card>
        <Row title={t.ahead.now} value={f.money(now)} />
        {list.map(({ rule, date }) => (
          <Row
            key={`${rule.id}-${date}`}
            icon={categories.icon(rule.category)}
            title={rule.note?.trim() || categories.label(rule.category)}
            subtitle={f.date(date)}
            value={`${rule.type === 'income' ? '+' : '−'}${f.money(rule.amount)}`}
            valueTone={rule.type}
          />
        ))}
      </Card>
      {list.length === 0 ? <Hint>{t.ahead.none}</Hint> : null}
    </Page>
  )
}
