import { StyleSheet, View } from 'react-native'

import { ThemedText } from '@/components/themed-text'
import { IconButton } from '@/components/ui/kit'
import { Spacing } from '@/constants/theme'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { periodLabel, shiftAnchor } from '@/lib/date-range'

/** A month, one step back or forward. The value is the first midnight of the month. */
export function MonthPicker({ value, onChange }: { value: number; onChange: (month: number) => void }) {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const step = (by: 1 | -1) => onChange(shiftAnchor('month', new Date(value), by).getTime())
  return (
    <View style={[styles.box, { backgroundColor: theme.backgroundElement }]}>
      <IconButton icon="chevron-left" label={t.common.previous} onPress={() => step(-1)} />
      <ThemedText style={styles.label}>{periodLabel('month', new Date(value), f.lang)}</ThemedText>
      <IconButton icon="chevron-right" label={t.common.next} onPress={() => step(1)} />
    </View>
  )
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    borderRadius: Spacing.three,
  },
  label: { fontWeight: '700' },
})
