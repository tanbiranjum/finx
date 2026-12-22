import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { ThemedText } from '@/components/themed-text'
import { Card, Chips, Hero, Hint, Label, Page } from '@/components/ui/kit'
import { Press } from '@/components/ui/press'
import { TextInput } from '@/components/ui/text-input'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { correctBalance } from '@/db/repo'
import { wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { asciiDigits } from '@/lib/format'

const NOTES = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1]

/** Count notes and coins, then set a wallet to that total. */
export default function CashCounter() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  const [counts, setCounts] = useState<Record<number, number>>({})
  const [picked, setPicked] = useState<number | null>(null)

  const wallet =
    walletRows.find((w) => w.id === picked) ?? walletRows.find((w) => w.icon.startsWith('cash')) ?? walletRows[0]
  const counted = Object.keys(counts).length > 0
  const total = NOTES.reduce((sum, n) => sum + n * (counts[n] ?? 0), 0) * 100
  const gap = wallet ? total - wallet.balance : 0
  const set = (note: number, count: number) => setCounts((c) => ({ ...c, [note]: Math.min(Math.max(0, count), 99999) }))

  const save = async () => {
    if (!wallet) return
    const ok = await confirm({
      title: t.cash.setTitle(wallet.name, f.money(total)),
      message: gap < 0 ? t.cash.less(f.money(-gap)) : t.cash.more(f.money(gap)),
      confirmLabel: t.cash.confirm,
      destructive: false,
    })
    if (!ok) return
    await correctBalance(wallet.id, total, t.cash.note)
    router.back()
  }

  return (
    <Page
      title={t.tools.items.cash.name}
      action={wallet ? { label: t.cash.set(wallet.name), onPress: save, disabled: !counted || gap === 0 } : undefined}>
      <Hero label={t.cash.total} value={f.money(total)} />
      {wallet && counted ? (
        <Hint tone={gap < 0 ? 'expense' : undefined}>
          {gap === 0 ? t.cash.same : t.cash.gap(wallet.name, f.money(wallet.balance), f.money(Math.abs(gap)), gap < 0)}
        </Hint>
      ) : null}
      {walletRows.length > 1 && wallet ? (
        <View>
          <Label>{t.common.wallet}</Label>
          <Chips
            options={walletRows.map((w) => ({ value: w.id, label: w.name }))}
            value={wallet.id}
            onChange={setPicked}
          />
        </View>
      ) : null}
      <Card>
        {NOTES.map((n) => {
          const count = counts[n] ?? 0
          const step = (sign: '+' | '−', to: number) => (
            <Press
              onPress={() => set(n, to)}
              accessibilityRole="button"
              accessibilityLabel={sign === '+' ? t.cash.oneMore(f.digits(n)) : t.cash.oneLess(f.digits(n))}
              style={[styles.step, { backgroundColor: theme.backgroundSelected }]}>
              <ThemedText style={styles.sign}>{sign}</ThemedText>
            </Press>
          )
          return (
            <View key={n} style={styles.row}>
              <ThemedText style={styles.note}>৳{f.digits(n)}</ThemedText>
              {step('−', count - 1)}
              <TextInput
                value={count ? f.digits(count) : ''}
                onChangeText={(text) => set(n, Number.parseInt(asciiDigits(text), 10) || 0)}
                placeholder={f.digits(0)}
                keyboardType="number-pad"
                selectTextOnFocus
                accessibilityLabel={t.cash.howMany(f.digits(n))}
                style={[styles.count, { backgroundColor: theme.background }]}
              />
              {step('+', count + 1)}
            </View>
          )
        })}
      </Card>
    </Page>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 60 },
  note: { flex: 1, fontWeight: '700' },
  step: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sign: { fontSize: 22, lineHeight: 30, fontWeight: '700' },
  count: { width: 64, minHeight: 48, borderRadius: 12, textAlign: 'center', fontSize: 18, fontWeight: '700' },
})
