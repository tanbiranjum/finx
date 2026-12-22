import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Icon } from '@/components/ui/icon'
import { Press } from '@/components/ui/press'
import { TextInput } from '@/components/ui/text-input'
import { Spacing } from '@/constants/theme'
import { addRecord, addTransaction, deleteTransaction } from '@/db/repo'
import type { Recurring, Transaction } from '@/db/schema'
import { useCategories } from '@/hooks/use-categories'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { frequentEntries } from '@/lib/quick'

/** Home: write an entry in one line, or repeat a common one with one tap. */
export function QuickAdd({ entries, rules }: { entries: Transaction[]; rules: Recurring[] }) {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const categories = useCategories()
  const [text, setText] = useState('')
  const [added, setAdded] = useState<{ id: number; label: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const submit = () => {
    if (!text.trim()) return
    router.push(`/modals/transaction-form?quick=${encodeURIComponent(text)}`)
    setText('')
  }

  const keep = async () => {
    const note = text.trim()
    if (!note) return
    setText('')
    await addRecord({ kind: 'note', data: { text: note } })
  }

  const labelOf = (e: Transaction) => `${e.note?.trim() || categories.label(e.category)} ${f.money(e.amount)}`

  const repeat = async (e: Transaction) => {
    const id = await addTransaction({
      walletId: e.walletId,
      type: e.type,
      amount: e.amount,
      category: e.category,
      note: e.note ?? undefined,
    })
    clearTimeout(timer.current)
    setAdded({ id, label: labelOf(e) })
    timer.current = setTimeout(() => setAdded(null), 8000)
  }

  const common = frequentEntries(entries, rules)

  return (
    <View style={styles.box}>
      <View style={[styles.field, { backgroundColor: theme.backgroundElement }]}>
        <MaterialCommunityIcons name="lightning-bolt-outline" size={20} color={theme.accent} />
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={submit}
          placeholder={t.quick.placeholder}
          accessibilityLabel={t.quick.label}
          returnKeyType="go"
          style={styles.input}
        />
        {text.trim() ? (
          <>
            <Press
              onPress={keep}
              accessibilityRole="button"
              accessibilityLabel={t.notes.keep}
              style={[styles.go, { backgroundColor: theme.backgroundSelected }]}>
              <MaterialCommunityIcons name="note-plus-outline" size={22} color={theme.text} />
            </Press>
            <Press
              onPress={submit}
              accessibilityRole="button"
              accessibilityLabel={t.common.next}
              style={[styles.go, { backgroundColor: theme.accent }]}>
              <MaterialCommunityIcons name="arrow-right" size={22} color={theme.onAccent} />
            </Press>
          </>
        ) : null}
      </View>

      {added ? (
        <View style={[styles.added, { backgroundColor: theme.backgroundSelected }]} accessibilityLiveRegion="polite">
          <ThemedText type="small" style={styles.flex}>
            {t.quick.added(added.label)}
          </ThemedText>
          <Press
            onPress={async () => {
              setAdded(null)
              await deleteTransaction(added.id)
            }}
            accessibilityRole="button"
            style={styles.undo}>
            <ThemedText type="smallBold" themeColor="accent">
              {t.notifications.undo}
            </ThemedText>
          </Press>
        </View>
      ) : common.length ? (
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}>
          {common.map((e) => (
            <Press
              key={e.id}
              onPress={() => repeat(e)}
              accessibilityRole="button"
              accessibilityLabel={t.quick.addAgain(labelOf(e))}
              style={[styles.chip, { backgroundColor: theme.backgroundElement }]}>
              <Icon name={categories.icon(e.category)} size={18} color={theme.accent} />
              <ThemedText type="smallBold">{labelOf(e)}</ThemedText>
            </Press>
          ))}
        </ScrollView>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: Spacing.two },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 56,
    borderRadius: Spacing.three,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.one,
  },
  input: { flex: 1, minWidth: 0, minHeight: 52, fontSize: 16 },
  go: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  chips: { gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 48,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.four,
  },
  added: { flexDirection: 'row', alignItems: 'center', borderRadius: Spacing.three, paddingLeft: Spacing.three },
  flex: { flex: 1 },
  undo: { minHeight: 48, justifyContent: 'center', paddingHorizontal: Spacing.three },
})
