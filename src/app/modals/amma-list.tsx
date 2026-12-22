import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { desc } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { ThemedText } from '@/components/themed-text'
import { Page } from '@/components/ui/kit'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { deleteTransaction } from '@/db/repo'
import { transactions } from '@/db/schema'
import { useCategories } from '@/hooks/use-categories'
import { useFormat, usePreferences, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import { dayLabel, dayStart } from '@/lib/date-range'
import { hiddenMoney } from '@/lib/format'

/** Amma mode: the last entries in large text, each with a delete button. */
export default function AmmaList() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const confirm = useConfirm()
  const today = useToday()
  const categories = useCategories()
  const { hideAmounts, currency } = usePreferences()
  const { data, updatedAt } = useLiveQuery(
    db.select().from(transactions).orderBy(desc(transactions.date), desc(transactions.id)).limit(20),
  )

  return (
    <Page title={t.amma.list}>
      {updatedAt && !data.length ? <ThemedText style={styles.name}>{t.amma.empty}</ThemedText> : null}
      {data.map((x) => {
        const name = x.note?.trim() || categories.label(x.category)
        const amount = hideAmounts ? hiddenMoney(currency) : f.money(x.amount)
        const remove = async () => {
          const ok = await confirm({ title: t.amma.remove, message: `${name}, ${amount}` })
          if (ok) await deleteTransaction(x.id)
        }
        return (
          <View key={x.id} style={[styles.row, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.text}>
              <ThemedText style={styles.name}>{name}</ThemedText>
              <ThemedText style={styles.amount} themeColor={x.type === 'income' ? 'positive' : 'expense'}>
                {x.type === 'income' ? t.amma.in : t.amma.out} {amount}
              </ThemedText>
              <ThemedText style={styles.day} themeColor="textSecondary">
                {dayLabel(dayStart(x.date), today, f.lang)}
              </ThemedText>
            </View>
            <Press
              onPress={remove}
              accessibilityRole="button"
              accessibilityLabel={`${t.common.delete}: ${name}`}
              style={styles.remove}>
              <MaterialCommunityIcons name="trash-can-outline" size={32} color={theme.expense} />
            </Press>
          </View>
        )
      })}
    </Page>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: Spacing.three, padding: Spacing.three },
  text: { flex: 1 },
  name: { fontSize: 24, lineHeight: 38, fontWeight: '700' },
  amount: { fontSize: 26, lineHeight: 42, fontWeight: '700' },
  day: { fontSize: 18, lineHeight: 30 },
  remove: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
})
