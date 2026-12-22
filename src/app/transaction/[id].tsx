import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { Image } from 'expo-image'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { ScrollView, StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { Money } from '@/components/money'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { deleteTransaction } from '@/db/repo'
import { transactions, wallets } from '@/db/schema'
import { useCategories } from '@/hooks/use-categories'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { resolveReceipt } from '@/lib/receipt'

export default function TransactionDetail() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const { id } = useLocalSearchParams<{ id: string }>()
  const txId = Number(id)
  const categories = useCategories()

  const { data: rows } = useLiveQuery(db.select().from(transactions).where(eq(transactions.id, txId)), [txId])
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  const tx = rows?.[0]
  const wallet = walletRows?.find((w) => w.id === tx?.walletId)

  const confirmDelete = async () => {
    if (await confirm({ title: t.tx.delete, message: t.tx.deleteMessage })) {
      await deleteTransaction(txId)
      router.back()
    }
  }

  if (!tx) {
    return (
      <ThemedView style={styles.container}>
        <Stack.Screen options={{ title: t.tx.title }} />
        <ThemedText style={styles.empty}>{t.tx.notFound}</ThemedText>
      </ThemedView>
    )
  }

  const signed = tx.type === 'income' ? tx.amount : -tx.amount

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          title: t.tx.title,
        }}
      />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.amountBlock}>
          <Money value={signed} signed showPlus numberOfLines={1} adjustsFontSizeToFit style={styles.amount} />
          <ThemedText type="small" themeColor="textSecondary">
            {tx.type === 'income' ? t.common.income : t.common.expense}
          </ThemedText>
        </View>

        <ThemedView type="backgroundElement" style={styles.card}>
          <Field label={t.common.wallet} value={wallet?.name ?? '—'} />
          <Field label={t.common.category} value={categories.label(tx.category)} />
          {tx.fee ? <Field label={t.tx.fee} value={f.money(tx.fee)} /> : null}
          <Field label={t.common.date} value={f.date(tx.date)} />
          {tx.note?.trim() ? <Field label={t.common.note} value={tx.note.trim()} /> : null}
        </ThemedView>

        {tx.smsBody?.trim() ? (
          <>
            <ThemedText type="small" themeColor="textSecondary" style={styles.receiptLabel}>
              {t.tx.originalSms}
            </ThemedText>
            <ThemedView type="backgroundElement" style={styles.smsCard}>
              <ThemedText type="small" style={styles.smsText}>
                {tx.smsBody.trim()}
              </ThemedText>
            </ThemedView>
          </>
        ) : null}

        {tx.receipt ? (
          <>
            <ThemedText type="small" themeColor="textSecondary" style={styles.receiptLabel}>
              {t.tx.receipt}
            </ThemedText>
            <Press onPress={() => router.push(`/modals/receipt?uri=${encodeURIComponent(tx.receipt!)}`)}>
              <Image source={{ uri: resolveReceipt(tx.receipt) }} style={styles.receipt} contentFit="cover" />
            </Press>
          </>
        ) : null}

        <Press onPress={confirmDelete} style={styles.deleteBtn} hitSlop={14}>
          <MaterialCommunityIcons name="trash-can-outline" size={18} color={theme.expense} />
          <ThemedText type="small" style={{ color: theme.expense, fontWeight: '600' }}>
            {t.tx.delete}
          </ThemedText>
        </Press>
      </ScrollView>
      <Footer>
        <Button label={t.common.edit} onPress={() => router.push(`/modals/transaction-form?id=${txId}`)} />
      </Footer>
    </ThemedView>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="default" style={styles.fieldValue}>
        {value}
      </ThemedText>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  amountBlock: { alignItems: 'center', gap: Spacing.one, paddingVertical: Spacing.three },
  amount: { fontSize: 34, lineHeight: 52, fontWeight: '700' },
  card: { borderRadius: Spacing.four, paddingHorizontal: Spacing.three },
  field: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
  },
  fieldValue: { flexShrink: 1, textAlign: 'right' },
  receiptLabel: { marginTop: Spacing.one },
  smsCard: { borderRadius: Spacing.four, padding: Spacing.three },
  smsText: { lineHeight: 22 },
  receipt: { width: '100%', height: 220, borderRadius: Spacing.four },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  empty: { textAlign: 'center', paddingVertical: Spacing.four },
})
