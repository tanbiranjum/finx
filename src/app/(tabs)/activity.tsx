import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { desc, eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { EmptyState } from '@/components/empty-state'
import { Money } from '@/components/money'
import { PeriodPicker } from '@/components/period-picker'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { TransactionRow } from '@/components/transaction-row'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { TextInput } from '@/components/ui/text-input'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { transactions, wallets } from '@/db/schema'
import { useCategories } from '@/hooks/use-categories'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import type { WalletIconName } from '@/lib/categories'
import { bounds, dayLabel, type Gran, groupByDay, periodLabel, shiftAnchor } from '@/lib/date-range'
import { searchedAmount } from '@/lib/quick'

type Filter = 'all' | 'income' | 'expense'

export default function ActivityScreen() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const categories = useCategories()
  const allCategories = [...categories.expense, ...categories.income].filter(
    (c, i, a) => a.findIndex((x) => x.key === c.key) === i,
  )
  const router = useRouter()
  const typeLabel: Record<Filter, string> = { all: t.common.all, income: t.common.income, expense: t.common.expense }
  const now = useMemo(() => new Date(), [])
  const todayStart = useMemo(() => {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    return d.getTime()
  }, [now])

  const [filter, setFilter] = useState<Filter>('all')
  const [category, setCategory] = useState<string | null>(null)
  const [walletIds, setWalletIds] = useState<number[]>([])
  const [query, setQuery] = useState('')
  const [gran, setGran] = useState<Gran>('month')
  const [anchor, setAnchor] = useState<Date>(now)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)

  const { data: walletList } = useLiveQuery(
    db.select({ id: wallets.id, name: wallets.name, color: wallets.color, icon: wallets.icon }).from(wallets),
  )

  const { data, updatedAt } = useLiveQuery(
    db
      .select({
        id: transactions.id,
        type: transactions.type,
        amount: transactions.amount,
        category: transactions.category,
        note: transactions.note,
        receipt: transactions.receipt,
        date: transactions.date,
        walletId: transactions.walletId,
        walletName: wallets.name,
      })
      .from(transactions)
      .leftJoin(wallets, eq(transactions.walletId, wallets.id))
      .orderBy(desc(transactions.date)),
  )

  const q = query.trim().toLowerCase().normalize('NFC')
  const searching = q.length > 0

  // Searching looks at every date, so an old entry is easy to find.
  const inRange = useMemo(() => {
    if (searching) return data ?? []
    const { start, end } = bounds(gran, anchor)
    return (data ?? []).filter((t) => t.date >= start && t.date < end)
  }, [data, gran, anchor, searching])

  // A wallet deleted while selected must not keep filtering the list.
  const activeWallets = walletIds.filter((id) => walletList?.some((w) => w.id === id))

  const number = searchedAmount(q)
  const rows = inRange.filter((x) => {
    if (filter !== 'all' && x.type !== filter) return false
    if (category && x.category !== category) return false
    if (activeWallets.length && !activeWallets.includes(x.walletId)) return false
    if (q) {
      const hay = `${x.note ?? ''} ${categories.label(x.category)} ${x.walletName ?? ''}`.toLowerCase().normalize('NFC')
      const amount = (x.amount / 100).toFixed(2)
      if (!hay.includes(q) && !(number && amount.startsWith(number))) return false
    }
    return true
  })

  const shown = searching ? rows : inRange
  const income = shown.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const spent = shown.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)

  const groups = useMemo(() => groupByDay(rows), [rows])

  const toggleWallet = (id: number) =>
    setWalletIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  const canStep = gran !== 'all'
  const filterActive = filter !== 'all' || category !== null

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.header}>
        {/* search + period */}
        <View style={styles.topRow}>
          <View style={[styles.search, { backgroundColor: theme.backgroundElement }]}>
            <MaterialCommunityIcons name="magnify" size={18} color={theme.textSecondary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t.activity.search}
              style={styles.searchInput}
            />
            {query.length ? (
              <Pressable
                onPress={() => setQuery('')}
                hitSlop={16}
                accessibilityRole="button"
                accessibilityLabel={t.activity.clearSearch}>
                <MaterialCommunityIcons name="close-circle" size={16} color={theme.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={() => setFilterOpen(true)}
            accessibilityLabel={t.activity.filter}
            style={[styles.filterBtn, { backgroundColor: theme.backgroundElement }]}>
            <MaterialCommunityIcons name="filter-variant" size={20} color={theme.text} />
            {filterActive ? <View style={[styles.filterDot, { backgroundColor: theme.expense }]} /> : null}
          </Pressable>
        </View>

        {searching ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t.activity.searchingAll}
          </ThemedText>
        ) : (
          <View style={styles.topRow}>
            <Pressable onPress={() => setPickerOpen(true)} style={styles.period}>
              <ThemedText type="default" style={{ fontWeight: '700' }}>
                {periodLabel(gran, anchor, f.lang)}
              </ThemedText>
              <MaterialCommunityIcons name="menu-down" size={18} color={theme.textSecondary} />
            </Pressable>
            <View style={styles.flex} />
            <Pressable
              onPress={() => canStep && setAnchor((a) => shiftAnchor(gran, a, -1))}
              accessibilityLabel={t.common.previous}
              disabled={!canStep}
              hitSlop={6}
              style={[styles.arrow, { backgroundColor: theme.backgroundElement, opacity: canStep ? 1 : 0.3 }]}>
              <MaterialCommunityIcons name="chevron-left" size={22} color={theme.text} />
            </Pressable>
            <Pressable
              onPress={() => canStep && setAnchor((a) => shiftAnchor(gran, a, 1))}
              accessibilityLabel={t.common.next}
              disabled={!canStep}
              hitSlop={6}
              style={[styles.arrow, { backgroundColor: theme.backgroundElement, opacity: canStep ? 1 : 0.3 }]}>
              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.text} />
            </Pressable>
          </View>
        )}

        {/* filter chips */}
        {(walletList ?? []).length > 1 || category ? (
          <View style={styles.chipsRow}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
              style={styles.chipsScroll}>
              {(walletList ?? []).map((w) => {
                const active = walletIds.includes(w.id)
                return (
                  <Pressable
                    key={w.id}
                    onPress={() => toggleWallet(w.id)}
                    style={[
                      styles.chip,
                      { backgroundColor: theme.backgroundElement, borderColor: active ? w.color : 'transparent' },
                    ]}>
                    <MaterialCommunityIcons name={w.icon as WalletIconName} size={16} color={w.color} />
                    <ThemedText type="small" style={{ fontWeight: '600' }}>
                      {w.name}
                    </ThemedText>
                  </Pressable>
                )
              })}
              {category ? (
                <Pressable
                  onPress={() => setCategory(null)}
                  style={[styles.chip, { backgroundColor: theme.backgroundElement, borderColor: theme.accent }]}>
                  <ThemedText type="small" style={{ fontWeight: '600' }}>
                    {categories.label(category)}
                  </ThemedText>
                  <MaterialCommunityIcons name="close" size={14} color={theme.textSecondary} />
                </Pressable>
              ) : null}
            </ScrollView>
          </View>
        ) : null}
      </SafeAreaView>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* income / expense for the period + reports shortcut */}
        <View style={styles.summary}>
          <View style={styles.summaryGroup}>
            <View style={styles.summaryCol}>
              <ThemedText type="small" themeColor="textSecondary">
                {t.common.income}
              </ThemedText>
              <Money value={income} showPlus themeColor="income" type="smallBold" />
            </View>
            <View style={styles.summaryCol}>
              <ThemedText type="small" themeColor="textSecondary">
                {t.common.expense}
              </ThemedText>
              <Money value={-spent} themeColor="expense" type="smallBold" />
            </View>
          </View>
          <Pressable
            onPress={() => router.push('/reports')}
            accessibilityLabel={t.activity.reports}
            hitSlop={14}
            style={[styles.insights, { backgroundColor: theme.backgroundElement }]}>
            <MaterialCommunityIcons name="chart-box-outline" size={22} color={theme.accent} />
          </Pressable>
        </View>

        {!updatedAt ? null : rows.length === 0 ? (
          <EmptyState
            icon="swap-horizontal"
            title={t.activity.emptyTitle}
            message={t.activity.emptyMessage}
            actionLabel={t.activity.add}
            onAction={() => router.push('/modals/transaction-form')}
          />
        ) : (
          groups.map(([day, items]) => (
            <View key={day} style={styles.group}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.groupLabel}>
                {dayLabel(day, todayStart, f.lang)}
              </ThemedText>
              <ThemedView type="backgroundElement" style={styles.card}>
                {items.map((x) => (
                  <TransactionRow
                    key={x.id}
                    type={x.type}
                    amount={x.amount}
                    category={x.category}
                    note={x.note}
                    date={x.date}
                    subtitle={x.walletName ?? undefined}
                    hasReceipt={!!x.receipt}
                    onPress={() => router.push(`/transaction/${x.id}`)}
                  />
                ))}
              </ThemedView>
            </View>
          ))
        )}
      </ScrollView>

      {rows.length ? (
        <Footer inTabs>
          <Button label={t.activity.add} onPress={() => router.push('/modals/transaction-form')} />
        </Footer>
      ) : null}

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

      {/* type + category filter */}
      <Modal visible={filterOpen} transparent animationType="fade" onRequestClose={() => setFilterOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setFilterOpen(false)}>
          <Pressable style={[styles.menu, { backgroundColor: theme.backgroundElement }]} onPress={() => {}}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.menuTitle}>
              {t.activity.type}
            </ThemedText>
            <View style={styles.segment}>
              {(['all', 'income', 'expense'] as Filter[]).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => setFilter(k)}
                  style={[styles.segmentItem, { backgroundColor: filter === k ? theme.accent : theme.background }]}>
                  <ThemedText
                    type="small"
                    style={{ color: filter === k ? theme.onAccent : theme.text, fontWeight: '700' }}>
                    {typeLabel[k]}
                  </ThemedText>
                </Pressable>
              ))}
            </View>

            <ThemedText type="small" themeColor="textSecondary" style={styles.menuTitle}>
              {t.common.category}
            </ThemedText>
            <ScrollView style={styles.catScroll} contentContainerStyle={styles.catWrap}>
              <Pressable
                onPress={() => setCategory(null)}
                style={[styles.catChip, { backgroundColor: category === null ? theme.accent : theme.background }]}>
                <ThemedText
                  type="small"
                  style={{ color: category === null ? theme.onAccent : theme.text, fontWeight: '600' }}>
                  {t.common.all}
                </ThemedText>
              </Pressable>
              {allCategories.map((c) => (
                <Pressable
                  key={c.key}
                  onPress={() => setCategory(c.key)}
                  style={[
                    styles.catChip,
                    {
                      backgroundColor: category === c.key ? theme.accent : theme.background,
                    },
                  ]}>
                  <MaterialCommunityIcons
                    name={c.icon}
                    size={14}
                    color={category === c.key ? theme.onAccent : theme.textSecondary}
                  />
                  <ThemedText
                    type="small"
                    style={{ color: category === c.key ? theme.onAccent : theme.text, fontWeight: '600' }}>
                    {categories.label(c.key)}
                  </ThemedText>
                </Pressable>
              ))}
            </ScrollView>

            <Pressable onPress={() => setFilterOpen(false)} style={[styles.doneBtn, { backgroundColor: theme.accent }]}>
              <ThemedText type="default" style={{ color: theme.onAccent, fontWeight: '700' }}>
                {t.common.done}
              </ThemedText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </ThemedView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: Spacing.three, paddingTop: Spacing.one, gap: Spacing.two },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    height: 48,
    borderRadius: 16,
    paddingHorizontal: Spacing.three,
  },
  flex: { flex: 1 },
  searchInput: { flex: 1, fontSize: 14, padding: 0 },
  period: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 1, paddingHorizontal: Spacing.one },
  arrow: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  chipsRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chipsScroll: { flex: 1 },
  chips: { gap: Spacing.two, paddingRight: Spacing.two, alignItems: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
  },
  filterBtn: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  filterDot: { position: 'absolute', top: 7, right: 7, width: 8, height: 8, borderRadius: 4 },
  content: { padding: Spacing.three, paddingBottom: Spacing.six, gap: Spacing.three },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryGroup: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.four },
  summaryCol: { gap: 2 },
  insights: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  group: { gap: Spacing.one },
  groupLabel: { marginLeft: Spacing.one },
  card: { borderRadius: Spacing.four, paddingHorizontal: Spacing.three, paddingVertical: Spacing.one },
  menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: Spacing.five },
  menu: {
    borderRadius: Spacing.four,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  menuTitle: { marginTop: Spacing.one },
  segment: { flexDirection: 'row', gap: Spacing.one },
  segmentItem: { flex: 1, minHeight: 48, justifyContent: 'center', borderRadius: 16, alignItems: 'center' },
  catScroll: { maxHeight: 320 },
  catWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    minHeight: 48,
    borderRadius: 24,
  },
  doneBtn: { marginTop: Spacing.two, minHeight: 48, justifyContent: 'center', borderRadius: 16, alignItems: 'center' },
})
