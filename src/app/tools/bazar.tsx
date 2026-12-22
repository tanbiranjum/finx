import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { EmptyState } from '@/components/empty-state'
import { ThemedText } from '@/components/themed-text'
import { Card, Chips, Hint, Label, Page, Row } from '@/components/ui/kit'
import { Press } from '@/components/ui/press'
import { TextInput } from '@/components/ui/text-input'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { addRecord, finishBazar, updateRecord } from '@/db/repo'
import { type ToolRecord, transactions, wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { useTheme } from '@/hooks/use-theme'
import { parseMoney } from '@/lib/format'
import { type BazarItem, bazarLines, type Purchase, priceItems } from '@/lib/home'
import { parseBazar } from '@/lib/quick'

type Item = Omit<ToolRecord, 'data'> & { data: BazarItem }

/** What to buy. Tick it, type the price, and add everything bought as one expense. */
export default function BazarScreen() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const { rows, ready } = useRecords<BazarItem>('bazar')
  const { rows: prices } = useRecords<Purchase>('price')
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<number | null>(null)
  const [addedId, setAddedId] = useState<number | null>(null)
  // Read live, so the message goes away when that entry is deleted.
  const { data: entries } = useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(eq(transactions.id, addedId ?? -1)),
    [addedId],
  )
  const added = entries[0]
  // A price can also change in the item's form. Coming back makes the price fields start again from the saved value.
  const [visit, setVisit] = useState(0)
  useFocusEffect(useCallback(() => setVisit((n) => n + 1), []))

  const items = [...rows].sort((a, b) => a.id - b.id)
  const book = new Map(priceItems(prices).map((x) => [x.key, x.last]))
  const ticked = items.filter((r) => r.data.done)
  const bought = ticked.filter((r) => r.amount > 0)
  const total = bought.reduce((s, r) => s + r.amount, 0)
  const walletId = picked ?? walletRows[0]?.id ?? null

  const lastPrice = ({ name, qty, unit }: BazarItem) => {
    const one = qty && unit ? book.get(`${name.trim().toLowerCase().normalize('NFC')}|${unit}`) : undefined
    return one && qty ? Math.round(one * qty) : null
  }

  const add = async () => {
    const lines = bazarLines(text)
    if (!lines.length) return
    setText('')
    setAddedId(null)
    for (const line of lines) {
      const { amount, ...data } = parseBazar(line)
      await addRecord({ kind: 'bazar', amount, data })
    }
  }

  const finish = async () => {
    if (walletId === null) return router.push('/modals/wallet-form')
    setAddedId(await finishBazar(walletId, t.bazar.entry))
  }

  return (
    <Page
      title={t.tools.items.bazar.name}
      action={total ? { label: t.bazar.finish(f.short(total)), onPress: finish } : undefined}>
      <View style={[styles.field, { backgroundColor: theme.backgroundElement }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={add}
          submitBehavior="submit"
          returnKeyType="done"
          placeholder={t.bazar.placeholder}
          accessibilityLabel={t.bazar.add}
          style={styles.input}
        />
        <Press
          onPress={add}
          disabled={!text.trim()}
          accessibilityRole="button"
          accessibilityLabel={t.bazar.add}
          style={[styles.add, { backgroundColor: theme.accent, opacity: text.trim() ? 1 : 0.5 }]}>
          <MaterialCommunityIcons name="plus" size={24} color={theme.onAccent} />
        </Press>
      </View>

      {added ? (
        <Card>
          <Row
            icon="check"
            title={t.bazar.finished(f.short(added.amount))}
            subtitle={t.bazar.see}
            onPress={() => router.push(`/transaction/${added.id}`)}
          />
        </Card>
      ) : null}

      {items.length ? (
        <Card>
          {items.map((r) => (
            <BazarRow key={`${r.id}-${visit}`} item={r} last={lastPrice(r.data)} />
          ))}
        </Card>
      ) : ready && !added ? (
        <EmptyState icon="basket-outline" title={t.bazar.emptyTitle} message={t.bazar.emptyMessage} />
      ) : null}

      {total ? (
        <>
          <Card>
            <Row title={t.bazar.bought(f.digits(bought.length))} value={f.money(total)} />
          </Card>
          {walletRows.length > 1 ? (
            <View>
              <Label>{t.bazar.from}</Label>
              <Chips
                options={walletRows.map((w) => ({ value: w.id, label: w.name }))}
                value={walletId}
                onChange={setPicked}
              />
            </View>
          ) : null}
        </>
      ) : null}
      {ticked.length > bought.length ? <Hint>{t.bazar.noPrice(f.digits(ticked.length - bought.length))}</Hint> : null}

      <Card>
        <Row icon="tag-text-outline" title={t.tools.items.price.name} onPress={() => router.push('/tools/price')} />
      </Card>
    </Page>
  )
}

function BazarRow({ item, last }: { item: Item; last: number | null }) {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const { name, qty, unit, done } = item.data
  const units: Record<string, string> = t.forms.options

  const type = (value: string) => {
    const amount = parseMoney(value)
    updateRecord(item.id, { amount, data: { ...item.data, done: amount > 0 || done } })
  }

  return (
    <View style={styles.row}>
      <Press
        onPress={() => updateRecord(item.id, { data: { ...item.data, done: !done } })}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: !!done }}
        accessibilityLabel={name}
        style={styles.check}>
        <MaterialCommunityIcons
          name={done ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
          size={28}
          color={theme.accent}
        />
      </Press>
      <Press
        onPress={() => router.push(`/modals/record-form?kind=bazar&id=${item.id}`)}
        accessibilityRole="button"
        accessibilityLabel={`${t.common.edit}: ${name}`}
        style={styles.name}>
        <ThemedText themeColor={done ? 'textSecondary' : 'text'} style={done && styles.done}>
          {name}
        </ThemedText>
        {qty && unit ? <Hint>{`${f.digits(qty)} ${units[unit]}`}</Hint> : null}
      </Press>
      <TextInput
        // Not controlled: writing the text back after each key can drop a digit when typing fast.
        defaultValue={item.amount ? f.digits(item.amount / 100) : ''}
        onChangeText={type}
        keyboardType="decimal-pad"
        placeholder={last ? t.bazar.before(f.short(last)) : t.bazar.price}
        accessibilityLabel={t.bazar.priceOf(name)}
        style={[styles.price, { backgroundColor: theme.background }]}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.three,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.one,
  },
  input: { flex: 1, minWidth: 0, minHeight: 56, fontSize: 16 },
  add: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 60, gap: Spacing.one },
  check: { width: 44, height: 48, justifyContent: 'center' },
  name: { flex: 1, minHeight: 48, justifyContent: 'center' },
  done: { textDecorationLine: 'line-through' },
  price: {
    width: 112,
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 10,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'right',
  },
})
