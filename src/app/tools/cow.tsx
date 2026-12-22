import { useLocalSearchParams, useRouter } from 'expo-router'
import { Share, View } from 'react-native'

import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Card, Hero, Hint, Label, Page, Row } from '@/components/ui/kit'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { splitAmount } from '@/lib/split'

const MAX_SHARES = 7

/** Split the cost of a Qurbani cow across up to seven shares. */
export default function CowScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const id = Number(useLocalSearchParams<{ id?: string }>().id ?? 0)
  const { rows: cows, ready } = useRecords<{ name: string }>('cow')
  const { rows: allShares } = useRecords<{ name: string; shares: number; paid: number }>('cow_share')
  const { rows: allCosts } = useRecords<{ what: 'cow' | 'feed' | 'carry' | 'butcher' | 'more' }>('cow_cost')
  const form = (query: string) => router.push(`/modals/record-form?${query}`)

  const cow = cows.find((c) => c.id === id)
  if (cow) {
    const people = allShares.filter((s) => s.parentId === cow.id).sort((a, b) => a.id - b.id)
    const costs = allCosts.filter((c) => c.parentId === cow.id)
    const total = costs.reduce((s, c) => s + c.amount, 0)
    const taken = people.reduce((s, p) => s + p.data.shares, 0)
    const parts = splitAmount(
      total,
      people.map((p) => p.data.shares),
    )
    const free = MAX_SHARES - taken
    const owes = (part: number, paid: number) =>
      part === paid ? t.cow.allPaid : part > paid ? t.cow.gives(f.money(part - paid)) : t.cow.gets(f.money(paid - part))
    const summary = [
      `${cow.data.name}: ${f.money(total)}`,
      ...people.map((p, i) => `${p.data.name}: ${f.money(parts[i])}, ${owes(parts[i], p.data.paid)}`),
    ].join('\n')

    return (
      <Page
        title={cow.data.name}
        onEdit={() => form(`kind=cow&id=${cow.id}`)}
        action={{ label: t.forms.cow_cost.title, onPress: () => form(`kind=cow_cost&parentId=${cow.id}`) }}>
        <Hero label={t.cow.each} value={f.money(Math.round(total / (taken || MAX_SHARES)))} />
        <Card>
          <Row title={t.cow.total} value={f.money(total)} />
          <Row title={t.cow.taken} value={t.cow.of(f.digits(taken), f.digits(MAX_SHARES))} />
        </Card>
        {free < 0 ? <Hint tone="expense">{t.cow.tooMany}</Hint> : null}

        <View>
          <Label>{people.length ? t.cow.people : t.cow.noPeople}</Label>
          {people.length ? (
            <Card>
              {people.map((p, i) => (
                <Row
                  key={p.id}
                  icon="account"
                  title={p.data.name}
                  subtitle={t.cow.person(f.digits(p.data.shares), f.money(parts[i]))}
                  value={owes(parts[i], p.data.paid)}
                  onPress={() => form(`kind=cow_share&id=${p.id}&max=${free + p.data.shares}`)}
                />
              ))}
            </Card>
          ) : null}
        </View>
        {free > 0 ? (
          <Button
            variant="outline"
            label={t.forms.cow_share.title}
            onPress={() => form(`kind=cow_share&parentId=${cow.id}&max=${free}`)}
          />
        ) : null}
        {people.length ? (
          <Button variant="outline" label={t.cow.share} onPress={() => Share.share({ message: summary })} />
        ) : null}

        {costs.length ? (
          <View>
            <Label>{t.cow.costs}</Label>
            <Card>
              {costs.map((c) => (
                <Row
                  key={c.id}
                  title={t.forms.options[c.data.what]}
                  subtitle={f.date(c.date)}
                  value={f.money(c.amount)}
                  onPress={() => form(`kind=cow_cost&id=${c.id}`)}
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
      title={t.tools.items.cow.name}
      action={cows.length ? { label: t.forms.cow.title, onPress: () => form('kind=cow') } : undefined}>
      {cows.length ? (
        <Card>
          {cows.map((c) => (
            <Row
              key={c.id}
              icon="cow"
              title={c.data.name}
              subtitle={f.date(c.date)}
              value={f.money(allCosts.filter((x) => x.parentId === c.id).reduce((s, x) => s + x.amount, 0))}
              onPress={() => router.push(`/tools/cow?id=${c.id}`)}
            />
          ))}
        </Card>
      ) : ready ? (
        <EmptyState
          icon="cow"
          title={t.cow.emptyTitle}
          message={t.cow.emptyMessage}
          actionLabel={t.forms.cow.title}
          onAction={() => form('kind=cow')}
        />
      ) : null}
    </Page>
  )
}
