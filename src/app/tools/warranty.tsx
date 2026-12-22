import { useRouter } from 'expo-router'

import { EmptyState } from '@/components/empty-state'
import { Card, Hint, Label, Page, Row } from '@/components/ui/kit'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { useToday } from '@/hooks/use-today'
import { type Warranty, warrantyEnd } from '@/lib/warranty'

const DAY = 24 * 60 * 60 * 1000

/** Receipts of things with a warranty, the one that ends first on top. */
export default function WarrantyScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const today = useToday()
  const { rows, ready } = useRecords<Warranty>('warranty')
  const add = () => router.push('/modals/record-form?kind=warranty')
  const items = rows
    .map((r) => ({ ...r, end: warrantyEnd(r.date, r.data.months) }))
    .map((r) => ({ ...r, days: Math.round((r.end - today) / DAY) }))
    .sort((a, b) => a.end - b.end)
  const active = items.filter((r) => r.days >= 0)
  const over = items.filter((r) => r.days < 0).reverse()

  if (ready && !rows.length)
    return (
      <Page title={t.tools.items.warranty.name}>
        <EmptyState
          icon="shield-check"
          title={t.warranty.emptyTitle}
          message={t.warranty.emptyMessage}
          actionLabel={t.forms.warranty.title}
          onAction={add}
        />
      </Page>
    )

  const card = (list: typeof items) => (
    <Card>
      {list.map((r) => (
        <Row
          key={r.id}
          icon="shield-check"
          title={r.data.name}
          subtitle={[r.data.shop, r.days < 0 ? t.warranty.ended(f.date(r.end)) : t.warranty.ends(f.date(r.end))]
            .filter(Boolean)
            .join(' · ')}
          value={
            r.days < 0
              ? undefined
              : r.days < 60
                ? t.warranty.days(f.digits(r.days))
                : t.warranty.months(f.digits(Math.round(r.days / 30.44)))
          }
          valueTone={r.days <= 30 ? 'expense' : 'textSecondary'}
          onPress={() => router.push(`/modals/record-form?kind=warranty&id=${r.id}`)}
        />
      ))}
    </Card>
  )
  return (
    <Page title={t.tools.items.warranty.name} action={{ label: t.forms.warranty.title, onPress: add }}>
      {active.length ? card(active) : null}
      {over.length ? (
        <>
          <Label>{t.warranty.over}</Label>
          {card(over)}
        </>
      ) : null}
      <Hint>{t.warranty.hint}</Hint>
    </Page>
  )
}
