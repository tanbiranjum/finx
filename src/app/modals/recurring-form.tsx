import { eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native'

import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { FormScreen } from '@/components/ui/form-screen'
import { Select } from '@/components/ui/select'
import { TextInput } from '@/components/ui/text-input'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { createRecurring, updateRecurring } from '@/db/repo'
import { recurring, wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { categoryOptions, EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '@/lib/categories'
import { asciiDigits, parseMoney } from '@/lib/format'
import { FREQUENCIES, type Frequency } from '@/lib/recurrence'

type Type = 'income' | 'expense'

const today = new Date()
// Max selectable day per month (Feb shows 29 so the leap day is pickable).
const MONTH_MAX_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
const daysUpTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

export default function RecurringForm() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const navigation = useNavigation()
  const params = useLocalSearchParams<{ id?: string; walletId?: string }>()
  const editId = params.id ? Number(params.id) : null
  const { data: walletRows, updatedAt } = useLiveQuery(db.select().from(wallets))
  const list = walletRows ?? []

  const { data: editRows } = useLiveQuery(
    db
      .select()
      .from(recurring)
      .where(eq(recurring.id, editId ?? -1)),
    [editId],
  )
  const existing = editId !== null ? editRows?.[0] : undefined

  const [type, setType] = useState<Type>('expense')
  const [amount, setAmount] = useState('')
  const [walletId, setWalletId] = useState<number | null>(params.walletId ? Number(params.walletId) : null)
  const [category, setCategory] = useState('other')
  const [note, setNote] = useState('')
  const [frequency, setFrequency] = useState<Frequency>('monthly')
  const [interval, setIntervalValue] = useState(() => f.digits(1))
  const [weekday, setWeekday] = useState(today.getDay())
  const [dayOfMonth, setDayOfMonth] = useState(today.getDate())
  const [month, setMonth] = useState(today.getMonth())
  const [postNow, setPostNow] = useState(false)
  const [saving, setSaving] = useState(false)

  const prefilled = useRef(false)
  useEffect(() => {
    if (existing && !prefilled.current) {
      prefilled.current = true
      setType(existing.type)
      setAmount(f.digits((existing.amount / 100).toFixed(2)))
      setWalletId(existing.walletId)
      setCategory(existing.category)
      setNote(existing.note ?? '')
      setFrequency(existing.frequency)
      setIntervalValue(f.digits(existing.interval))
      if (existing.weekday != null) setWeekday(existing.weekday)
      if (existing.dayOfMonth != null) setDayOfMonth(existing.dayOfMonth)
      if (existing.month != null) setMonth(existing.month)
    }
  }, [existing, f])

  useEffect(() => {
    navigation.setOptions({ title: editId !== null ? t.recurring.edit : t.recurring.new })
  }, [navigation, editId, t])

  const effectiveWallet = walletId ?? list[0]?.id ?? null
  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
  const minor = useMemo(() => parseMoney(amount), [amount])
  const every = Math.max(1, Number.parseInt(asciiDigits(interval), 10) || 1)
  // Monthly can land on any month → allow up to 31; yearly limits to the picked month.
  const days = frequency === 'yearly' ? daysUpTo(MONTH_MAX_DAYS[month]) : daysUpTo(31)
  const canSave = minor > 0 && effectiveWallet !== null && !saving

  // Switching to a shorter month must not leave an out-of-range day selected.
  const pickMonth = (m: number) => {
    setMonth(m)
    setDayOfMonth((d) => Math.min(d, MONTH_MAX_DAYS[m]))
  }

  const save = async () => {
    if (!canSave || effectiveWallet === null) return
    setSaving(true)
    // Only the anchor field for the chosen frequency is stored; the rest are null.
    const anchor = {
      weekday: frequency === 'weekly' ? weekday : null,
      dayOfMonth: frequency === 'monthly' || frequency === 'yearly' ? dayOfMonth : null,
      month: frequency === 'yearly' ? month : null,
    }
    const common = {
      walletId: effectiveWallet,
      type,
      amount: minor,
      category,
      note: note.trim() || null,
      frequency,
      interval: every,
      ...anchor,
    }
    if (editId !== null) {
      await updateRecurring(editId, common)
    } else {
      await createRecurring({ ...common, postNow })
    }
    router.back()
  }

  if (!updatedAt) return <ThemedView style={styles.container} />

  if (list.length === 0) {
    return (
      <ThemedView style={styles.container}>
        <View style={styles.content}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
            {t.wallets.needWalletRecurring}
          </ThemedText>
          <Button label={t.wallets.newWallet} onPress={() => router.replace('/modals/wallet-form')} />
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
        <View style={[styles.segment, { backgroundColor: theme.backgroundElement }]}>
          {(['expense', 'income'] as Type[]).map((k) => (
            <Pressable
              key={k}
              onPress={() => {
                setType(k)
                setCategory('other')
              }}
              style={[
                styles.segItem,
                type === k && { backgroundColor: k === 'income' ? theme.income : theme.expense },
              ]}>
              <ThemedText style={{ color: type === k ? theme.onAccent : theme.text, fontWeight: '700' }}>
                {k === 'income' ? t.common.income : t.common.expense}
              </ThemedText>
            </Pressable>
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

        <ThemedText type="small" themeColor="textSecondary">
          {t.common.wallet}
        </ThemedText>
        <View style={styles.chips}>
          {list.map((w) => (
            <Pressable
              key={w.id}
              onPress={() => setWalletId(w.id)}
              style={[
                styles.chip,
                { backgroundColor: theme.backgroundElement },
                effectiveWallet === w.id && { backgroundColor: theme.accent },
              ]}>
              <ThemedText style={{ color: effectiveWallet === w.id ? theme.onAccent : theme.text }}>
                {w.name}
              </ThemedText>
            </Pressable>
          ))}
        </View>

        <ThemedText type="small" themeColor="textSecondary">
          {t.common.category}
        </ThemedText>
        <Select
          title={t.common.category}
          options={categoryOptions(categories, f.lang)}
          value={category}
          onChange={setCategory}
        />

        <ThemedText type="small" themeColor="textSecondary">
          {t.recurring.repeats}
        </ThemedText>
        <View style={styles.chips}>
          {FREQUENCIES.map((k) => (
            <Pressable
              key={k}
              onPress={() => setFrequency(k)}
              style={[
                styles.chip,
                { backgroundColor: theme.backgroundElement },
                frequency === k && { backgroundColor: theme.accent },
              ]}>
              <ThemedText style={{ color: frequency === k ? theme.onAccent : theme.text }}>
                {t.recurring.frequency[k]}
              </ThemedText>
            </Pressable>
          ))}
        </View>

        {frequency === 'weekly' ? (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {t.recurring.onDay}
            </ThemedText>
            <View style={styles.chips}>
              {t.weekdaysShort.map((label, i) => (
                <Pressable
                  key={label}
                  onPress={() => setWeekday(i)}
                  style={[
                    styles.chip,
                    { backgroundColor: theme.backgroundElement },
                    weekday === i && { backgroundColor: theme.accent },
                  ]}>
                  <ThemedText style={{ color: weekday === i ? theme.onAccent : theme.text }}>{label}</ThemedText>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {frequency === 'yearly' ? (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {t.recurring.month}
            </ThemedText>
            <View style={styles.chips}>
              {t.monthsShort.map((label, i) => (
                <Pressable
                  key={label}
                  onPress={() => pickMonth(i)}
                  style={[
                    styles.chip,
                    { backgroundColor: theme.backgroundElement },
                    month === i && { backgroundColor: theme.accent },
                  ]}>
                  <ThemedText style={{ color: month === i ? theme.onAccent : theme.text }}>{label}</ThemedText>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {frequency === 'monthly' || frequency === 'yearly' ? (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {t.recurring.dayOfMonth}
            </ThemedText>
            <View style={styles.chips}>
              {days.map((d) => (
                <Pressable
                  key={d}
                  onPress={() => setDayOfMonth(d)}
                  style={[
                    styles.dayChip,
                    { backgroundColor: theme.backgroundElement },
                    dayOfMonth === d && { backgroundColor: theme.accent },
                  ]}>
                  <ThemedText style={{ color: dayOfMonth === d ? theme.onAccent : theme.text }}>
                    {f.digits(d)}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        <ThemedText type="small" themeColor="textSecondary">
          {t.recurring.every}
        </ThemedText>
        <TextInput
          value={interval}
          onChangeText={setIntervalValue}
          placeholder={f.digits(1)}
          keyboardType="number-pad"
          style={[styles.input, { backgroundColor: theme.backgroundElement }]}
        />

        <ThemedText type="small" themeColor="textSecondary">
          {t.common.noteOptional}
        </ThemedText>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder={t.common.notePlaceholder}
          style={[styles.input, { backgroundColor: theme.backgroundElement }]}
        />

        {editId === null ? (
          <ThemedView type="backgroundElement" style={styles.switchRow}>
            <View style={styles.switchText}>
              <ThemedText type="default">{t.recurring.postNow}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.recurring.postNowHint}
              </ThemedText>
            </View>
            <Switch value={postNow} onValueChange={setPostNow} trackColor={{ true: theme.accent }} />
          </ThemedView>
        ) : null}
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
  dayChip: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.three,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Spacing.four,
    padding: Spacing.three,
    marginTop: Spacing.two,
  },
  switchText: { flex: 1, gap: 2 },
  empty: { textAlign: 'center', paddingVertical: Spacing.four },
})
