import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'
import { ScrollView, StyleSheet, Switch, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { deleteRecurring, setRecurringActive } from '@/db/repo'
import { recurring, wallets } from '@/db/schema'
import { useCategories } from '@/hooks/use-categories'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { scheduleLabel } from '@/lib/recurrence'

export default function RecurringScreen() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const categories = useCategories()
  const router = useRouter()
  const confirm = useConfirm()

  const { data: rules } = useLiveQuery(db.select().from(recurring))
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  const walletName = (id: number) => walletRows?.find((w) => w.id === id)?.name ?? t.common.wallet
  const list = rules ?? []

  const remove = async (id: number) => {
    const ok = await confirm({
      title: t.recurring.delete,
      message: t.recurring.deleteMessage,
    })
    if (ok) await deleteRecurring(id)
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <ThemedText type="small" themeColor="textSecondary">
          {t.recurring.intro}
        </ThemedText>

        {list.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
            {t.recurring.empty}
          </ThemedText>
        ) : (
          list.map((r) => {
            const color = r.type === 'income' ? theme.income : theme.expense
            const sign = r.type === 'income' ? '+' : '−'
            return (
              <ThemedView key={r.id} type="backgroundElement" style={[styles.card, !r.active && styles.dim]}>
                <Press style={styles.row} onPress={() => router.push(`/modals/recurring-form?id=${r.id}`)}>
                  <View style={styles.flex}>
                    <ThemedText type="default" numberOfLines={1}>
                      {r.note?.trim() || categories.label(r.category)}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {scheduleLabel(r.frequency, r.interval, r, f.lang)} · {walletName(r.walletId)}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {r.active ? t.recurring.next(f.date(r.nextRun)) : t.recurring.paused}
                    </ThemedText>
                  </View>
                  <ThemedText type="default" style={{ color, fontWeight: '700' }}>
                    {sign}
                    {f.money(r.amount)}
                  </ThemedText>
                </Press>
                <View style={styles.actions}>
                  <Switch
                    value={!!r.active}
                    onValueChange={(on) => setRecurringActive(r.id, on)}
                    trackColor={{ true: theme.accent }}
                  />
                  <Press onPress={() => remove(r.id)} hitSlop={14} style={styles.delete}>
                    <MaterialCommunityIcons name="trash-can-outline" size={18} color={theme.expense} />
                    <ThemedText type="small" style={{ color: theme.expense, fontWeight: '600' }}>
                      {t.common.delete}
                    </ThemedText>
                  </Press>
                </View>
              </ThemedView>
            )
          })
        )}
      </ScrollView>
      <Footer>
        <Button label={t.recurring.new} onPress={() => router.push('/modals/recurring-form')} />
      </Footer>
    </ThemedView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.two, paddingBottom: Spacing.six },
  card: { borderRadius: Spacing.four, padding: Spacing.three, gap: Spacing.two },
  dim: { opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  delete: { flexDirection: 'row', alignItems: 'center', gap: Spacing.half },
  empty: { textAlign: 'center', paddingVertical: Spacing.four },
})
