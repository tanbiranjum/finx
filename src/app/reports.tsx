import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { desc, eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useMemo, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { Money } from '@/components/money'
import { PeriodPicker } from '@/components/period-picker'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { Card, Hint, Row } from '@/components/ui/kit'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { transactions, wallets } from '@/db/schema'
import { useCategories } from '@/hooks/use-categories'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { feesIn } from '@/lib/budget'
import { bounds, type Gran, periodLabel, shiftAnchor } from '@/lib/date-range'
import { reportHtml } from '@/lib/report'
import { sharePdf } from '@/lib/share-pdf'

type CatType = 'expense' | 'income'

/** Horizontal proportion bar with a colored fill. */
function Bar({ pct, color, track }: { pct: number; color: string; track: string }) {
  return (
    <View style={[styles.barTrack, { backgroundColor: track }]}>
      <View style={[styles.barFill, { width: `${Math.max(pct, 1.5)}%`, backgroundColor: color }]} />
    </View>
  )
}

export default function ReportsScreen() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const { label, icon } = useCategories()
  const confirm = useConfirm()
  const now = useMemo(() => new Date(), [])

  const [gran, setGran] = useState<Gran>('month')
  const [anchor, setAnchor] = useState<Date>(now)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [catType, setCatType] = useState<CatType>('expense')

  const { data } = useLiveQuery(
    db
      .select({
        type: transactions.type,
        amount: transactions.amount,
        category: transactions.category,
        fee: transactions.fee,
        note: transactions.note,
        date: transactions.date,
        walletId: transactions.walletId,
        walletName: wallets.name,
        walletColor: wallets.color,
      })
      .from(transactions)
      .leftJoin(wallets, eq(transactions.walletId, wallets.id))
      .orderBy(desc(transactions.date)),
  )
  const all = useMemo(() => data ?? [], [data])

  const inRange = useMemo(() => {
    const { start, end } = bounds(gran, anchor)
    return all.filter((t) => t.date >= start && t.date < end)
  }, [all, gran, anchor])

  const income = inRange.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const expense = inRange.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const net = income - expense
  const fees = feesIn(inRange)
  const inOutMax = Math.max(income, expense, 1)

  // Category breakdown for the chosen type.
  const categories = useMemo(() => {
    const map = new Map<string, number>()
    for (const t of inRange) {
      if (t.type !== catType) continue
      map.set(t.category, (map.get(t.category) ?? 0) + t.amount)
    }
    const rows = [...map.entries()].map(([key, amount]) => ({ key, amount })).sort((a, b) => b.amount - a.amount)
    const total = rows.reduce((s, r) => s + r.amount, 0)
    return { rows, total }
  }, [inRange, catType])

  // Spending per wallet (expenses) for the period.
  const byWallet = useMemo(() => {
    const map = new Map<string, { name: string; color: string; amount: number }>()
    for (const x of inRange) {
      if (x.type !== 'expense') continue
      const key = String(x.walletId)
      const cur = map.get(key)
      if (cur) cur.amount += x.amount
      else
        map.set(key, {
          name: x.walletName ?? t.wallets.unknown,
          color: x.walletColor ?? theme.accent,
          amount: x.amount,
        })
    }
    const rows = [...map.values()].sort((a, b) => b.amount - a.amount)
    const max = rows.reduce((m, r) => Math.max(m, r.amount), 1)
    return { rows, max }
  }, [inRange, theme.accent, t])

  // Last 6 months income vs expense (independent of the period selector).
  const trend = useMemo(() => {
    const months: { label: string; income: number; expense: number }[] = []
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const start = d.getTime()
      const endMs = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime()
      let inc = 0
      let exp = 0
      for (const x of all) {
        if (x.date < start || x.date >= endMs) continue
        if (x.type === 'income') inc += x.amount
        else exp += x.amount
      }
      months.push({ label: t.monthsShort[d.getMonth()], income: inc, expense: exp })
    }
    const max = months.reduce((m, x) => Math.max(m, x.income, x.expense), 1)
    return { months, max }
  }, [all, now, t])

  const canStep = gran !== 'all'

  const [making, setMaking] = useState(false)
  const sendPdf = async () => {
    setMaking(true)
    const byKey = (type: CatType) => {
      const sums = new Map<string, number>()
      for (const x of inRange) if (x.type === type) sums.set(x.category, (sums.get(x.category) ?? 0) + x.amount)
      return [...sums].sort((a, b) => b[1] - a[1]).map(([key, amount]) => [label(key), f.money(amount)])
    }
    const { start, end } = bounds(gran, anchor)
    const html = reportHtml({
      title: t.reports.pdfTitle,
      period:
        gran === 'all'
          ? periodLabel(gran, anchor, f.lang)
          : `${periodLabel(gran, anchor, f.lang)}: ${f.date(start)} – ${f.date(end - 1)}`,
      tables: [
        {
          rows: [
            [t.common.income, f.money(income)],
            [t.common.expense, f.money(expense)],
            [t.reports.net, f.money(net)],
          ],
        },
        { title: `${t.reports.byCategory}: ${t.common.expense}`, rows: byKey('expense') },
        { title: `${t.reports.byCategory}: ${t.common.income}`, rows: byKey('income') },
        {
          title: t.reports.pdfEntries,
          head: [t.common.date, t.common.note, t.common.wallet, t.common.amount],
          rows: inRange.map((x) => [
            f.date(x.date),
            [x.note?.trim(), label(x.category)].filter(Boolean).join(' · '),
            x.walletName ?? t.wallets.unknown,
            (x.type === 'income' ? '+' : '−') + f.money(x.amount),
          ]),
        },
      ],
    })
    try {
      await sharePdf(html, 'FinX-report.pdf')
    } catch {
      await confirm({ title: t.reports.pdfFailed, message: t.reports.pdfFailedMessage, info: true })
    } finally {
      setMaking(false)
    }
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* period selector */}
        <View style={styles.periodRow}>
          <Press onPress={() => setPickerOpen(true)} style={styles.period}>
            <ThemedText type="default" style={{ fontWeight: '700' }}>
              {periodLabel(gran, anchor, f.lang)}
            </ThemedText>
            <MaterialCommunityIcons name="menu-down" size={18} color={theme.textSecondary} />
          </Press>
          <View style={styles.spacer} />
          <Press
            onPress={() => canStep && setAnchor((a) => shiftAnchor(gran, a, -1))}
            accessibilityLabel={t.common.previous}
            disabled={!canStep}
            hitSlop={6}
            style={[styles.arrow, { backgroundColor: theme.backgroundElement, opacity: canStep ? 1 : 0.3 }]}>
            <MaterialCommunityIcons name="chevron-left" size={22} color={theme.text} />
          </Press>
          <Press
            onPress={() => canStep && setAnchor((a) => shiftAnchor(gran, a, 1))}
            accessibilityLabel={t.common.next}
            disabled={!canStep}
            hitSlop={6}
            style={[styles.arrow, { backgroundColor: theme.backgroundElement, opacity: canStep ? 1 : 0.3 }]}>
            <MaterialCommunityIcons name="chevron-right" size={22} color={theme.text} />
          </Press>
        </View>

        {gran === 'fiscal' ? (
          <Hint>
            {f.date(bounds(gran, anchor).start)} – {f.date(bounds(gran, anchor).end - 1)}
          </Hint>
        ) : null}

        {/* income vs expense + net */}
        <ThemedView type="backgroundElement" style={styles.card}>
          <View style={styles.ioRow}>
            <View>
              <ThemedText type="small" themeColor="textSecondary">
                {t.common.income}
              </ThemedText>
              <Money value={income} showPlus themeColor="income" type="smallBold" />
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <ThemedText type="small" themeColor="textSecondary">
                {t.common.expense}
              </ThemedText>
              <Money value={-expense} themeColor="expense" type="smallBold" />
            </View>
          </View>
          <Bar pct={(income / inOutMax) * 100} color={theme.income} track={theme.background} />
          <Bar pct={(expense / inOutMax) * 100} color={theme.expense} track={theme.background} />
          <View style={styles.netRow}>
            <ThemedText type="small" themeColor="textSecondary">
              {t.reports.net}
            </ThemedText>
            <Money value={net} themeColor={net >= 0 ? 'positive' : 'negative'} type="smallBold" />
          </View>
        </ThemedView>

        {fees > 0 ? (
          <Card>
            <Row icon="percent" title={t.reports.fees} subtitle={t.reports.feesHint} value={f.money(fees)} />
          </Card>
        ) : null}

        {/* category breakdown */}
        <View style={styles.sectionHead}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            {t.reports.byCategory}
          </ThemedText>
          <View style={[styles.segment, { backgroundColor: theme.backgroundElement }]}>
            {(['expense', 'income'] as CatType[]).map((k) => (
              <Press
                key={k}
                onPress={() => setCatType(k)}
                style={[styles.segItem, catType === k && { backgroundColor: theme.accent }]}>
                <ThemedText
                  type="small"
                  style={{ color: catType === k ? theme.onAccent : theme.text, fontWeight: '700' }}>
                  {k === 'expense' ? t.common.expense : t.common.income}
                </ThemedText>
              </Press>
            ))}
          </View>
        </View>

        <ThemedView type="backgroundElement" style={styles.card}>
          {categories.rows.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
              {catType === 'expense' ? t.reports.noExpense : t.reports.noIncome}
            </ThemedText>
          ) : (
            categories.rows.map((r) => {
              const pct = (r.amount / categories.total) * 100
              const color = catType === 'expense' ? theme.expense : theme.income
              return (
                <View key={r.key} style={styles.catRow}>
                  <View style={styles.catTop}>
                    <View style={styles.catLeft}>
                      <MaterialCommunityIcons name={icon(r.key)} size={18} color={theme.text} />
                      <ThemedText type="default">{label(r.key)}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {f.digits(pct.toFixed(0))}%
                      </ThemedText>
                    </View>
                    <Money value={r.amount} type="smallBold" />
                  </View>
                  <Bar pct={pct} color={color} track={theme.background} />
                </View>
              )
            })
          )}
        </ThemedView>

        {/* per-wallet spending */}
        <ThemedText type="subtitle" style={styles.sectionTitle}>
          {t.reports.byWallet}
        </ThemedText>
        <ThemedView type="backgroundElement" style={styles.card}>
          {byWallet.rows.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
              {t.reports.noExpense}
            </ThemedText>
          ) : (
            byWallet.rows.map((w) => (
              <View key={w.name} style={styles.catRow}>
                <View style={styles.catTop}>
                  <View style={styles.catLeft}>
                    <View style={[styles.dot, { backgroundColor: w.color }]} />
                    <ThemedText type="default">{w.name}</ThemedText>
                  </View>
                  <Money value={w.amount} type="smallBold" />
                </View>
                <Bar pct={(w.amount / byWallet.max) * 100} color={w.color} track={theme.background} />
              </View>
            ))
          )}
        </ThemedView>

        {/* 6-month trend */}
        <ThemedText type="subtitle" style={styles.sectionTitle}>
          {t.reports.last6}
        </ThemedText>
        <ThemedView type="backgroundElement" style={styles.card}>
          <View style={styles.trend}>
            {trend.months.map((m, i) => (
              <View key={`${m.label}-${i}`} style={styles.trendCol}>
                <View style={styles.trendBars}>
                  <View
                    style={[
                      styles.trendBar,
                      { height: `${(m.income / trend.max) * 100}%`, backgroundColor: theme.income },
                    ]}
                  />
                  <View
                    style={[
                      styles.trendBar,
                      styles.hollow,
                      { height: `${(m.expense / trend.max) * 100}%`, borderColor: theme.expense },
                    ]}
                  />
                </View>
                <ThemedText type="small" themeColor="textSecondary">
                  {m.label}
                </ThemedText>
              </View>
            ))}
          </View>
          <View style={styles.legend}>
            <View style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: theme.income }]} />
              <ThemedText type="small" themeColor="textSecondary">
                {t.common.income}
              </ThemedText>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.dot, styles.hollow, { borderColor: theme.expense }]} />
              <ThemedText type="small" themeColor="textSecondary">
                {t.common.expense}
              </ThemedText>
            </View>
          </View>
        </ThemedView>
      </ScrollView>
      <Footer>
        <Button
          label={t.reports.pdf}
          loading={making}
          disabled={!inRange.length}
          onPress={sendPdf}
          leftIcon={<MaterialCommunityIcons name="file-pdf-box" size={22} color={theme.onAccent} />}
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
  content: { padding: Spacing.three, paddingBottom: Spacing.six, gap: Spacing.three },
  periodRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  period: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 1 },
  spacer: { flex: 1 },
  arrow: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: Spacing.four, padding: Spacing.three, gap: Spacing.two },
  ioRow: { flexDirection: 'row', justifyContent: 'space-between' },
  netRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.one },
  barTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  sectionHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontSize: 22, lineHeight: 34, marginTop: Spacing.one },
  segment: { flexDirection: 'row', borderRadius: 16, padding: Spacing.half },
  segItem: { paddingHorizontal: Spacing.three, minHeight: 48, justifyContent: 'center', borderRadius: 14 },
  catRow: { gap: Spacing.one, paddingVertical: Spacing.half },
  catTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  catLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flex: 1 },
  empty: { textAlign: 'center', paddingVertical: Spacing.three },
  dot: { width: 12, height: 12, borderRadius: 6 },
  trend: { flexDirection: 'row', alignItems: 'flex-end', height: 128, gap: Spacing.one },
  trendCol: { flex: 1, alignItems: 'center', gap: Spacing.one },
  trendBars: { flexDirection: 'row', alignItems: 'flex-end', height: 100, gap: 2 },
  trendBar: { width: 10, borderTopLeftRadius: 3, borderTopRightRadius: 3, minHeight: 2 },
  hollow: { borderWidth: 2 },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.three, marginTop: Spacing.one },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
})
