import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { Money } from '@/components/money'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Spacing } from '@/constants/theme'
import { correctBalance } from '@/db/repo'
import type { Recurring, Transaction, Wallet } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useSetting } from '@/hooks/use-setting'
import { useTheme } from '@/hooks/use-theme'
import { BUDGET_KEY, balanceGap, safeToday } from '@/lib/budget'

/** Home: what can still be spent today. Shown once a budget is set. */
export function SafeCard({ entries, rules }: { entries: Transaction[]; rules: Recurring[] }) {
  const theme = useTheme()
  const t = useT()
  const router = useRouter()
  const budget = Number(useSetting(BUDGET_KEY) ?? 0)
  if (!budget) return null
  const { today } = safeToday(budget, entries, rules, Date.now())

  return (
    <Pressable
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
    </Pressable>
  )
}

/** Shown when the balance in the bank's last SMS and the wallet differ. */
export function BalanceCheck({ wallet }: { wallet: Wallet }) {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const gap = balanceGap(wallet)
  if (!gap || wallet.smsBalance === null) return null
  const bank = wallet.smsBalance
  const missed = f.money(Math.abs(gap))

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
      <ThemedText style={styles.bold}>{t.check.missed(missed)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t.check.compare(wallet.name, f.money(bank), f.money(wallet.balance))}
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
