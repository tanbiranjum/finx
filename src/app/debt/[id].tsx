import { desc, eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { Avatar } from '@/components/avatar'
import { useConfirm } from '@/components/confirm-dialog'
import { Money } from '@/components/money'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { DateField } from '@/components/ui/date-field'
import { Footer } from '@/components/ui/footer'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { deleteDebt, deletePayment, setDebtDue } from '@/db/repo'
import { debtPayments, debts, persons, wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'

export default function DebtDetail() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const { id } = useLocalSearchParams<{ id: string }>()
  const debtId = Number(id)

  const { data: debtRows } = useLiveQuery(db.select().from(debts).where(eq(debts.id, debtId)), [debtId])
  const { data: payRows } = useLiveQuery(
    db.select().from(debtPayments).where(eq(debtPayments.debtId, debtId)).orderBy(desc(debtPayments.date)),
    [debtId],
  )
  const { data: personRows } = useLiveQuery(db.select().from(persons))
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))

  const debt = debtRows?.[0]
  const person = personRows?.find((p) => p.id === debt?.personId)
  const walletName = (wid: number | null) =>
    wid == null ? t.debt.noWallet : (walletRows?.find((w) => w.id === wid)?.name ?? t.common.wallet)

  const confirmDeletePayment = async (paymentId: number) => {
    if (
      await confirm({
        title: t.debt.deletePayment,
        message: t.debt.deletePaymentMessage,
      })
    ) {
      deletePayment(paymentId)
    }
  }

  const confirmDelete = async () => {
    if (
      await confirm({
        title: t.debt.delete,
        message: t.debt.deleteMessage,
      })
    ) {
      if (await deleteDebt(debtId)) router.back()
      else
        await confirm({
          title: t.debt.cannotDelete,
          message: debt?.carriedTo ? t.debt.cannotDeleteCarried : t.debt.cannotDeleteMessage,
          confirmLabel: t.common.ok,
          destructive: false,
        })
    }
  }

  if (!debt) {
    return (
      <ThemedView style={styles.container}>
        <ThemedText style={styles.empty}>{t.debt.notFound}</ThemedText>
      </ThemedView>
    )
  }

  const isLend = debt.type === 'lend'
  const payments = payRows ?? []
  // Not principal minus outstanding: a debt moved to a new khata was not paid.
  const paid = payments.reduce((s, p) => s + p.amount, 0)

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: isLend ? t.debt.lent : t.debt.borrowed }} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={[styles.hero, { backgroundColor: theme.hero }]}>
          {person ? (
            <View style={styles.heroTop}>
              <Avatar name={person.name} uri={person.avatar} size={44} />
              <View style={styles.flex}>
                <ThemedText type="default" style={{ color: theme.heroText }}>
                  {person.name}
                </ThemedText>
                <ThemedText type="small" style={{ color: theme.heroAccent }}>
                  {isLend ? t.debt.youLent : t.debt.youBorrowed} ·{' '}
                  {debt.carriedTo ? t.debt.moved : debt.status === 'settled' ? t.common.settled : t.common.open}
                </ThemedText>
              </View>
            </View>
          ) : null}

          <ThemedText type="small" style={{ color: theme.heroAccent }}>
            {t.debt.outstanding}
          </ThemedText>
          <Money
            value={debt.outstanding}
            themeColor="heroText"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={styles.heroAmount}
          />

          <View style={styles.heroSplit}>
            <View style={styles.heroCol}>
              <ThemedText type="small" style={{ color: theme.heroAccent }}>
                {t.debt.principal}
              </ThemedText>
              <Money value={debt.principal} style={{ color: theme.heroText }} type="smallBold" />
            </View>
            <View style={styles.heroCol}>
              <ThemedText type="small" style={{ color: theme.heroAccent }}>
                {t.debt.repaid}
              </ThemedText>
              <Money value={paid} style={{ color: theme.heroText }} type="smallBold" />
            </View>
          </View>
        </View>

        <ThemedView type="backgroundElement" style={styles.metaCard}>
          <Row label={t.common.date} value={f.date(debt.date)} />
          <Row label={t.common.wallet} value={walletName(debt.walletId)} />
          {debt.note ? <Row label={t.common.note} value={debt.note} /> : null}
        </ThemedView>

        {debt.carriedTo ? (
          <Pressable onPress={() => router.push(`/debt/${debt.carriedTo}`)} style={styles.deleteBtn}>
            <ThemedText type="small" themeColor="accent" style={{ textAlign: 'center' }}>
              {t.debt.carried}
            </ThemedText>
          </Pressable>
        ) : null}

        {debt.status === 'open' ? (
          <DateField label={t.debt.due} value={debt.dueDate} onChange={(d) => setDebtDue(debtId, d)} optional />
        ) : null}
        {debt.status === 'open' && isLend ? (
          <Button
            variant="outline"
            label={t.debt.remind}
            onPress={() => router.push(`/modals/reminder?debtId=${debtId}`)}
          />
        ) : null}

        <ThemedText type="subtitle" style={styles.sectionTitle}>
          {t.debt.payments}
        </ThemedText>
        {payments.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
            {t.debt.noPayments}
          </ThemedText>
        ) : (
          <>
            <ThemedView type="backgroundElement" style={styles.card}>
              {payments.map((p) => (
                <Pressable
                  key={p.id}
                  onLongPress={debt.carriedTo ? undefined : () => confirmDeletePayment(p.id)}
                  style={styles.payRow}>
                  <View style={styles.flex}>
                    <ThemedText type="default">{f.date(p.date)}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {walletName(p.walletId)}
                    </ThemedText>
                  </View>
                  <Money value={p.amount} themeColor="positive" type="smallBold" />
                </Pressable>
              ))}
            </ThemedView>
            <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
              {debt.carriedTo ? null : t.debt.paymentHint}
            </ThemedText>
          </>
        )}

        <Pressable onPress={confirmDelete} style={styles.deleteBtn}>
          <ThemedText type="small" style={{ color: theme.expense, fontWeight: '600' }}>
            {t.debt.delete}
          </ThemedText>
        </Pressable>
      </ScrollView>
      {debt.status === 'open' ? (
        <Footer>
          <Button label={t.debt.record} onPress={() => router.push(`/modals/payment-form?debtId=${debtId}`)} />
        </Footer>
      ) : null}
    </ThemedView>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaRow}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="small" style={styles.metaValue}>
        {value}
      </ThemedText>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  hero: { borderRadius: Spacing.four, padding: Spacing.four, gap: Spacing.one },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, marginBottom: Spacing.two },
  flex: { flex: 1, gap: 2 },
  heroAmount: { fontSize: 34, fontWeight: '700', lineHeight: 52 },
  heroSplit: { flexDirection: 'row', gap: Spacing.four, marginTop: Spacing.two },
  heroCol: { gap: 2 },
  metaCard: { borderRadius: Spacing.four, padding: Spacing.three, gap: Spacing.two },
  metaValue: { flexShrink: 1, textAlign: 'right' },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.three },
  deleteBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 22, lineHeight: 34, marginTop: Spacing.two },
  card: { borderRadius: Spacing.four, paddingHorizontal: Spacing.three, paddingVertical: Spacing.one },
  payRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  empty: { paddingVertical: Spacing.four, textAlign: 'center' },
  hint: { textAlign: 'center' },
})
