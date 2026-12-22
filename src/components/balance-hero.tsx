import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'

import { Money } from '@/components/money'
import { ThemedText } from '@/components/themed-text'
import { Icon } from '@/components/ui/icon'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { setSetting } from '@/db/repo'
import type { Wallet } from '@/db/schema'
import { usePreferences, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { PREF_KEYS } from '@/lib/preferences'
import { KIND_ICONS, WALLET_KINDS, walletKind } from '@/lib/wallet-kind'

/** Home: all the money, and how much of it is cash, in the bank or in mobile banking. */
export function BalanceHero({ wallets }: { wallets: Wallet[] }) {
  const theme = useTheme()
  const t = useT()
  const router = useRouter()
  const { hideAmounts } = usePreferences()
  const sum = (rows: Wallet[]) => rows.reduce((s, w) => s + w.balance, 0)

  return (
    <Press
      onPress={() => router.navigate('/(tabs)/wallets')}
      accessibilityRole="button"
      style={[styles.hero, { backgroundColor: theme.hero }]}>
      <ThemedText themeColor="heroAccent" numberOfLines={1} style={styles.title}>
        {t.home.totalBalance}
      </ThemedText>
      <Money
        hideable
        value={sum(wallets)}
        themeColor="heroText"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={styles.total}
      />
      <View style={styles.split}>
        {WALLET_KINDS.map((kind) => (
          <View key={kind} style={styles.part}>
            <View style={styles.partHead}>
              <Icon name={KIND_ICONS[kind]} size={18} color={theme.heroAccent} />
              <ThemedText type="small" themeColor="heroAccent" numberOfLines={1} style={styles.shrink}>
                {t.wallets.kinds[kind]}
              </ThemedText>
            </View>
            <Money
              hideable
              short
              value={sum(wallets.filter((w) => walletKind(w) === kind))}
              themeColor="heroText"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={styles.partValue}
            />
          </View>
        ))}
      </View>
      <Press
        onPress={() => setSetting(PREF_KEYS.hideAmounts, hideAmounts ? '0' : '1')}
        accessibilityRole="button"
        accessibilityLabel={hideAmounts ? t.home.showAmounts : t.home.hideAmounts}
        style={styles.eye}>
        <MaterialCommunityIcons
          name={hideAmounts ? 'eye-off-outline' : 'eye-outline'}
          size={24}
          color={theme.heroText}
        />
      </Press>
    </Press>
  )
}

const styles = StyleSheet.create({
  hero: { borderRadius: Spacing.four, padding: 20 },
  title: { paddingRight: 44 },
  total: { fontSize: 34, lineHeight: 52, fontWeight: '700' },
  eye: { position: 'absolute', top: Spacing.two, right: Spacing.two, padding: 12 },
  split: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.two },
  part: { flex: 1, borderRadius: 14, padding: 10, backgroundColor: 'rgba(255,255,255,0.12)' },
  partHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  partValue: { fontSize: 16, fontWeight: '700' },
  shrink: { flexShrink: 1 },
})
