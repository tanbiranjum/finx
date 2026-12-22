import { useLocalSearchParams, useRouter } from 'expo-router'

import { EmptyState } from '@/components/empty-state'
import { Card, Hero, Hint, Label, Page, Row } from '@/components/ui/kit'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { useToday } from '@/hooks/use-today'
import { dueLabel, nextDue } from '@/lib/khata'

type Plan = { name: string; every: 'weekly' | 'monthly' }

/** Samity and DPS: instalments paid, the next due date and the total saved. */
export default function SamityScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const id = Number(useLocalSearchParams<{ id?: string }>().id ?? 0)
  const { rows: plans, ready } = useRecords<Plan>('samity')
  const { rows: payments } = useRecords('samity_pay')
  const today = useToday()
  const form = (query: string) => router.push(`/modals/record-form?${query}`)

  const paidFor = (planId: number) => payments.filter((p) => p.parentId === planId)
  const savedIn = (list: typeof payments) => list.reduce((s, p) => s + p.amount, 0)
  const dueOf = (p: (typeof plans)[number]) =>
    dueLabel(nextDue(p.date, p.data.every, paidFor(p.id).length), today, f.lang)

  const plan = plans.find((p) => p.id === id)
  if (plan) {
    const paid = paidFor(plan.id)
    const due = dueOf(plan)
    return (
      <Page
        title={plan.data.name}
        onEdit={() => form(`kind=samity&id=${plan.id}`)}
        action={{
          label: t.samity.pay,
          onPress: () =>
            form(
              `kind=samity_pay&parentId=${plan.id}&amount=${plan.amount}&note=${encodeURIComponent(plan.data.name)}`,
            ),
        }}>
        <Hero label={t.samity.saved} value={f.money(savedIn(paid))} />
        <Card>
          <Row title={t.samity.paid} value={f.digits(paid.length)} />
          <Row title={t.samity.next} value={due.text} valueTone={due.late ? 'expense' : undefined} />
          <Row title={t.forms.samity.amount} value={f.money(plan.amount)} />
        </Card>
        <Label>{paid.length ? t.samity.instalments : t.samity.none}</Label>
        {paid.length ? (
          <Card>
            {paid.map((p) => (
              <Row
                key={p.id}
                title={f.date(p.date)}
                value={f.money(p.amount)}
                onPress={() => form(`kind=samity_pay&id=${p.id}`)}
              />
            ))}
          </Card>
        ) : null}
      </Page>
    )
  }

  return (
    <Page
      title={t.tools.items.samity.name}
      action={plans.length ? { label: t.forms.samity.title, onPress: () => form('kind=samity') } : undefined}>
      {plans.length ? (
        <>
          <Hero label={t.samity.saved} value={f.money(savedIn(payments))} />
          <Card>
            {plans.map((p) => (
              <Row
                key={p.id}
                icon="piggy-bank"
                title={p.data.name}
                subtitle={dueOf(p).text}
                value={f.money(savedIn(paidFor(p.id)))}
                onPress={() => router.push(`/tools/samity?id=${p.id}`)}
              />
            ))}
          </Card>
          <Hint>{t.samity.hint}</Hint>
        </>
      ) : ready ? (
        <EmptyState
          icon="piggy-bank"
          title={t.samity.emptyTitle}
          message={t.samity.emptyMessage}
          actionLabel={t.forms.samity.title}
          onAction={() => form('kind=samity')}
        />
      ) : null}
    </Page>
  )
}
