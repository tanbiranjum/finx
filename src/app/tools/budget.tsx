import { and, eq, gte } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useState } from 'react'
import { View } from 'react-native'

import { Card, Chips, DeleteLink, Hero, Hint, Label, MoneyField, Page, Row } from '@/components/ui/kit'
import { db } from '@/db/client'
import { setSetting } from '@/db/repo'
import { recurring, transactions } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useSetting } from '@/hooks/use-setting'
import { useToday } from '@/hooks/use-today'
import { BUDGET_KEY, monthRange, safeToday, WIDGET_SAFE_KEY } from '@/lib/budget'
import { parseMoney } from '@/lib/format'
import { updateBalanceWidget } from '@/widgets/update'

/** A monthly budget, and what it leaves for today. */
export default function BudgetScreen() {
  const t = useT()
  const f = useFormat()
  const saved = useSetting(BUDGET_KEY)
  const onWidget = useSetting(WIDGET_SAFE_KEY) === '1'
  const now = useToday()
  const { data: entries } = useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(and(eq(transactions.type, 'expense'), gte(transactions.date, monthRange(now).start))),
    [now],
  )
  const { data: rules } = useLiveQuery(db.select().from(recurring))
  const [typed, setTyped] = useState<string | null>(null)

  const budget = Number(saved ?? 0)
  const text = typed ?? (budget ? f.digits(budget / 100) : '')
  const minor = parseMoney(text)
  const safe = budget ? safeToday(budget, entries, rules, now) : null

  const store = async (key: string, value: string) => {
    await setSetting(key, value)
    updateBalanceWidget().catch(() => {})
  }

  return (
    <Page
      title={t.tools.items.budget.name}
      action={{
        label: t.common.save,
        onPress: async () => {
          await store(BUDGET_KEY, String(minor))
          setTyped(null)
        },
        disabled: minor === 0 || minor === budget,
      }}>
      {safe ? (
        <Hero label={safe.today < 0 ? t.budget.over : t.budget.safe} value={f.money(Math.abs(safe.today))} />
      ) : (
        <Hint>{t.budget.intro}</Hint>
      )}
      <MoneyField label={t.budget.monthly} value={text} onChangeText={setTyped} />
      {safe ? (
        <>
          <Card>
            <Row title={t.budget.spent} value={f.money(safe.spent)} />
            <Row title={t.budget.bills} subtitle={t.budget.billsHint} value={f.money(safe.bills)} />
            <Row title={t.budget.daysLeft} value={f.digits(safe.daysLeft)} />
          </Card>
          <View>
            <Label>{t.budget.widget}</Label>
            <Chips
              options={[
                { value: 0, label: t.home.totalBalance },
                { value: 1, label: t.budget.safe },
              ]}
              value={onWidget ? 1 : 0}
              onChange={(v) => store(WIDGET_SAFE_KEY, String(v))}
            />
          </View>
          <DeleteLink
            label={t.budget.stop}
            onPress={() => {
              setTyped('')
              store(BUDGET_KEY, '0')
            }}
          />
        </>
      ) : null}
    </Page>
  )
}
