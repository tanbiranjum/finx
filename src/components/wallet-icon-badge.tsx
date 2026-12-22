import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { StyleSheet, View } from 'react-native'

import type { WalletIconName } from '@/lib/categories'
import { readableOn } from '@/lib/color'

type Props = {
  name: WalletIconName
  color: string
  size?: number
}

/** Rounded colored badge holding a MaterialCommunityIcons vector glyph. */
export function WalletIconBadge({ name, color, size = 40 }: Props) {
  return (
    <View style={[styles.badge, { width: size, height: size, borderRadius: size / 3, backgroundColor: color }]}>
      <MaterialCommunityIcons name={name} size={size * 0.55} color={readableOn(color)} />
    </View>
  )
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center' },
})
