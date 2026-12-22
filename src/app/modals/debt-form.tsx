import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'

import { Avatar } from '@/components/avatar'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { DateField } from '@/components/ui/date-field'
import { Footer } from '@/components/ui/footer'
import { FormScreen } from '@/components/ui/form-screen'
import { Press } from '@/components/ui/press'
import { TextInput } from '@/components/ui/text-input'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { createDebt, finishNote } from '@/db/repo'
import { persons, wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { parseMoney } from '@/lib/format'
import { hasWords, parseQuick } from '@/lib/quick'

type Type = 'lend' | 'borrow'

export default function DebtForm() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const params = useLocalSearchParams<{ personId?: string; quick?: string; plain?: string; noteId?: string }>()
  const { data: personRows, updatedAt } = useLiveQuery(db.select().from(persons))
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  const people = personRows ?? []
  const walletList = walletRows ?? []

  const [type, setType] = useState<Type>('lend')
  // A quick note, such as "Rahim 500", fills in the form.
  const [quick] = useState(() => (params.quick ? parseQuick(params.quick, params.plain === '1') : null))
  const [amount, setAmount] = useState(quick?.amount ? f.digits(quick.amount / 100) : '')
  const [personId, setPersonId] = useState<number | null>(params.personId ? Number(params.personId) : null)
  const [walletId, setWalletId] = useState<number | null>(null)
  const [note, setNote] = useState(quick?.note ?? '')
  const [dueDate, setDueDate] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)

  const lockedPersonId = params.personId ? Number(params.personId) : null
  // With a note nobody is picked unless one name matches, so the money never lands on the wrong person.
  const named = quick ? people.filter((p) => hasWords(quick.note, p.name)) : people.slice(0, 1)
  const effPerson = personId ?? (named.length === 1 ? named[0].id : null)
  const lockedPerson = lockedPersonId !== null ? people.find((p) => p.id === lockedPersonId) : undefined
  const effWallet = walletId // null = no wallet (does not affect balance)
  const minor = useMemo(() => parseMoney(amount), [amount])
  const canSave = minor > 0 && effPerson !== null && !saving

  const save = async () => {
    if (!canSave || effPerson === null) return
    setSaving(true)
    await createDebt({
      personId: effPerson,
      walletId: effWallet,
      type,
      amount: minor,
      note: note.trim() || undefined,
      dueDate,
    })
    await finishNote(params.noteId)
    router.back()
  }

  if (!updatedAt) return <ThemedView style={styles.container} />

  if (people.length === 0) {
    return (
      <ThemedView style={styles.container}>
        <View style={styles.content}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
            {t.debt.needPerson}
          </ThemedText>
          <Button label={t.people.new} onPress={() => router.replace('/modals/person-form')} />
        </View>
      </ThemedView>
    )
  }

  return (
    <FormScreen>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        {lockedPerson ? (
          <View style={[styles.personHeader, { backgroundColor: theme.backgroundElement }]}>
            <Avatar name={lockedPerson.name} uri={lockedPerson.avatar} size={52} />
            <View style={styles.personInfo}>
              <ThemedText type="default">{lockedPerson.name}</ThemedText>
              {lockedPerson.phone ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {lockedPerson.phone}
                </ThemedText>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={[styles.segment, { backgroundColor: theme.backgroundElement }]}>
          {(['lend', 'borrow'] as Type[]).map((k) => (
            <Press
              key={k}
              onPress={() => setType(k)}
              style={[styles.segItem, type === k && { backgroundColor: theme.accent }]}>
              <ThemedText style={{ color: type === k ? theme.onAccent : theme.text, fontWeight: '700' }}>
                {k === 'lend' ? t.debt.lend : t.debt.borrow}
              </ThemedText>
            </Press>
          ))}
        </View>

        <ThemedText type="small" themeColor="textSecondary">
          {t.common.amount}
        </ThemedText>
        <TextInput
          value={amount}
          onChangeText={setAmount}
          placeholder={f.digits('0.00')}
          keyboardType="decimal-pad"
          autoFocus
          style={[styles.amount, { backgroundColor: theme.backgroundElement }]}
        />

        {lockedPerson ? null : (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {t.debt.person}
            </ThemedText>
            <View style={styles.chips}>
              {people.map((p) => (
                <Press
                  key={p.id}
                  onPress={() => setPersonId(p.id)}
                  style={[
                    styles.chip,
                    { backgroundColor: theme.backgroundElement },
                    effPerson === p.id && { backgroundColor: theme.accent },
                  ]}>
                  <ThemedText style={{ color: effPerson === p.id ? theme.onAccent : theme.text }}>{p.name}</ThemedText>
                </Press>
              ))}
            </View>
          </>
        )}

        <ThemedText type="small" themeColor="textSecondary">
          {t.common.wallet} ·{' '}
          {effWallet === null ? t.debt.walletNone : type === 'lend' ? t.debt.walletOut : t.debt.walletIn}
        </ThemedText>
        <View style={styles.chips}>
          <Press
            onPress={() => setWalletId(null)}
            style={[
              styles.chip,
              { backgroundColor: theme.backgroundElement },
              effWallet === null && { backgroundColor: theme.accent },
            ]}>
            <ThemedText style={{ color: effWallet === null ? theme.onAccent : theme.text }}>
              {t.debt.noWallet}
            </ThemedText>
          </Press>
          {walletList.map((w) => (
            <Press
              key={w.id}
              onPress={() => setWalletId(w.id)}
              style={[
                styles.chip,
                { backgroundColor: theme.backgroundElement },
                effWallet === w.id && { backgroundColor: theme.accent },
              ]}>
              <ThemedText style={{ color: effWallet === w.id ? theme.onAccent : theme.text }}>{w.name}</ThemedText>
            </Press>
          ))}
        </View>

        <DateField label={t.debt.due} value={dueDate} onChange={setDueDate} optional />

        <ThemedText type="small" themeColor="textSecondary">
          {t.common.noteOptional}
        </ThemedText>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder={t.common.notePlaceholder}
          style={[styles.input, { backgroundColor: theme.backgroundElement }]}
        />
      </ScrollView>
      <Footer>
        <Button label={t.common.save} disabled={!canSave} onPress={save} />
      </Footer>
    </FormScreen>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.two, paddingBottom: Spacing.six },
  segment: { flexDirection: 'row', borderRadius: Spacing.three, padding: Spacing.half, marginBottom: Spacing.two },
  segItem: { flex: 1, minHeight: 48, justifyContent: 'center', borderRadius: 14, alignItems: 'center' },
  amount: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    fontSize: 28,
    fontWeight: '700',
    marginBottom: Spacing.two,
  },
  input: { borderRadius: Spacing.three, padding: Spacing.three, fontSize: 16, marginBottom: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginBottom: Spacing.two },
  chip: { minHeight: 48, justifyContent: 'center', paddingHorizontal: Spacing.three, borderRadius: Spacing.four },
  empty: { textAlign: 'center', paddingVertical: Spacing.four },
  personHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Spacing.four,
    marginBottom: Spacing.two,
  },
  personInfo: { flex: 1, gap: 2 },
})
