import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { desc, gte } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { Link, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import {
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { BalanceCheck, KhataCard, NotesCard, SafeCard } from '@/components/home-cards'
import { Money } from '@/components/money'
import { QuickAdd } from '@/components/quick-add'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { ToolTiles } from '@/components/tool-tiles'
import { TransactionRow } from '@/components/transaction-row'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { setSetting } from '@/db/repo'
import { recurring, transactions, wallets } from '@/db/schema'
import { useFormat, usePreferences, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import { monthRange } from '@/lib/budget'
import { readableOn } from '@/lib/color'
import { dayLabel, groupByDay } from '@/lib/date-range'
import { PREF_KEYS } from '@/lib/preferences'

const DAY = 24 * 60 * 60 * 1000

type Card = {
  key: string
  walletId?: number
  label: string
  bg: string
  text: string
  accent: string // muted label color
  iconBg: string
  balance: number
  income: number
  spend: number
}

export default function Dashboard() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const { hideAmounts } = usePreferences()
  const todayStart = useToday()
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  // Ninety days: enough to find common entries, and it includes this month.
  const { data: latest } = useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(gte(transactions.date, todayStart - 90 * DAY))
      .orderBy(desc(transactions.date)),
    [todayStart],
  )
  const monthTxns = useMemo(() => {
    const { start } = monthRange(todayStart)
    return latest.filter((x) => x.date >= start)
  }, [latest, todayStart])
  const { data: rules } = useLiveQuery(db.select().from(recurring))
  const { data: recent, updatedAt } = useLiveQuery(
    db.select().from(transactions).orderBy(desc(transactions.date)).limit(6),
  )

  const total = (walletRows ?? []).reduce((s, w) => s + w.balance, 0)
  const income = (monthTxns ?? []).filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const spend = (monthTxns ?? []).filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)

  const recentGroups = useMemo(() => groupByDay(recent ?? []), [recent])

  const [cardWidth, setCardWidth] = useState(0)
  const [page, setPage] = useState(0)

  // Total card first, then one tinted card per wallet with its own month stats.
  const cards = useMemo<Card[]>(() => {
    const perWallet = new Map<number, { income: number; spend: number }>()
    for (const t of monthTxns ?? []) {
      const s = perWallet.get(t.walletId) ?? { income: 0, spend: 0 }
      if (t.type === 'income') s.income += t.amount
      else s.spend += t.amount
      perWallet.set(t.walletId, s)
    }
    const totalCard: Card = {
      key: 'total',
      label: t.home.totalBalance,
      bg: theme.hero,
      text: theme.heroText,
      accent: theme.heroAccent,
      iconBg: theme.background,
      balance: total,
      income,
      spend,
    }
    const walletCards: Card[] = (walletRows ?? []).map((w) => {
      const s = perWallet.get(w.id) ?? { income: 0, spend: 0 }
      const text = readableOn(w.color)
      const onWhite = text === '#ffffff'
      return {
        key: `w${w.id}`,
        walletId: w.id,
        label: w.name,
        bg: w.color,
        text,
        accent: text,
        iconBg: onWhite ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.12)',
        balance: w.balance,
        income: s.income,
        spend: s.spend,
      }
    })
    return [totalCard, ...walletCards]
  }, [walletRows, monthTxns, total, income, spend, theme, t])

  // Cards are narrower than the viewport so the next one peeks on the right.
  const CARD_GAP = Spacing.three
  const onCarouselLayout = (e: LayoutChangeEvent) => setCardWidth(Math.round(e.nativeEvent.layout.width * 0.84))
  const snap = cardWidth + CARD_GAP
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (snap > 0) setPage(Math.round(e.nativeEvent.contentOffset.x / snap))
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <SafeAreaView edges={['top']} style={styles.body}>
          {/* Swipable balance cards: Total + per-wallet */}
          <View onLayout={onCarouselLayout}>
            <ScrollView
              horizontal
              decelerationRate="fast"
              snapToInterval={snap}
              snapToAlignment="start"
              disableIntervalMomentum
              showsHorizontalScrollIndicator={false}
              onScroll={onScroll}
              scrollEventThrottle={16}
              contentContainerStyle={{ gap: CARD_GAP, paddingRight: cardWidth ? CARD_GAP : 0 }}>
              {cards.map((c) => (
                <Pressable
                  key={c.key}
                  onPress={c.walletId ? () => router.push(`/wallet/${c.walletId}`) : undefined}
                  style={[styles.hero, styles.carouselCard, { backgroundColor: c.bg, width: cardWidth || undefined }]}>
                  {c.key === 'total' ? (
                    <Pressable
                      onPress={() => setSetting(PREF_KEYS.hideAmounts, hideAmounts ? '0' : '1')}
                      accessibilityRole="button"
                      accessibilityLabel={hideAmounts ? t.home.showAmounts : t.home.hideAmounts}
                      style={styles.eye}>
                      <MaterialCommunityIcons
                        name={hideAmounts ? 'eye-off-outline' : 'eye-outline'}
                        size={24}
                        color={c.text}
                      />
                    </Pressable>
                  ) : null}
                  <View style={styles.heroCol}>
                    <ThemedText type="small" numberOfLines={1} style={[styles.cardLabel, { color: c.accent }]}>
                      {c.label}
                    </ThemedText>
                    <Money
                      hideable
                      value={c.balance}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={[styles.heroAmount, { color: c.text }]}
                    />
                  </View>
                  <View style={styles.heroSplit}>
                    <View style={styles.heroStat}>
                      <View style={styles.statLabel}>
                        <View style={[styles.statIcon, { backgroundColor: c.iconBg }]}>
                          <MaterialCommunityIcons name="arrow-bottom-left" size={16} color={c.text} />
                        </View>
                        <ThemedText type="small" style={{ color: c.accent }}>
                          {t.common.income}
                        </ThemedText>
                      </View>
                      <Money
                        hideable
                        value={c.income}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={{ color: c.text }}
                        type="smallBold"
                      />
                    </View>
                    <View style={styles.heroStat}>
                      <View style={styles.statLabel}>
                        <View style={[styles.statIcon, { backgroundColor: c.iconBg }]}>
                          <MaterialCommunityIcons name="arrow-top-right" size={16} color={c.text} />
                        </View>
                        <ThemedText type="small" style={{ color: c.accent }}>
                          {t.common.spent}
                        </ThemedText>
                      </View>
                      <Money
                        hideable
                        value={c.spend}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={{ color: c.text }}
                        type="smallBold"
                      />
                    </View>
                  </View>
                </Pressable>
              ))}
              {/* Add-wallet card */}
              <Pressable
                onPress={() => router.push('/modals/wallet-form')}
                style={[
                  styles.hero,
                  styles.carouselCard,
                  styles.addCard,
                  { borderColor: theme.textSecondary, width: cardWidth || undefined },
                ]}>
                <View style={[styles.addIcon, { backgroundColor: theme.backgroundElement }]}>
                  <MaterialCommunityIcons name="plus" size={26} color={theme.accent} />
                </View>
                <ThemedText numberOfLines={1} style={{ fontWeight: '700', textAlign: 'center' }}>
                  {t.home.addWallet}
                </ThemedText>
              </Pressable>
            </ScrollView>
            <View style={styles.dots}>
              {Array.from({ length: cards.length + 1 }).map((_, i) => (
                <View
                  key={i}
                  style={[
                    styles.dot,
                    {
                      backgroundColor: i === page ? theme.accent : theme.textSecondary,
                      opacity: i === page ? 1 : 0.35,
                    },
                  ]}
                />
              ))}
            </View>
          </View>

          <KhataCard />
          <SafeCard entries={latest} rules={rules} />
          {walletRows.map((w) => (
            <BalanceCheck key={w.id} wallet={w} />
          ))}
          {walletRows.length ? <QuickAdd entries={latest} rules={rules.filter((r) => r.active)} /> : null}
          <NotesCard />
          <ToolTiles />

          <View style={styles.sectionHead}>
            <ThemedText type="subtitle" style={styles.sectionTitle}>
              {t.home.recent}
            </ThemedText>
            <Link href="/(tabs)/activity">
              <ThemedText type="link" themeColor="accent" style={styles.seeAll}>
                {t.home.seeAll}
              </ThemedText>
            </Link>
          </View>

          {!updatedAt ? null : (recent ?? []).length === 0 ? (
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
        </SafeAreaView>
      </ScrollView>
      <Footer inTabs>
        <Button
          label={t.home.addTransaction}
          leftIcon={<MaterialCommunityIcons name="plus" size={20} color={theme.onAccent} />}
          onPress={() => router.push('/modals/transaction-form')}
        />
      </Footer>
    </ThemedView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, paddingBottom: Spacing.six },
  body: { gap: Spacing.three },
  hero: {
    borderRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.four,
    marginTop: Spacing.one,
  },
  eye: { position: 'absolute', top: Spacing.two, right: Spacing.two, padding: 12, zIndex: 1 },
  cardLabel: { paddingRight: 40 },
  heroAmount: { fontSize: 34, fontWeight: '700', lineHeight: 52 },
  carouselCard: { marginTop: 0 },
  addCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    borderWidth: 2,
    borderStyle: 'dashed',
    backgroundColor: 'transparent',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.one, marginTop: Spacing.two },
  dot: { width: 7, height: 7, borderRadius: 4 },
  heroSplit: { flexDirection: 'row', gap: Spacing.two },
  heroStat: { flex: 1, gap: Spacing.one },
  statLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroCol: { gap: 2 },
  addIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  statIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.two },
  seeAll: { lineHeight: 48, paddingHorizontal: Spacing.two },
  sectionTitle: { fontSize: 22, lineHeight: 34 },
  card: { borderRadius: Spacing.four, paddingHorizontal: Spacing.three, paddingVertical: Spacing.one },
  group: { gap: Spacing.one },
  groupLabel: { marginLeft: Spacing.one },
  empty: { paddingVertical: Spacing.four, textAlign: 'center' },
})
