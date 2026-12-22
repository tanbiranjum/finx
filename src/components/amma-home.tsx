import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'
import { ScrollView, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { useConfirm } from '@/components/confirm-dialog'
import { NotesCard } from '@/components/home-cards'
import { ThemedText } from '@/components/themed-text'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { setSetting } from '@/db/repo'
import { wallets } from '@/db/schema'
import { useFormat, usePreferences, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import type { WalletIconName } from '@/lib/categories'
import { hiddenMoney } from '@/lib/format'
import { PREF_KEYS } from '@/lib/preferences'

/** Amma mode: the whole app as one number and three big buttons. Replaces the tabs. */
export function AmmaHome() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const { hideAmounts, currency } = usePreferences()
  const { data, updatedAt } = useLiveQuery(db.select().from(wallets))
  const total = data.reduce((s, w) => s + w.balance, 0)

  const leave = async () => {
    const ok = await confirm({
      title: t.amma.leave,
      message: t.amma.leaveMessage,
      confirmLabel: t.amma.leaveYes,
      destructive: false,
    })
    if (ok) await setSetting(PREF_KEYS.simple, '0')
  }

  const big = (icon: WalletIconName, label: string, onPress: () => void, background: string, color: string) => (
    <Press onPress={onPress} accessibilityRole="button" style={[styles.button, { backgroundColor: background }]}>
      <Icon name={icon} size={52} color={color} />
      <ThemedText style={[styles.label, { color }]}>{label}</ThemedText>
    </Press>
  )

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Press
          onPress={() => setSetting(PREF_KEYS.hideAmounts, hideAmounts ? '0' : '1')}
          accessibilityRole="button"
          accessibilityHint={hideAmounts ? t.home.showAmounts : t.home.hideAmounts}>
          <ThemedText style={styles.caption}>{t.amma.have}</ThemedText>
          <ThemedText style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
            {!updatedAt ? ' ' : hideAmounts ? hiddenMoney(currency) : f.money(total)}
          </ThemedText>
          {hideAmounts ? <ThemedText style={styles.caption}>{t.amma.tapToShow}</ThemedText> : null}
        </Press>
        {big(
          'minus-circle',
          t.amma.spent,
          () => router.push('/modals/amma-entry?type=expense'),
          theme.accent,
          theme.onAccent,
        )}
        {big(
          'plus-circle',
          t.amma.got,
          () => router.push('/modals/amma-entry?type=income'),
          theme.hero,
          theme.heroText,
        )}
        {big(
          'format-list-bulleted',
          t.amma.list,
          () => router.push('/modals/amma-list'),
          theme.backgroundSelected,
          theme.text,
        )}
        <NotesCard />
        <Button variant="ghost" label={t.amma.leaveLink} onPress={leave} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, padding: Spacing.three, gap: Spacing.three },
  caption: { fontSize: 24, lineHeight: 38 },
  total: { fontSize: 46, lineHeight: 70, fontWeight: '700' },
  button: {
    flexGrow: 1,
    minHeight: 128,
    borderRadius: Spacing.four,
    padding: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
  },
  label: { fontSize: 32, lineHeight: 50, fontWeight: '700', textAlign: 'center' },
})
