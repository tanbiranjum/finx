import { useLocalSearchParams, useRouter } from 'expo-router'
import { View } from 'react-native'

import { EmptyState } from '@/components/empty-state'
import { Card, Hero, Hint, Label, Page, Row } from '@/components/ui/kit'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { useToday } from '@/hooks/use-today'
import type { WalletIconName } from '@/lib/categories'
import { dayStart } from '@/lib/date-range'

const PARTS = [
  { key: 'gifts', icon: 'gift' },
  { key: 'clothes', icon: 'tshirt-crew' },
  { key: 'travel', icon: 'bus' },
  { key: 'food', icon: 'silverware-fork-knife' },
  { key: 'more', icon: 'dots-horizontal-circle' },
] as const satisfies { key: string; icon: WalletIconName }[]

type Part = (typeof PARTS)[number]['key']
type Plan = { name: string } & Record<Part, number>

/** A short budget for Eid: gifts, clothes, travel and food. */
export default function EidScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const today = useToday()
  const id = Number(useLocalSearchParams<{ id?: string }>().id ?? 0)
  const { rows: plans, ready } = useRecords<Plan>('eid')
  const { rows: allSpent } = useRecords<{ part: Part; what: string }>('eid_spend')
  const form = (query: string) => router.push(`/modals/record-form?${query}`)

  const planned = (p: Plan) => PARTS.reduce((s, { key }) => s + (p[key] ?? 0), 0)
  const spentIn = (planId: number, part?: Part) =>
    allSpent.filter((x) => x.parentId === planId && (!part || x.data.part === part)).reduce((s, x) => s + x.amount, 0)
  const status = (left: number) => (left < 0 ? t.eid.over(f.money(-left)) : t.eid.leftOf(f.money(left)))

  const plan = plans.find((p) => p.id === id)
  if (plan) {
    const left = planned(plan.data) - spentIn(plan.id)
    const days = Math.round((dayStart(plan.date) - today) / 86400000)
    const spent = allSpent.filter((x) => x.parentId === plan.id)
    return (
      <Page
        title={plan.data.name}
        onEdit={() => form(`kind=eid&id=${plan.id}`)}
        action={{ label: t.forms.eid_spend.title, onPress: () => form(`kind=eid_spend&parentId=${plan.id}`) }}>
        <Hero label={left < 0 ? t.eid.overLabel : t.eid.left} value={f.money(Math.abs(left))} />
        {days > 0 ? <Hint>{t.eid.days(f.digits(days))}</Hint> : null}
        <Card>
          {PARTS.map(({ key, icon }) => {
            const goal = plan.data[key] ?? 0
            const used = spentIn(plan.id, key)
            if (!goal && !used) return null
            return (
              <Row
                key={key}
                icon={icon}
                title={t.forms.options[key]}
                subtitle={t.eid.used(f.money(used), f.money(goal))}
                value={status(goal - used)}
                valueTone={used > goal ? 'expense' : undefined}
              />
            )
          })}
        </Card>
        {spent.length ? (
          <View>
            <Label>{t.eid.spent}</Label>
            <Card>
              {spent.map((x) => (
                <Row
                  key={x.id}
                  title={x.data.what || t.forms.options[x.data.part]}
                  subtitle={f.date(x.date)}
                  value={f.money(x.amount)}
                  onPress={() => form(`kind=eid_spend&id=${x.id}`)}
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
      title={t.tools.items.eid.name}
      action={plans.length ? { label: t.forms.eid.title, onPress: () => form('kind=eid') } : undefined}>
      {plans.length ? (
        <Card>
          {plans.map((p) => (
            <Row
              key={p.id}
              icon="star-crescent"
              title={p.data.name}
              subtitle={f.date(p.date)}
              value={status(planned(p.data) - spentIn(p.id))}
              onPress={() => router.push(`/tools/eid?id=${p.id}`)}
            />
          ))}
        </Card>
      ) : ready ? (
        <EmptyState
          icon="star-crescent"
          title={t.eid.emptyTitle}
          message={t.eid.emptyMessage}
          actionLabel={t.forms.eid.title}
          onAction={() => form('kind=eid')}
        />
      ) : null}
    </Page>
  )
}
