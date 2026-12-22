import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { Image } from 'expo-image'
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { FormScreen } from '@/components/ui/form-screen'
import { Press } from '@/components/ui/press'
import { Select } from '@/components/ui/select'
import { TextInput } from '@/components/ui/text-input'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { addTransaction, finishNote, learnedCategory, updateTransaction } from '@/db/repo'
import { transactions, wallets } from '@/db/schema'
import { useCategories } from '@/hooks/use-categories'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { parseMoney } from '@/lib/format'
import { guessCategory, hasWords, parseQuick } from '@/lib/quick'
import { captureReceiptPhoto, pickReceiptFromLibrary, resolveReceipt } from '@/lib/receipt'

type Type = 'income' | 'expense'

export default function TransactionForm() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const navigation = useNavigation()
  const params = useLocalSearchParams<{
    walletId?: string
    id?: string
    quick?: string
    plain?: string
    type?: Type
    noteId?: string
  }>()
  const editId = params.id ? Number(params.id) : null
  const { data: walletRows, updatedAt } = useLiveQuery(db.select().from(wallets))
  const list = walletRows ?? []

  // When editing, load the existing row once and prefill the form from it.
  const { data: editRows } = useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(eq(transactions.id, editId ?? -1)),
    [editId],
  )
  const existing = editId !== null ? editRows?.[0] : undefined

  // A line typed on Home, such as "tea 20", fills in the form.
  const [quick] = useState(() => (params.quick ? parseQuick(params.quick, params.plain === '1') : null))
  const [type, setType] = useState<Type>(params.type ?? quick?.type ?? 'expense')
  const [amount, setAmount] = useState(quick?.amount ? f.digits(quick.amount / 100) : '')
  const [walletId, setWalletId] = useState<number | null>(params.walletId ? Number(params.walletId) : null)
  const [picked, setPicked] = useState<string | null>(null)
  const [note, setNote] = useState(quick?.note ?? '')
  const [receipt, setReceipt] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Prefill from the loaded row exactly once (avoid clobbering user edits).
  const prefilled = useRef(false)
  useEffect(() => {
    if (existing && !prefilled.current) {
      prefilled.current = true
      setType(existing.type)
      setAmount(f.digits((existing.amount / 100).toFixed(2)))
      setWalletId(existing.walletId)
      setPicked(existing.category)
      setNote(existing.note ?? '')
      setReceipt(existing.receipt ?? null)
    }
  }, [existing, f])

  useEffect(() => {
    navigation.setOptions({ title: editId !== null ? t.tx.edit : t.tx.new })
  }, [navigation, editId, t])

  const effectiveWallet = walletId ?? list[0]?.id ?? null
  const categories = useCategories()[type]
  // Until the person picks one, the note decides: what they chose for the
  // same note before, then own category names, then everyday words.
  const guess = useMemo(() => {
    const text = note.trim()
    if (!text) return 'other'
    const named = categories.find((c) => c.customId && hasWords(text, c.label))
    const word = guessCategory(text)
    return learnedCategory(type, { note: text }) ?? named?.key ?? (word?.type === type ? word.category : 'other')
  }, [note, type, categories])
  const category = picked ?? guess

  // A category just made from this form is picked at once.
  const known = useRef<Set<string> | null>(null)
  useEffect(() => {
    const made = known.current && categories.find((c) => c.customId && !known.current?.has(c.key))
    if (!made) return
    known.current = null
    setPicked(made.key)
  }, [categories])
  const newCategory = () => {
    known.current = new Set(categories.map((c) => c.key))
    router.push(`/modals/category-form?type=${type}`)
  }
  const minor = useMemo(() => parseMoney(amount), [amount])
  const canSave = minor > 0 && effectiveWallet !== null && !saving

  const save = async () => {
    if (!canSave || effectiveWallet === null) return
    setSaving(true)
    if (editId !== null) {
      await updateTransaction(editId, {
        walletId: effectiveWallet,
        type,
        amount: minor,
        category,
        note: note.trim() || null,
        receipt,
      })
    } else {
      await addTransaction({
        walletId: effectiveWallet,
        type,
        amount: minor,
        category,
        note: note.trim() || undefined,
        receipt,
      })
      await finishNote(params.noteId)
    }
    router.back()
  }

  const addReceipt = async (from: 'camera' | 'library') => {
    const uri = from === 'camera' ? await captureReceiptPhoto() : await pickReceiptFromLibrary()
    if (uri) setReceipt(uri)
  }

  if (!updatedAt) return <ThemedView style={styles.container} />

  if (list.length === 0) {
    return (
      <ThemedView style={styles.container}>
        <View style={styles.content}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
            {t.wallets.needWalletTx}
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
        {/* income / expense toggle */}
        <View style={[styles.segment, { backgroundColor: theme.backgroundElement }]}>
          {(['expense', 'income'] as Type[]).map((k) => (
            <Press
              key={k}
              onPress={() => {
                if (k === type) return
                setType(k)
                setPicked(null)
                known.current = null
              }}
              style={[
                styles.segItem,
                type === k && { backgroundColor: k === 'income' ? theme.income : theme.expense },
              ]}>
              <ThemedText style={{ color: type === k ? theme.onAccent : theme.text, fontWeight: '700' }}>
                {k === 'income' ? t.common.income : t.common.expense}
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
          autoFocus={editId === null && !quick?.amount}
          style={[styles.amount, { backgroundColor: theme.backgroundElement }]}
        />

        <ThemedText type="small" themeColor="textSecondary">
          {t.common.wallet}
        </ThemedText>
        <View style={styles.chips}>
          {list.map((w) => (
            <Press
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
            </Press>
          ))}
        </View>

        <ThemedText type="small" themeColor="textSecondary">
          {t.common.category}
        </ThemedText>
        <Select
          title={t.common.category}
          options={categories}
          value={category}
          onChange={setPicked}
          action={{ label: t.category.add, onPress: newCategory }}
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

        <ThemedText type="small" themeColor="textSecondary">
          {t.tx.receiptOptional}
        </ThemedText>
        {receipt ? (
          <View style={styles.receiptRow}>
            <Press onPress={() => router.push(`/modals/receipt?uri=${encodeURIComponent(receipt)}`)}>
              <Image source={{ uri: resolveReceipt(receipt) }} style={styles.receiptThumb} contentFit="cover" />
            </Press>
            <Press onPress={() => setReceipt(null)} hitSlop={14} style={styles.receiptRemove}>
              <MaterialCommunityIcons name="trash-can-outline" size={18} color={theme.expense} />
              <ThemedText type="small" style={{ color: theme.expense, fontWeight: '600' }}>
                {t.tx.remove}
              </ThemedText>
            </Press>
          </View>
        ) : (
          <View style={styles.receiptRow}>
            <Press
              onPress={() => addReceipt('camera')}
              style={[styles.receiptBtn, { backgroundColor: theme.backgroundElement }]}>
              <MaterialCommunityIcons name="camera-outline" size={18} color={theme.text} />
              <ThemedText type="small" style={{ fontWeight: '600' }}>
                {t.tx.takePhoto}
              </ThemedText>
            </Press>
            <Press
              onPress={() => addReceipt('library')}
              style={[styles.receiptBtn, { backgroundColor: theme.backgroundElement }]}>
              <MaterialCommunityIcons name="image-outline" size={18} color={theme.text} />
              <ThemedText type="small" style={{ fontWeight: '600' }}>
                {t.tx.choose}
              </ThemedText>
            </Press>
          </View>
        )}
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
  receiptRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, marginBottom: Spacing.two },
  receiptBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
  },
  receiptThumb: { width: 64, height: 64, borderRadius: Spacing.two },
  receiptRemove: { flexDirection: 'row', alignItems: 'center', gap: Spacing.half },
})
