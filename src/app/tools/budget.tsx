import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { and, eq, gte, lt } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'

import { ThemedText } from '@/components/themed-text'
import { Card, Chips, Hero, Hint, Label, Page, Row } from '@/components/ui/kit'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { setSetting } from '@/db/repo'
import { recurring, transactions } from '@/db/schema'
import { useCategories } from '@/hooks/use-categories'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useSetting } from '@/hooks/use-setting'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import {
  BUDGET_KEY,
  budgetLevel,
  CATEGORY_BUDGETS_KEY,
  monthRange,
  parseBudgets,
  safeToday,
  WIDGET_SAFE_KEY,
} from '@/lib/budget'
import { updateBalanceWidget } from '@/widgets/update'

/** A monthly budget and what it leaves for today, and a limit for each category. */
export default function BudgetScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const saved = useSetting(BUDGET_KEY)
  const limits = Object.entries(parseBudgets(useSetting(CATEGORY_BUDGETS_KEY)))
  const onWidget = useSetting(WIDGET_SAFE_KEY) === '1'
  const now = useToday()
  const { start, end } = monthRange(now)
  const { data: entries } = useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(and(eq(transactions.type, 'expense'), gte(transactions.date, start), lt(transactions.date, end))),
    [start],
  )
  const { data: rules } = useLiveQuery(db.select().from(recurring))

  const budget = Number(saved ?? 0)
  const safe = budget ? safeToday(budget, entries, rules, now) : null
  const spentOn = (category: string) => entries.reduce((s, e) => s + (e.category === category ? e.amount : 0), 0)

  return (
    <Page
      title={t.tools.items.budget.name}
      action={{ label: t.budget.addCategory, onPress: () => router.push('/modals/budget-form?category=new') }}>
      {safe ? (
        <Hero label={safe.today < 0 ? t.budget.over : t.budget.safe} value={f.money(Math.abs(safe.today))} />
      ) : null}
      <Card>
        <Row
          icon="calendar-check"
          title={t.budget.monthly}
          subtitle={safe ? undefined : t.budget.intro}
          value={safe ? f.short(budget) : t.budget.set}
          onPress={() => router.push('/modals/budget-form')}
        />
        {safe ? (
          <>
            <Row title={t.budget.spent} value={f.short(safe.spent)} />
            <Row title={t.budget.bills} subtitle={t.budget.billsHint} value={f.short(safe.bills)} />
            <Row title={t.budget.daysLeft} value={f.digits(safe.daysLeft)} />
          </>
        ) : null}
      </Card>

      <View>
        <Label>{t.budget.byCategory}</Label>
        {limits.length ? (
          <Card>
            {limits.map(([key, limit]) => (
              <CategoryLimit key={key} category={key} limit={limit} spent={spentOn(key)} />
            ))}
          </Card>
        ) : (
          <Hint>{t.budget.categoryHint}</Hint>
        )}
      </View>

      {safe ? (
        <View>
          <Label>{t.budget.widget}</Label>
          <Chips
            options={[
              { value: 0, label: t.home.totalBalance },
              { value: 1, label: t.budget.safe },
            ]}
            value={onWidget ? 1 : 0}
            onChange={async (v) => {
              await setSetting(WIDGET_SAFE_KEY, String(v))
              updateBalanceWidget().catch(() => {})
            }}
          />
        </View>
      ) : null}
    </Page>
  )
}

function CategoryLimit({ category, limit, spent }: { category: string; limit: number; spent: number }) {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const { label, icon } = useCategories()
  const level = budgetLevel(spent, limit)
  const color = level === 100 ? theme.expense : level === 80 ? theme.warning : theme.income
  return (
    <Press
      onPress={() => router.push(`/modals/budget-form?category=${category}`)}
      accessibilityRole="button"
      style={styles.limit}>
      <View style={styles.top}>
        <MaterialCommunityIcons name={icon(category)} size={22} color={theme.text} />
        <View style={styles.names}>
          <ThemedText>{label(category)}</ThemedText>
          <Hint>{t.budget.used(f.short(spent), f.short(limit))}</Hint>
        </View>
        {/* The icon tells it too, for people who cannot see the colors apart. */}
        {level ? <MaterialCommunityIcons name="alert-circle-outline" size={18} color={color} /> : null}
        <ThemedText type="smallBold" style={[styles.left, level ? { color } : null]}>
          {level === 100 ? t.budget.past(f.short(spent - limit)) : t.budget.left(f.short(limit - spent))}
        </ThemedText>
      </View>
      <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
        <View style={[styles.fill, { width: `${Math.min(100, (spent / limit) * 100)}%`, backgroundColor: color }]} />
      </View>
    </Press>
  )
}

const styles = StyleSheet.create({
  limit: { gap: Spacing.two, paddingVertical: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  names: { flexGrow: 1, flexShrink: 1, flexBasis: '40%' },
  left: { flexShrink: 1, textAlign: 'right' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
})
