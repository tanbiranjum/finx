import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { desc, gte } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { BalanceHero } from '@/components/balance-hero'
import { EmptyState } from '@/components/empty-state'
import { BalanceCheck, KhataCard, NotesCard, SafeCard } from '@/components/home-cards'
import { Money } from '@/components/money'
import { QuickActions } from '@/components/quick-actions'
import { QuickAdd } from '@/components/quick-add'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { TransactionRow } from '@/components/transaction-row'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { recurring, transactions, wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import { monthRange } from '@/lib/budget'
import { dayLabel, groupByDay } from '@/lib/date-range'

const DAY = 24 * 60 * 60 * 1000

export default function Dashboard() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const todayStart = useToday()
  const { data: walletRows, updatedAt: walletsReady } = useLiveQuery(db.select().from(wallets))
  // Ninety days: enough to find common entries, and it includes this month.
  const { data: latest } = useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(gte(transactions.date, todayStart - 90 * DAY))
      .orderBy(desc(transactions.date)),
    [todayStart],
  )
  const { data: rules } = useLiveQuery(db.select().from(recurring))
  const { data: recent, updatedAt } = useLiveQuery(
    db.select().from(transactions).orderBy(desc(transactions.date)).limit(6),
  )
  const recentGroups = useMemo(() => groupByDay(recent), [recent])

  const { start } = monthRange(todayStart)
  const month = (type: 'income' | 'expense') =>
    latest.filter((x) => x.type === type && x.date >= start).reduce((s, x) => s + x.amount, 0)

  const monthCard = (type: 'income' | 'expense') => (
    // 24 is about 14% in hex.
    <Press
      onPress={() => router.push('/reports')}
      accessibilityRole="button"
      style={[styles.month, { backgroundColor: `${theme[type]}24` }]}>
      <View style={styles.monthHead}>
        <View style={[styles.arrow, { backgroundColor: theme[type] }]}>
          <MaterialCommunityIcons
            name={type === 'income' ? 'arrow-bottom-left' : 'arrow-top-right'}
            size={16}
            color={theme.onAccent}
          />
        </View>
        <ThemedText type="small" numberOfLines={2} style={styles.shrink}>
          {type === 'income' ? t.home.monthIncome : t.home.monthSpent}
        </ThemedText>
      </View>
      <Money hideable short value={month(type)} numberOfLines={1} adjustsFontSizeToFit style={styles.monthValue} />
    </Press>
  )

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <View style={styles.body}>
          <BalanceHero wallets={walletRows} />
          {walletsReady && !walletRows.length ? (
            <EmptyState
              icon="wallet-plus-outline"
              title={t.home.start}
              message={t.home.startHint}
              actionLabel={t.home.addWallet}
              onAction={() => router.push('/modals/wallet-form')}
            />
          ) : null}
          <View style={styles.months}>
            {monthCard('income')}
            {monthCard('expense')}
          </View>
          <KhataCard />
          <QuickActions />
          {walletRows.length ? <QuickAdd entries={latest} rules={rules.filter((r) => r.active)} /> : null}
          <SafeCard entries={latest} rules={rules} />
          {walletRows.map((w) => (
            <BalanceCheck key={w.id} wallet={w} />
          ))}
          <NotesCard />

          <View style={styles.sectionHead}>
            <ThemedText type="subtitle" style={styles.sectionTitle}>
              {t.home.recent}
            </ThemedText>
            <Press onPress={() => router.navigate('/(tabs)/activity')} accessibilityRole="button" style={styles.seeAll}>
              <ThemedText type="smallBold" themeColor="accent">
                {t.home.seeAll}
              </ThemedText>
            </Press>
          </View>

          {!updatedAt ? null : recent.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
              {t.home.empty}
            </ThemedText>
          ) : (
            recentGroups.map(([day, items]) => (
              <View key={day} style={styles.group}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.groupLabel}>
                  {dayLabel(day, todayStart, f.lang)}
                </ThemedText>
                <ThemedView type="backgroundElement" style={styles.card}>
                  {items.map((t) => (
                    <TransactionRow
                      key={t.id}
                      type={t.type}
                      amount={t.amount}
                      category={t.category}
                      note={t.note}
                      date={t.date}
                      hasReceipt={!!t.receipt}
                      onPress={() => router.push(`/transaction/${t.id}`)}
                    />
                  ))}
                </ThemedView>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, paddingBottom: Spacing.five },
  body: { gap: Spacing.three },
  months: { flexDirection: 'row', gap: 12 },
  month: { flex: 1, borderRadius: 20, padding: 12, gap: Spacing.one, justifyContent: 'space-between' },
  monthHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  arrow: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  monthValue: { fontSize: 20, lineHeight: 32, fontWeight: '700' },
  shrink: { flexShrink: 1 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  seeAll: { minHeight: 48, justifyContent: 'center', paddingHorizontal: Spacing.two },
  sectionTitle: { fontSize: 22, lineHeight: 34 },
  card: { borderRadius: Spacing.four, paddingHorizontal: Spacing.three, paddingVertical: Spacing.one },
  group: { gap: Spacing.one },
  groupLabel: { marginLeft: Spacing.one },
  empty: { paddingVertical: Spacing.four, textAlign: 'center' },
})
