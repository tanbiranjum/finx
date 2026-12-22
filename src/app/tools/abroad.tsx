import { and, desc, eq, gte } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useState } from 'react'
import { View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Card, Chips, Field, Hint, Label, MoneyField, Page, Row } from '@/components/ui/kit'
import { db } from '@/db/client'
import { deleteRecord, setSetting, splitRemittance } from '@/db/repo'
import { transactions, transfers, wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { useSetting } from '@/hooks/use-setting'
import { useToday } from '@/hooks/use-today'
import type { WalletIconName } from '@/lib/categories'
import { asciiDigits, parseMoney } from '@/lib/format'
import { REMIT_PARTS, REMIT_PLAN, type RemitPart, type RemitPlan, remitAmounts } from '@/lib/home'

const KEY = 'remit_plan'
const ICONS: Record<RemitPart, WalletIconName> = {
  family: 'account-group',
  house: 'home-city',
  savings: 'piggy-bank',
  loan: 'handshake',
}

/** Money from abroad: split it into family, house, savings and loan in one tap. */
export default function AbroadScreen() {
  const t = useT()
  const f = useFormat()
  const confirm = useConfirm()
  const today = useToday()
  const raw = useSetting(KEY)
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  const { data: income } = useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(and(eq(transactions.type, 'income'), gte(transactions.date, today - 14 * 86400000)))
      .orderBy(desc(transactions.date)),
    [today],
  )
  const { rows: history } = useRecords<{ from: number; parts: Record<RemitPart, number>; transfers?: number[] }>(
    'remit',
  )
  const { data: moved } = useLiveQuery(db.select({ id: transfers.id }).from(transfers))
  const [picked, setPicked] = useState<number | null>(null)
  const [typed, setTyped] = useState('')
  const [walletId, setWalletId] = useState<number | null>(null)
  const [edited, setEdited] = useState<RemitPlan | null>(null)
  if (raw === undefined) return null

  const saved: RemitPlan = raw ? { ...REMIT_PLAN, ...JSON.parse(raw) } : REMIT_PLAN
  const plan = edited ?? saved
  const percent = REMIT_PARTS.reduce((s, k) => s + plan[k].percent, 0)
  const setPart = (k: RemitPart, change: Partial<RemitPlan[RemitPart]>) =>
    setEdited({ ...plan, [k]: { ...plan[k], ...change } })

  // Money that already came in, by SMS or by hand, and was not split yet. Money from abroad first.
  const recent = income
    .filter((x) => !history.some((h) => h.data.from === x.id || h.transactionId === x.id))
    .sort((a, b) => Number(b.category === 'remittance') - Number(a.category === 'remittance'))
  const arrived = recent.find((x) => x.id === picked)
  const amount = arrived?.amount ?? parseMoney(typed)
  const source = arrived?.walletId ?? walletId ?? walletRows[0]?.id
  const parts = remitAmounts(amount, plan)
  const walletName = (id: number | null) => walletRows.find((w) => w.id === id)?.name
  const target = (k: RemitPart) => {
    const id = plan[k].walletId
    return id !== source && walletName(id) ? id : null
  }

  const split = async () => {
    if (source === undefined) return
    await splitRemittance({
      walletId: source,
      amount,
      arrivedId: arrived?.id,
      parts,
      moves: REMIT_PARTS.flatMap((k) => {
        const to = target(k)
        return to !== null && parts[k] ? [{ toWalletId: to, amount: parts[k], note: t.abroad.parts[k] }] : []
      }),
    })
    setPicked(null)
    setTyped('')
    await confirm({
      title: t.abroad.done,
      message: REMIT_PARTS.map((k) => `${t.abroad.parts[k]}: ${f.money(parts[k])}`).join('\n'),
      info: true,
    })
  }

  const savePlan = async () => {
    await setSetting(KEY, JSON.stringify(plan))
    setEdited(null)
  }

  if (edited)
    return (
      <Page title={t.abroad.plan} action={{ label: t.common.save, onPress: savePlan, disabled: percent !== 100 }}>
        <Hint tone={percent === 100 ? undefined : 'expense'}>{t.abroad.total(f.digits(percent))}</Hint>
        {REMIT_PARTS.map((k) => (
          <View key={k} style={{ gap: 8 }}>
            <Field
              label={`${t.abroad.parts[k]}, %`}
              value={plan[k].percent ? f.digits(plan[k].percent) : ''}
              onChangeText={(v) => setPart(k, { percent: Number(asciiDigits(v).replace(/\D/g, '').slice(0, 3)) })}
              keyboardType="number-pad"
            />
            <Label>{t.abroad.goesTo}</Label>
            <Chips<number | null>
              options={[
                { value: null, label: t.abroad.stays },
                ...walletRows.map((w) => ({ value: w.id as number | null, label: w.name })),
              ]}
              value={walletName(plan[k].walletId) ? plan[k].walletId : null}
              onChange={(id) => setPart(k, { walletId: id })}
            />
          </View>
        ))}
        <Button variant="ghost" label={t.common.cancel} onPress={() => setEdited(null)} />
      </Page>
    )

  return (
    <Page
      title={t.tools.items.abroad.name}
      action={{ label: t.abroad.split, onPress: split, disabled: !amount || source === undefined }}>
      {recent.length ? (
        <View>
          <Label>{t.abroad.which}</Label>
          <Chips<number | null>
            options={[
              ...recent.map((x) => ({
                value: x.id as number | null,
                label: `${f.money(x.amount)} · ${walletName(x.walletId) ?? ''}`,
              })),
              { value: null, label: t.abroad.notYet },
            ]}
            value={arrived?.id ?? null}
            onChange={setPicked}
          />
        </View>
      ) : null}
      {arrived ? null : (
        <>
          <MoneyField label={t.abroad.amount} value={typed} onChangeText={setTyped} />
          <View>
            <Label>{t.abroad.into}</Label>
            <Chips
              options={walletRows.map((w) => ({ value: w.id, label: w.name }))}
              value={source ?? 0}
              onChange={setWalletId}
            />
          </View>
          <Hint>{t.abroad.adds}</Hint>
        </>
      )}
      <Card>
        {REMIT_PARTS.map((k) => (
          <Row
            key={k}
            icon={ICONS[k]}
            title={`${t.abroad.parts[k]}, ${f.digits(plan[k].percent)}%`}
            subtitle={target(k) ? t.abroad.to(walletName(target(k)) ?? '') : t.abroad.stays}
            value={f.money(parts[k])}
          />
        ))}
      </Card>
      <Button variant="outline" label={t.abroad.change} onPress={() => setEdited(saved)} />
      {history.length ? (
        <View>
          <Label>{t.abroad.history}</Label>
          <Card>
            {history.map((h) => (
              <Row
                key={h.id}
                title={f.date(h.date)}
                subtitle={REMIT_PARTS.map((k) => `${t.abroad.parts[k]} ${f.money(h.data.parts[k])}`).join(', ')}
                value={f.money(h.amount)}
                onPress={async () => {
                  const lost = (h.data.transfers ?? []).some((id) => !moved.some((x) => x.id === id))
                  const message = [
                    h.transactionId ? t.abroad.undoAll : t.abroad.undoMoves,
                    lost ? t.abroad.undoLost : '',
                  ]
                    .filter(Boolean)
                    .join('\n\n')
                  if (await confirm({ title: t.abroad.undo, message })) await deleteRecord(h.id)
                }}
              />
            ))}
          </Card>
        </View>
      ) : null}
    </Page>
  )
}
