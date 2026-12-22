import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { and, eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { Money } from '@/components/money'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { correctBalance } from '@/db/repo'
import { debts, type Recurring, type Transaction, type Wallet } from '@/db/schema'
import { useFormat, usePreferences, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { useSetting } from '@/hooks/use-setting'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import { BUDGET_KEY, balanceGap, safeToday } from '@/lib/budget'
import { hiddenMoney } from '@/lib/format'
import { banglaYear, KHATA_YEAR_KEY, khataSeason } from '@/lib/khata'
import { isQuickNote, type NoteData } from '@/lib/note'

/** Home: what can still be spent today. Shown once a budget is set. */
export function SafeCard({ entries, rules }: { entries: Transaction[]; rules: Recurring[] }) {
  const theme = useTheme()
  const t = useT()
  const router = useRouter()
  const budget = Number(useSetting(BUDGET_KEY) ?? 0)
  const now = useToday()
  if (!budget) return null
  const { today } = safeToday(budget, entries, rules, now)

  return (
    <Press
      onPress={() => router.push('/tools/budget')}
      accessibilityRole="button"
      style={[styles.safe, { backgroundColor: theme.backgroundElement }]}>
      <MaterialCommunityIcons
        name={today < 0 ? 'alert-circle-outline' : 'check-circle-outline'}
        size={26}
        color={today < 0 ? theme.expense : theme.income}
      />
      <ThemedText style={styles.flex}>{today < 0 ? t.budget.over : t.budget.safe}</ThemedText>
      <Money
        hideable
        value={Math.abs(today)}
        themeColor={today < 0 ? 'expense' : 'income'}
        numberOfLines={1}
        style={styles.safeAmount}
      />
    </Press>
  )
}

/** Home, in the days after Pohela Boishakh: open the new khata. */
export function KhataCard() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const now = new Date(useToday())
  const opened = useSetting(KHATA_YEAR_KEY)
  const { data } = useLiveQuery(
    db
      .select({ id: debts.id })
      .from(debts)
      .where(and(eq(debts.type, 'lend'), eq(debts.status, 'open'))),
  )
  const year = banglaYear(now)
  if (!khataSeason(now) || !data.length || opened === undefined || Number(opened) === year) return null
  return (
    <ThemedView type="backgroundElement" style={styles.check}>
      <ThemedText style={styles.bold}>{t.hal.season(f.digits(year))}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t.hal.openHint}
      </ThemedText>
      <Button size="sm" label={t.tools.items.hal.name} onPress={() => router.push('/tools/hal')} />
    </ThemedView>
  )
}

/** The quick notes that still have to be added somewhere. */
export function NotesCard() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const rows = useRecords<NoteData>('note').rows.filter((r) => isQuickNote(r.data))
  if (!rows.length) return null
  return (
    <Press
      onPress={() => router.push('/tools/notes')}
      accessibilityRole="button"
      accessibilityLiveRegion="polite"
      style={[styles.safe, { backgroundColor: theme.backgroundElement }]}>
      <MaterialCommunityIcons name="note-edit-outline" size={24} color={theme.accent} />
      <View style={styles.flex}>
        <ThemedText style={styles.bold}>{t.notes.waiting(f.digits(rows.length), rows.length === 1)}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t.notes.waitingHint}
        </ThemedText>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={24} color={theme.textSecondary} />
    </Press>
  )
}

/** Shown when the balance in the bank's last SMS and the wallet differ. */
export function BalanceCheck({ wallet }: { wallet: Wallet }) {
  const t = useT()
  const f = useFormat()
  const { hideAmounts, currency } = usePreferences()
  const router = useRouter()
  const confirm = useConfirm()
  const gap = balanceGap(wallet)
  if (!gap || wallet.smsBalance === null) return null
  const bank = wallet.smsBalance
  const missed = f.money(Math.abs(gap))
  const shown = (minor: number) => (hideAmounts ? hiddenMoney(currency) : f.money(minor))

  const match = async () => {
    const ok = await confirm({
      title: t.check.matchTitle(wallet.name, f.money(bank)),
      message: gap < 0 ? t.check.matchLess(missed) : t.check.matchMore(missed),
      confirmLabel: t.check.match,
      destructive: false,
    })
    if (ok) await correctBalance(wallet.id, bank, t.check.note)
  }

  return (
    <ThemedView type="backgroundElement" style={styles.check}>
      <ThemedText style={styles.bold}>{t.check.missed(shown(Math.abs(gap)))}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t.check.compare(wallet.name, shown(bank), shown(wallet.balance))}
      </ThemedText>
      <View style={styles.buttons}>
        <View style={styles.flex}>
          <Button size="sm" variant="outline" label={t.check.match} onPress={match} />
        </View>
        <View style={styles.flex}>
          <Button
            size="sm"
            label={t.check.add}
            onPress={() =>
              router.push(
                `/modals/transaction-form?walletId=${wallet.id}&type=${gap < 0 ? 'expense' : 'income'}&quick=${encodeURIComponent(`${Math.abs(gap) / 100} tk`)}`,
              )
            }
          />
        </View>
      </View>
    </ThemedView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  safe: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 64,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.four,
  },
  safeAmount: { fontSize: 22, lineHeight: 34, fontWeight: '700' },
  check: { padding: Spacing.three, gap: Spacing.two, borderRadius: Spacing.four },
  buttons: { flexDirection: 'row', gap: Spacing.two },
})
