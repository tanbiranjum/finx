import { useRouter } from 'expo-router'
import { useState } from 'react'

import { EmptyState } from '@/components/empty-state'
import { Card, Field, Hint, Page, Row } from '@/components/ui/kit'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'

type Gift = { way: 'got' | 'gave'; name: string; occasion: string; what: string }

/** Who gave what at a wedding or akika, so you know what to give back. */
export default function GiftScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const { rows, ready } = useRecords<Gift>('gift')
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const shown = rows.filter((r) => `${r.data.name} ${r.data.occasion}`.toLowerCase().includes(q))
  const add = () => router.push('/modals/record-form?kind=gift')

  if (ready && !rows.length)
    return (
      <Page title={t.tools.items.gift.name}>
        <EmptyState
          icon="gift"
          title={t.gift.emptyTitle}
          message={t.gift.emptyMessage}
          actionLabel={t.forms.gift.title}
          onAction={add}
        />
      </Page>
    )

  return (
    <Page title={t.tools.items.gift.name} action={{ label: t.forms.gift.title, onPress: add }}>
      <Field label={t.gift.search} value={query} onChangeText={setQuery} />
      {shown.length ? (
        <Card>
          {shown.map((r) => (
            <Row
              key={r.id}
              icon={r.data.way === 'got' ? 'gift' : 'hand-heart'}
              title={r.data.name}
              subtitle={`${r.data.way === 'got' ? t.gift.got : t.gift.gave} · ${r.data.occasion} · ${f.date(r.date)}`}
              value={[r.data.what, r.amount ? f.money(r.amount) : ''].filter(Boolean).join(', ')}
              onPress={() => router.push(`/modals/record-form?kind=gift&id=${r.id}`)}
            />
          ))}
        </Card>
      ) : ready ? (
        <Hint>{t.gift.notFound}</Hint>
      ) : null}
    </Page>
  )
}
