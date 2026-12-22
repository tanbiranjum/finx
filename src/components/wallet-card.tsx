import { StyleSheet, View } from 'react-native'

import { Money } from '@/components/money'
import { ThemedText } from '@/components/themed-text'
import { Press } from '@/components/ui/press'
import { WalletIconBadge } from '@/components/wallet-icon-badge'
import { Spacing } from '@/constants/theme'
import { useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import type { WalletIconName } from '@/lib/categories'

type Props = {
  name: string
  balance: number
  color: string
  icon: WalletIconName
  onPress?: () => void
}

export function WalletCard({ name, balance, color, icon, onPress }: Props) {
  const theme = useTheme()
  const t = useT()
  return (
    <Press onPress={onPress} style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <WalletIconBadge name={icon} color={color} />
      <View style={styles.middle}>
        <ThemedText type="default">{name}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t.common.balance}
        </ThemedText>
      </View>
      <Money hideable value={balance} type="smallBold" signed={balance < 0} />
    </Press>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Spacing.four,
  },
  middle: { flex: 1, gap: 2 },
})
