import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { desc, eq, or } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { BalanceCheck } from '@/components/home-cards'
import { Money } from '@/components/money'
import { PeriodPicker } from '@/components/period-picker'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { TransactionRow } from '@/components/transaction-row'
import { TransferRow } from '@/components/transfer-row'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { deleteWallet } from '@/db/repo'
import { transactions, transfers, wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { bounds, type Gran, periodLabel } from '@/lib/date-range'

export default function WalletDetail() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const { id } = useLocalSearchParams<{ id: string }>()
  const walletId = Number(id)

  const { data: walletRows } = useLiveQuery(db.select().from(wallets).where(eq(wallets.id, walletId)), [walletId])
  const { data: txns } = useLiveQuery(
    db.select().from(transactions).where(eq(transactions.walletId, walletId)).orderBy(desc(transactions.date)),
    [walletId],
  )
  const { data: xfers } = useLiveQuery(
    db
      .select()
      .from(transfers)
      .where(or(eq(transfers.fromWalletId, walletId), eq(transfers.toWalletId, walletId)))
      .orderBy(desc(transfers.date)),
    [walletId],
  )
  const { data: allWallets } = useLiveQuery(db.select().from(wallets))
  const wallet = walletRows?.[0]

  const now = useMemo(() => new Date(), [])
  const [gran, setGran] = useState<Gran>('month')
  const [anchor, setAnchor] = useState<Date>(now)
  const [pickerOpen, setPickerOpen] = useState(false)

  // Merge transactions + transfers into one date-sorted ledger for this wallet.
  const ledger = useMemo(() => {
    const names = new Map((allWallets ?? []).map((w) => [w.id, w.name]))
    const items: (
      | { kind: 'tx'; id: number; date: number; row: typeof transactions.$inferSelect }
      | {
          kind: 'xfer'
          id: number
          date: number
          direction: 'in' | 'out'
          otherName: string
          amount: number
          note: string | null
        }
    )[] = []
    for (const x of txns ?? []) items.push({ kind: 'tx', id: x.id, date: x.date, row: x })
    for (const x of xfers ?? []) {
      const direction = x.toWalletId === walletId ? 'in' : 'out'
      const otherId = direction === 'in' ? x.fromWalletId : x.toWalletId
      items.push({
        kind: 'xfer',
        id: x.id,
        date: x.date,
        direction,
        otherName: names.get(otherId) ?? t.common.wallet,
        amount: x.amount,
        note: x.note,
      })
    }
    return items.sort((a, b) => b.date - a.date)
  }, [txns, xfers, allWallets, walletId, t])

  const periodLedger = useMemo(() => {
    const { start, end } = bounds(gran, anchor)
    return ledger.filter((i) => i.date >= start && i.date < end)
  }, [ledger, gran, anchor])

  const confirmDelete = async () => {
    if (await confirm({ title: t.wallets.delete, message: t.wallets.deleteMessage })) {
      await deleteWallet(walletId)
      router.back()
    }
  }

  if (!wallet) {
    return (
      <ThemedView style={styles.container}>
        <ThemedText style={styles.empty}>{t.wallets.notFound}</ThemedText>
      </ThemedView>
    )
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          title: wallet.name,
          headerRight: () => (
            <Pressable
              onPress={() => router.push(`/modals/wallet-form?id=${walletId}`)}
              hitSlop={14}
              accessibilityLabel={t.common.edit}>
              <MaterialCommunityIcons name="pencil" size={22} color={theme.accent} />
            </Pressable>
          ),
        }}
      />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={[styles.hero, { backgroundColor: theme.hero }]}>
          <ThemedText type="small" style={{ color: theme.heroAccent }}>
            {t.common.balance}
          </ThemedText>
          <Money
            value={wallet.balance}
            themeColor="heroText"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={styles.heroAmount}
          />

          <View style={styles.actions}>
            <Pressable
              onPress={() => router.push(`/modals/transfer-form?fromWalletId=${walletId}`)}
              style={[styles.action, { backgroundColor: theme.background }]}>
              <MaterialCommunityIcons name="swap-horizontal" size={18} color={theme.text} />
              <ThemedText style={{ fontWeight: '700', flexShrink: 1 }}>{t.common.transfer}</ThemedText>
            </Pressable>
            <Pressable
              onPress={() => router.push(`/modals/recurring-form?walletId=${walletId}`)}
              style={[styles.action, { backgroundColor: theme.background }]}>
              <MaterialCommunityIcons name="calendar-sync" size={18} color={theme.text} />
              <ThemedText style={{ fontWeight: '700', flexShrink: 1 }}>{t.wallets.recurring}</ThemedText>
            </Pressable>
          </View>
        </View>

        <BalanceCheck wallet={wallet} />

        <View style={styles.sectionHead}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            {t.activity.title}
          </ThemedText>
          <Pressable onPress={() => setPickerOpen(true)} style={styles.period} hitSlop={14}>
            <ThemedText type="default" style={{ fontWeight: '700' }}>
              {periodLabel(gran, anchor, f.lang)}
            </ThemedText>
            <MaterialCommunityIcons name="menu-down" size={18} color={theme.textSecondary} />
          </Pressable>
        </View>
        {periodLedger.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
            {t.wallets.noActivity}
          </ThemedText>
        ) : (
          <ThemedView type="backgroundElement" style={styles.card}>
            {periodLedger.map((item) =>
              item.kind === 'tx' ? (
                <TransactionRow
                  key={`tx-${item.id}`}
                  type={item.row.type}
                  amount={item.row.amount}
                  category={item.row.category}
                  note={item.row.note}
                  date={item.row.date}
                  hasReceipt={!!item.row.receipt}
                  onPress={() => router.push(`/transaction/${item.id}`)}
                />
              ) : (
                <TransferRow
                  key={`xfer-${item.id}`}
                  direction={item.direction}
                  amount={item.amount}
                  otherName={item.otherName}
                  note={item.note}
                  date={item.date}
                />
              ),
            )}
          </ThemedView>
        )}

        <Pressable onPress={confirmDelete} style={styles.deleteBtn} hitSlop={14}>
          <ThemedText type="small" style={{ color: theme.expense, fontWeight: '600' }}>
            {t.wallets.delete}
          </ThemedText>
        </Pressable>
      </ScrollView>

      <Footer>
        <Button
          label={t.home.addTransaction}
          onPress={() => router.push(`/modals/transaction-form?walletId=${walletId}`)}
        />
      </Footer>

      <PeriodPicker
        visible={pickerOpen}
        gran={gran}
        anchor={anchor}
        now={now}
        onClose={() => setPickerOpen(false)}
        onSelect={(g, a) => {
          setGran(g)
          setAnchor(a)
        }}
      />
    </ThemedView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  hero: { borderRadius: Spacing.four, padding: Spacing.four, gap: Spacing.one },
  heroAmount: { fontSize: 34, fontWeight: '700', lineHeight: 52 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, marginTop: Spacing.three },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    padding: Spacing.two,
    minHeight: 48,
    flexBasis: 'auto',
    borderRadius: Spacing.three,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.two },
  sectionTitle: { fontSize: 22, lineHeight: 34 },
  period: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  card: { borderRadius: Spacing.four, paddingHorizontal: Spacing.three, paddingVertical: Spacing.one },
  empty: { paddingVertical: Spacing.four, textAlign: 'center' },
  deleteBtn: { alignItems: 'center', paddingVertical: Spacing.three },
})
