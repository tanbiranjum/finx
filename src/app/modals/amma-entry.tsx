import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { desc } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { ThemedText } from '@/components/themed-text'
import { Page } from '@/components/ui/kit'
import { TextInput } from '@/components/ui/text-input'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { addTransaction } from '@/db/repo'
import { transactions, wallets } from '@/db/schema'
import { useCategories } from '@/hooks/use-categories'
import { usePreferences, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import type { WalletIconName } from '@/lib/categories'
import { parseMoney } from '@/lib/format'
import { takaInWords } from '@/lib/words'

const CHOICES = {
  expense: ['groceries', 'health', 'transport', 'bills', 'family', 'other'],
  income: ['remittance', 'salary', 'rental', 'other'],
}

/** Amma mode: how much, and for what. Nothing else. */
export default function AmmaEntry() {
  const theme = useTheme()
  const t = useT()
  const router = useRouter()
  const { currency } = usePreferences()
  const categories = useCategories()
  const type = useLocalSearchParams<{ type: 'income' | 'expense' }>().type === 'income' ? 'income' : 'expense'
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  // The wallet used last, read once: an SMS that comes in now must not change the choice.
  const [usual] = useState(
    () => db.select().from(transactions).orderBy(desc(transactions.id)).limit(1).get()?.walletId ?? null,
  )
  const [text, setText] = useState('')
  const [category, setCategory] = useState('other')
  const [picked, setPicked] = useState<number | null>(null)
  const [saved, setSaved] = useState(false)
  const amount = parseMoney(text)
  const walletId = picked ?? usual ?? walletRows[0]?.id

  const save = async () => {
    if (walletId === undefined) return
    setSaved(true)
    await addTransaction({ walletId, type, amount, category })
    router.back()
  }

  const choice = (key: string | number, icon: WalletIconName | null, label: string, on: boolean, press: () => void) => (
    <Pressable
      key={key}
      onPress={press}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      style={[styles.choice, { backgroundColor: on ? theme.accent : theme.backgroundElement }]}>
      {icon ? <MaterialCommunityIcons name={icon} size={34} color={on ? theme.onAccent : theme.accent} /> : null}
      <ThemedText style={[styles.choiceText, { color: on ? theme.onAccent : theme.text }]}>{label}</ThemedText>
    </Pressable>
  )

  return (
    <Page
      title={type === 'income' ? t.amma.got : t.amma.spent}
      action={{ label: t.common.save, onPress: save, disabled: !amount || walletId === undefined || saved }}>
      <ThemedText style={styles.question}>{t.amma.howMuch}</ThemedText>
      <TextInput
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        autoFocus
        accessibilityLabel={t.amma.howMuch}
        style={[styles.amount, { backgroundColor: theme.backgroundElement, color: theme.text }]}
      />
      {amount > 0 && currency === 'BDT' ? <ThemedText style={styles.words}>{takaInWords(amount)}</ThemedText> : null}
      <ThemedText style={styles.question}>{type === 'income' ? t.amma.fromWhere : t.amma.forWhat}</ThemedText>
      <View style={styles.grid}>
        {CHOICES[type].map((key) =>
          choice(key, categories.icon(key), categories.label(key), category === key, () => setCategory(key)),
        )}
      </View>
      {walletRows.length > 1 ? (
        <>
          <ThemedText style={styles.question}>{t.amma.where}</ThemedText>
          <View style={styles.grid}>
            {walletRows.map((w) => choice(w.id, null, w.name, w.id === walletId, () => setPicked(w.id)))}
          </View>
        </>
      ) : null}
    </Page>
  )
}

const styles = StyleSheet.create({
  question: { fontSize: 26, lineHeight: 40, fontWeight: '700' },
  amount: {
    fontSize: 44,
    lineHeight: 64,
    minHeight: 88,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    fontWeight: '700',
  },
  words: { fontSize: 22, lineHeight: 36 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  choice: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 88,
    borderRadius: Spacing.three,
    padding: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceText: { fontSize: 22, lineHeight: 36, fontWeight: '700', textAlign: 'center' },
})
