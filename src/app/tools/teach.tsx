import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useState } from 'react'
import { View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { Card, Chips, Field, Hint, IconButton, Label, Page, Row } from '@/components/ui/kit'
import { db } from '@/db/client'
import { addRecord, deleteRecord, updateWallet } from '@/db/repo'
import { wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { BANKS, senderId, taughtSender } from '@/lib/banks'
import { learnFormat, numbersIn, SMS_FORMAT, type SmsFormat } from '@/lib/sms-format'

/** Teach FinX the SMS of a bank it does not know: paste one, tap the amount. */
export default function TeachScreen() {
  const t = useT()
  const f = useFormat()
  const confirm = useConfirm()
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  const { rows } = useRecords<SmsFormat>(SMS_FORMAT)
  const [body, setBody] = useState('')
  const [sender, setSender] = useState('')
  const [type, setType] = useState<'income' | 'expense' | null>(null)
  const [amount, setAmount] = useState<number | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [walletId, setWalletId] = useState<number | null>(null)

  const numbers = numbersIn(body)
  const from = taughtSender(sender)
  const id = senderId(sender)
  const wallet = walletId ?? walletRows.find((w) => w.smsSender === id)?.id ?? null
  const ready = from && type && amount !== null && wallet !== null

  const paste = (text: string) => {
    setBody(text)
    setAmount(null)
    setBalance(null)
  }

  const pickAmount = (index: number | null) => {
    setAmount(index)
    if (index === balance) setBalance(null)
  }

  const save = async () => {
    if (!ready) return
    const format = learnFormat(body, { sender: from, type, amount, balance })
    if (!format) {
      await confirm({
        title: t.teach.failed,
        message: t.teach.failedMessage,
        info: true,
      })
      return
    }
    const other = walletRows.find((w) => w.smsSender === id && w.id !== wallet)
    if (
      other &&
      !(await confirm({
        title: t.teach.move(other.name),
        message: t.teach.moveMessage,
        confirmLabel: t.teach.replaceYes,
        destructive: true,
      }))
    )
      return
    const linked = walletRows.find((w) => w.id === wallet)
    const old = linked?.smsSender
    if (linked && old && old !== id) {
      const bank = BANKS.find((b) => b.id === old)?.label ?? old.replace('own:', '')
      const ok = await confirm({
        title: t.teach.replace,
        message: t.teach.replaceMessage(linked.name, bank),
        confirmLabel: t.teach.replaceYes,
        destructive: true,
      })
      if (!ok) return
    }
    await addRecord({ kind: SMS_FORMAT, data: format })
    await updateWallet(wallet, { smsSender: id })
    paste('')
    setType(null)
    await confirm({
      title: t.teach.done,
      message: t.teach.doneMessage(sender.trim()),
      info: true,
    })
  }

  const remove = async (recordId: number) => {
    if (await confirm({ title: t.teach.forget, message: t.teach.forgetMessage })) await deleteRecord(recordId)
  }

  const chips = numbers.map((n) => ({ value: n.index as number | null, label: f.digits(n.text) }))

  return (
    <Page title={t.tools.items.teach.name} action={{ label: t.common.save, onPress: save, disabled: !ready }}>
      <Hint>{t.teach.intro}</Hint>
      <Field label={t.teach.message} value={body} onChangeText={paste} multiline />
      {body.trim() && !numbers.length ? <Hint tone="expense">{t.teach.noNumbers}</Hint> : null}
      {numbers.length ? (
        <>
          <View>
            <Label>{t.teach.amount}</Label>
            <Chips options={chips} value={amount} onChange={pickAmount} />
          </View>
          <View>
            <Label>{t.teach.balance}</Label>
            <Chips
              options={[...chips.filter((c) => c.value !== amount), { value: null, label: t.common.none }]}
              value={balance}
              onChange={setBalance}
            />
          </View>
          <View>
            <Label>{t.teach.kind}</Label>
            <Chips<'income' | 'expense' | null>
              options={[
                { value: 'income', label: t.teach.moneyIn },
                { value: 'expense', label: t.teach.moneyOut },
              ]}
              value={type}
              onChange={setType}
            />
          </View>
          <Field
            label={t.teach.sender}
            value={sender}
            onChangeText={setSender}
            placeholder="NAGAD"
            autoCapitalize="characters"
          />
          {sender.trim() && !from ? <Hint tone="expense">{t.teach.badSender}</Hint> : null}
          <View>
            <Label>{t.common.wallet}</Label>
            <Chips
              options={walletRows.map((w) => ({ value: w.id as number | null, label: w.name }))}
              value={wallet}
              onChange={setWalletId}
            />
          </View>
        </>
      ) : null}
      {rows.length ? (
        <>
          <Label>{t.teach.known}</Label>
          <Card>
            {rows.map((r) => (
              <Row
                key={r.id}
                icon="message-text"
                title={r.data.sender}
                subtitle={`${r.data.type === 'income' ? t.teach.moneyIn : t.teach.moneyOut} · ${r.data.head}`}
                right={<IconButton icon="trash-can-outline" label={t.teach.forget} onPress={() => remove(r.id)} />}
              />
            ))}
          </Card>
        </>
      ) : null}
    </Page>
  )
}
