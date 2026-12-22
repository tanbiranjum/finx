import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { FormScreen } from '@/components/ui/form-screen'
import { Select } from '@/components/ui/select'
import { TextInput } from '@/components/ui/text-input'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { createTransfer, finishNote } from '@/db/repo'
import { wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { parseMoney } from '@/lib/format'
import { parseQuick } from '@/lib/quick'
import { walletIcon } from '@/lib/wallet-kind'

export default function TransferForm() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const params = useLocalSearchParams<{ fromWalletId?: string; quick?: string; plain?: string; noteId?: string }>()
  const { data: walletRows, updatedAt } = useLiveQuery(db.select().from(wallets))
  const list = walletRows ?? []

  const [fromId, setFromId] = useState<number | null>(params.fromWalletId ? Number(params.fromWalletId) : null)
  const [toId, setToId] = useState<number | null>(null)
  const [quick] = useState(() => (params.quick ? parseQuick(params.quick, params.plain === '1') : null))
  const [amount, setAmount] = useState(quick?.amount ? f.digits(quick.amount / 100) : '')
  const [fee, setFee] = useState('')
  const [note, setNote] = useState(quick?.note ?? '')
  const [saving, setSaving] = useState(false)

  const from = fromId ?? list[0]?.id ?? null
  const minor = useMemo(() => parseMoney(amount), [amount])
  const sameWallet = from !== null && toId !== null && from === toId
  const canSave = minor > 0 && from !== null && toId !== null && !sameWallet && !saving

  const save = async () => {
    if (!canSave || from === null || toId === null) return
    setSaving(true)
    try {
      await createTransfer({
        fromWalletId: from,
        toWalletId: toId,
        amount: minor,
        fee: { amount: parseMoney(fee), note: t.transfer.feeNote },
        note: note.trim() || undefined,
      })
      await finishNote(params.noteId)
      router.back()
    } catch {
      setSaving(false)
      await confirm({
        title: t.transfer.failed,
        message: t.transfer.failedMessage,
        info: true,
      })
    }
  }

  if (!updatedAt) return <ThemedView style={styles.container} />

  if (list.length < 2) {
    return (
      <ThemedView style={styles.container}>
        <View style={styles.content}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
            {t.transfer.needTwo}
          </ThemedText>
          <Button label={t.wallets.add} onPress={() => router.replace('/modals/wallet-form')} />
        </View>
      </ThemedView>
    )
  }

  const options = list.map((w) => ({ key: String(w.id), label: w.name, icon: walletIcon(w) }))

  return (
    <FormScreen>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <ThemedText type="small" themeColor="textSecondary">
          {t.common.amount}
        </ThemedText>
        <TextInput
          value={amount}
          onChangeText={setAmount}
          placeholder={f.digits('0.00')}
          keyboardType="decimal-pad"
          autoFocus
          style={[styles.amount, { backgroundColor: theme.backgroundElement }]}
        />

        <View style={[styles.separator, { backgroundColor: theme.border }]} />

        <ThemedText type="small" themeColor="textSecondary">
          {t.transfer.from}
        </ThemedText>
        <Select
          title={t.transfer.from}
          options={options}
          value={from !== null ? String(from) : ''}
          onChange={(k) => setFromId(Number(k))}
        />

        <View style={styles.arrowRow}>
          <MaterialCommunityIcons name="arrow-down" size={22} color={theme.textSecondary} />
        </View>

        <ThemedText type="small" themeColor="textSecondary">
          {t.transfer.to}
        </ThemedText>
        <Select
          title={t.transfer.to}
          options={options}
          value={toId !== null ? String(toId) : ''}
          onChange={(k) => setToId(Number(k))}
        />
        {sameWallet ? (
          <ThemedText type="small" style={{ color: theme.expense }}>
            {t.transfer.same}
          </ThemedText>
        ) : null}

        <ThemedText type="small" themeColor="textSecondary">
          {t.transfer.fee}
        </ThemedText>
        <TextInput
          value={fee}
          onChangeText={setFee}
          placeholder={f.digits('0.00')}
          keyboardType="decimal-pad"
          accessibilityLabel={t.transfer.fee}
          style={[styles.input, { backgroundColor: theme.backgroundElement }]}
        />

        <ThemedText type="small" themeColor="textSecondary">
          {t.common.noteOptional}
        </ThemedText>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder={t.common.notePlaceholder}
          style={[styles.input, { backgroundColor: theme.backgroundElement }]}
        />
      </ScrollView>
      <Footer>
        <Button label={t.common.transfer} disabled={!canSave} onPress={save} />
      </Footer>
    </FormScreen>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.two, paddingBottom: Spacing.six },
  amount: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    fontSize: 28,
    fontWeight: '700',
    marginBottom: Spacing.two,
  },
  input: { borderRadius: Spacing.three, padding: Spacing.three, fontSize: 16, marginBottom: Spacing.two },
  separator: { height: StyleSheet.hairlineWidth, marginVertical: Spacing.two },
  arrowRow: { alignItems: 'center', paddingVertical: Spacing.one },
  empty: { textAlign: 'center', paddingVertical: Spacing.four },
})
