import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useState } from 'react'
import { View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { Card, Chips, Hero, Hint, IconButton, Label, MoneyField, Page, Row } from '@/components/ui/kit'
import { db } from '@/db/client'
import { addRecord, deleteRecord } from '@/db/repo'
import { wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { meterEnds } from '@/lib/budget'
import { parseMoney } from '@/lib/format'

const DAY = 86400000

/** Prepaid electricity: log recharges, see how long the last one should last. */
export default function MeterScreen() {
  const t = useT()
  const f = useFormat()
  const confirm = useConfirm()
  const { rows } = useRecords('meter')
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  const [amount, setAmount] = useState('')
  const [walletId, setWalletId] = useState<number | null | undefined>(undefined)
  const [saving, setSaving] = useState(false)

  const from = walletId === undefined ? (walletRows[0]?.id ?? null) : walletId
  const minor = parseMoney(amount)
  const ends = meterEnds(rows)
  const days = ends === null ? null : Math.max(0, Math.round((ends - Date.now()) / DAY))

  const save = async () => {
    setSaving(true)
    await addRecord({
      kind: 'meter',
      amount: minor,
      entry: from ? { walletId: from, type: 'expense', category: 'utilities', note: t.meter.note } : undefined,
    })
    setAmount('')
    setSaving(false)
  }

  const remove = async (id: number, linked: boolean) => {
    if (await confirm({ title: t.meter.delete, message: linked ? t.meter.deleteMoney : t.meter.deleteOnly }))
      await deleteRecord(id)
  }

  return (
    <Page
      title={t.tools.items.meter.name}
      action={{ label: t.meter.save, onPress: save, disabled: minor === 0 || saving }}>
      {days !== null && ends !== null ? (
        <>
          <Hero
            label={days < 1 ? t.meter.soon : t.meter.lasts(f.date(ends))}
            value={days < 1 ? t.meter.now : t.meter.days(f.digits(days))}
          />
          <Hint>{t.meter.guess}</Hint>
        </>
      ) : (
        <Hint>{t.meter.intro}</Hint>
      )}
      <MoneyField label={t.meter.amount} value={amount} onChangeText={setAmount} />
      <View>
        <Label>{t.meter.paidFrom}</Label>
        <Chips<number | null>
          options={[
            ...walletRows.map((w) => ({ value: w.id as number | null, label: w.name })),
            { value: null, label: t.common.noWallet },
          ]}
          value={from}
          onChange={setWalletId}
        />
      </View>
      {rows.length ? (
        <Card>
          {rows.map((r) => (
            <Row
              key={r.id}
              icon="flash"
              title={f.money(r.amount)}
              subtitle={f.date(r.date)}
              right={
                <IconButton
                  icon="trash-can-outline"
                  label={t.meter.delete}
                  onPress={() => remove(r.id, r.transactionId !== null)}
                />
              }
            />
          ))}
        </Card>
      ) : null}
    </Page>
  )
}
