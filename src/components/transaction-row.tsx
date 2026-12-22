import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { StyleSheet, View } from 'react-native'

import { Money } from '@/components/money'
import { ThemedText } from '@/components/themed-text'
import { Icon } from '@/components/ui/icon'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { useCategories } from '@/hooks/use-categories'
import { useFormat } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'

type Props = {
  type: 'income' | 'expense'
  amount: number
  category: string
  note?: string | null
  date: number
  subtitle?: string
  hasReceipt?: boolean
  onPress?: () => void
}

export function TransactionRow({ type, amount, category, note, date, subtitle, hasReceipt, onPress }: Props) {
  const theme = useTheme()
  const f = useFormat()
  const categories = useCategories()
  const signed = type === 'income' ? amount : -amount
  const Wrapper = onPress ? Press : View
  return (
    <Wrapper style={styles.row} onPress={onPress}>
      <View style={[styles.badge, { backgroundColor: theme.backgroundSelected }]}>
        <Icon name={categories.icon(category)} size={20} color={theme.text} />
      </View>
      <View style={styles.middle}>
        <View style={styles.titleRow}>
          <ThemedText type="default" numberOfLines={2} style={styles.title}>
            {note?.trim() || categories.label(category)}
          </ThemedText>
          {hasReceipt ? <MaterialCommunityIcons name="paperclip" size={14} color={theme.textSecondary} /> : null}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {subtitle ?? f.date(date)}
        </ThemedText>
      </View>
      <Money value={signed} signed showPlus type="smallBold" />
    </Wrapper>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  badge: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  title: { flexShrink: 1 },
})
