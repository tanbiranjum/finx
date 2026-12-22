import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { Share, View } from 'react-native'

import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { DateField } from '@/components/ui/date-field'
import { Card, Hero, Hint, Label, Page, Row, Stepper } from '@/components/ui/kit'
import { changeMeals } from '@/db/repo'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { useToday } from '@/hooks/use-today'
import { dayStart } from '@/lib/date-range'
import { type MessCost, type MessMeal, messTotals, namesIn } from '@/lib/split'

type Cost = Pick<MessCost, 'member' | 'split'> & { what: string }

/** Shared meals and bazar for flatmates, on one phone. One record is one month. */
export default function MessScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const today = useToday()
  const id = Number(useLocalSearchParams<{ id?: string }>().id ?? 0)
  const { rows: months, ready } = useRecords<{ name: string; members: string }>('mess')
  const { rows: allMeals } = useRecords<MessMeal>('mess_meal')
  const { rows: allCosts } = useRecords<Cost>('mess_cost')
  const [picked, setPicked] = useState<number | null>(null)
  const form = (query: string) => router.push(`/modals/record-form?${query}`)

  const month = months.find((m) => m.id === id)
  if (month) {
    const day = picked ?? today
    const names = namesIn(month.data.members)
    const meals = allMeals.filter((m) => m.parentId === month.id)
    const costs = allCosts.filter((c) => c.parentId === month.id)
    const totals = messTotals(
      names,
      meals.map((m) => m.data),
      costs.map((c) => ({ ...c.data, amount: c.amount })),
    )
    const mealOf = (name: string) => meals.find((m) => m.data.member === name && dayStart(m.date) === day)

    const owes = (balance: number) =>
      balance === 0 ? t.mess.even : balance > 0 ? t.mess.gets(f.money(balance)) : t.mess.gives(f.money(-balance))
    const summary = [
      month.data.name,
      `${t.mess.rate}: ${f.money(totals.rate)}`,
      ...totals.people.map(
        (p) => `${p.name}: ${t.mess.person(f.digits(p.meals), f.money(p.cost))}, ${owes(p.balance)}`,
      ),
    ].join('\n')

    return (
      <Page
        title={month.data.name}
        onEdit={() => form(`kind=mess&id=${month.id}`)}
        action={{ label: t.forms.mess_cost.title, onPress: () => form(`kind=mess_cost&parentId=${month.id}`) }}>
        <Hero label={t.mess.rate} value={f.money(totals.rate)} />
        <Card>
          <Row title={t.mess.totalMeals} value={f.digits(totals.totalMeals)} />
          <Row title={t.mess.totalCost} value={f.money(totals.total)} />
        </Card>

        <DateField label={t.mess.mealsOn} value={day} onChange={setPicked} />
        <Card>
          {/* Also people taken off the list, or their meals could not be corrected. */}
          {totals.people.map(({ name }) => {
            const count = mealOf(name)?.data.count ?? 0
            return (
              <Row
                key={name}
                title={name}
                right={
                  <Stepper
                    value={f.digits(count)}
                    label={name}
                    onLess={() => changeMeals(month.id, name, day, -0.5)}
                    onMore={() => changeMeals(month.id, name, day, 0.5)}
                  />
                }
              />
            )
          })}
        </Card>

        <View>
          <Label>{t.mess.whoOwes}</Label>
          <Card>
            {totals.people.map((p) => (
              <Row
                key={p.name}
                title={p.name}
                subtitle={t.mess.person(f.digits(p.meals), f.money(p.cost))}
                value={owes(p.balance)}
                valueTone={p.balance < 0 ? 'expense' : p.balance > 0 ? 'income' : undefined}
              />
            ))}
          </Card>
        </View>
        <Button variant="outline" label={t.mess.share} onPress={() => Share.share({ message: summary })} />

        {costs.length ? (
          <View>
            <Label>{t.mess.costs}</Label>
            <Card>
              {costs.map((c) => (
                <Row
                  key={c.id}
                  icon={c.data.split === 'meals' ? 'cart' : 'file-document'}
                  title={c.data.what || t.forms.options[c.data.split]}
                  subtitle={`${c.data.member} · ${f.date(c.date)}`}
                  value={f.money(c.amount)}
                  onPress={() => form(`kind=mess_cost&id=${c.id}&parentId=${month.id}`)}
                />
              ))}
            </Card>
          </View>
        ) : null}
      </Page>
    )
  }

  return (
    <Page
      title={t.tools.items.mess.name}
      action={
        months.length
          ? {
              label: t.mess.newMonth,
              onPress: () =>
                form(`kind=mess&preset=${encodeURIComponent(JSON.stringify({ members: months[0].data.members }))}`),
            }
          : undefined
      }>
      {months.length ? (
        <>
          <Hint>{t.mess.hint}</Hint>
          <Card>
            {months.map((m) => (
              <Row
                key={m.id}
                icon="account-group"
                title={m.data.name}
                subtitle={m.data.members}
                onPress={() => router.push(`/tools/mess?id=${m.id}`)}
              />
            ))}
          </Card>
        </>
      ) : ready ? (
        <EmptyState
          icon="account-group"
          title={t.mess.emptyTitle}
          message={t.mess.emptyMessage}
          actionLabel={t.forms.mess.title}
          onAction={() => form('kind=mess')}
        />
      ) : null}
    </Page>
  )
}
