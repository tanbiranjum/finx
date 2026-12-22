import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useState } from 'react'

import { Card, Hero, Hint, MoneyField, Page, Row } from '@/components/ui/kit'
import { db } from '@/db/client'
import { setSetting } from '@/db/repo'
import { wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useSetting } from '@/hooks/use-setting'
import { parseMoney } from '@/lib/format'
import { zakatDue } from '@/lib/split'

const KEY = 'zakat'
type Saved = { nisab: number; other: number; owed: number }

/** Adds up wallets and other savings. A helper, not a religious ruling. */
export default function ZakatScreen() {
  const t = useT()
  const f = useFormat()
  const raw = useSetting(KEY)
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  const [typed, setTyped] = useState<Partial<Record<keyof Saved, string>>>({})
  if (raw === undefined) return null

  const saved: Saved = { nisab: 0, other: 0, owed: 0, ...(raw ? JSON.parse(raw) : {}) }
  const text = (key: keyof Saved) => typed[key] ?? (saved[key] ? f.digits(saved[key] / 100) : '')
  const now: Saved = {
    nisab: parseMoney(text('nisab')),
    other: parseMoney(text('other')),
    owed: parseMoney(text('owed')),
  }
  const cash = walletRows.reduce((s, w) => s + Math.max(0, w.balance), 0)
  const net = Math.max(0, cash + now.other - now.owed)
  const due = zakatDue(net, now.nisab)
  const field = (key: keyof Saved) => (
    <MoneyField
      label={t.zakat[key]}
      value={text(key)}
      onChangeText={(v) => setTyped((old) => ({ ...old, [key]: v }))}
    />
  )

  return (
    <Page
      title={t.tools.items.zakat.name}
      action={{
        label: t.common.save,
        onPress: async () => {
          await setSetting(KEY, JSON.stringify(now))
          setTyped({})
        },
        disabled: Object.keys(typed).length === 0,
      }}>
      <Hero label={t.zakat.due} value={f.money(due)} />
      <Hint>{!now.nisab ? t.zakat.needNisab : net < now.nisab ? t.zakat.below : t.zakat.above}</Hint>
      {field('nisab')}
      <Hint>{t.zakat.nisabHint}</Hint>
      {field('other')}
      {field('owed')}
      <Card>
        <Row title={t.zakat.wallets} value={f.money(cash)} />
        <Row title={t.zakat.net} value={f.money(net)} />
      </Card>
      <Hint>{t.zakat.note}</Hint>
    </Page>
  )
}
