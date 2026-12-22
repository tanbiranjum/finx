import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { StyleSheet, View } from 'react-native'

import { Money } from '@/components/money'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'

type Props = {
  direction: 'out' | 'in'
  amount: number // positive minor units
  otherName: string
  note?: string | null
  date: number
}

export function TransferRow({ direction, amount, otherName, note, date }: Props) {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const signed = direction === 'in' ? amount : -amount
  const label = direction === 'in' ? t.transfer.fromName(otherName) : t.transfer.toName(otherName)
  return (
    <View style={styles.row}>
      <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
        <MaterialCommunityIcons name="swap-horizontal" size={20} color={theme.text} />
      </View>
      <View style={styles.middle}>
        <ThemedText type="default" numberOfLines={1}>
          {note?.trim() || t.transfer.title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {label} · {f.date(date)}
        </ThemedText>
      </View>
      <Money value={signed} showPlus type="smallBold" themeColor="textSecondary" />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  badge: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, gap: 2 },
})
