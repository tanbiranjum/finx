import { StyleSheet, View } from 'react-native'

import { Icon } from '@/components/ui/icon'
import type { WalletIconName } from '@/lib/categories'

type Props = {
  name: WalletIconName
  color: string
  size?: number
}

/** The wallet's picture, on a light shade of its color (33 is 20% in hex). */
export function WalletIconBadge({ name, color, size = 40 }: Props) {
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size, borderRadius: size / 3, borderColor: color, backgroundColor: `${color}33` },
      ]}>
      <Icon name={name} size={size * 0.55} color={color} />
    </View>
  )
}

const styles = StyleSheet.create({
  badge: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
})
