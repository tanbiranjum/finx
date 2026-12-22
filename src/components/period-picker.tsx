import { useState } from 'react'
import { Modal, Pressable, StyleSheet, View } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { GRANS, type Gran } from '@/lib/date-range'

type Props = {
  visible: boolean
  gran: Gran
  anchor: Date
  now: Date
  onClose: () => void
  onSelect: (gran: Gran, anchor: Date) => void
}

export function PeriodPicker({ visible, gran, anchor, now, onClose, onSelect }: Props) {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const quickLabels = {
    week: t.period.thisWeek,
    month: t.period.thisMonth,
    year: t.period.thisYear,
    fiscal: t.period.fiscalYear,
    all: t.period.allTime,
  }
  const [pickYear, setPickYear] = useState(anchor.getFullYear())

  const choose = (g: Gran, a: Date) => {
    onSelect(g, a)
    onClose()
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: theme.backgroundElement }]} onPress={() => {}}>
          <View style={styles.handle} />

          <View style={styles.quick}>
            {GRANS.map((g) => (
              <Press
                key={g}
                onPress={() => choose(g, new Date(now))}
                style={[
                  styles.quickBtn,
                  { backgroundColor: theme.background },
                  gran === g && { backgroundColor: theme.accent },
                ]}>
                <ThemedText
                  type="small"
                  numberOfLines={1}
                  style={{ color: gran === g ? theme.onAccent : theme.text, fontWeight: '600' }}>
                  {quickLabels[g]}
                </ThemedText>
              </Press>
            ))}
          </View>

          <ThemedText type="small" themeColor="textSecondary" style={styles.section}>
            {t.period.pickMonth}
          </ThemedText>

          <View style={styles.yearRow}>
            <Press
              onPress={() => setPickYear((v) => v - 1)}
              hitSlop={10}
              accessibilityLabel={t.common.previous}
              style={styles.yearArrow}>
              <ThemedText type="subtitle">‹</ThemedText>
            </Press>
            <Press onPress={() => choose('year', new Date(pickYear, 0, 1))} hitSlop={14}>
              <ThemedText type="default" style={{ fontWeight: '700' }}>
                {f.digits(pickYear)}
              </ThemedText>
            </Press>
            <Press
              onPress={() => setPickYear((v) => v + 1)}
              hitSlop={10}
              accessibilityLabel={t.common.next}
              style={styles.yearArrow}>
              <ThemedText type="subtitle">›</ThemedText>
            </Press>
          </View>

          <View style={styles.grid}>
            {t.monthsShort.map((mLabel, idx) => {
              const active = gran === 'month' && anchor.getFullYear() === pickYear && anchor.getMonth() === idx
              return (
                <Press
                  key={mLabel}
                  onPress={() => choose('month', new Date(pickYear, idx, 1))}
                  style={[
                    styles.month,
                    { backgroundColor: theme.background },
                    active && { backgroundColor: theme.accent },
                  ]}>
                  <ThemedText type="small" style={{ color: active ? theme.onAccent : theme.text, fontWeight: '600' }}>
                    {mLabel}
                  </ThemedText>
                </Press>
              )
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    padding: Spacing.four,
    paddingBottom: Spacing.six,
    gap: Spacing.three,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#8884',
    marginBottom: Spacing.one,
  },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  quickBtn: { paddingHorizontal: Spacing.three, minHeight: 48, justifyContent: 'center', borderRadius: Spacing.four },
  section: { marginTop: Spacing.one },
  yearRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.four },
  yearArrow: { paddingHorizontal: Spacing.two },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  month: {
    width: '23%',
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
    alignItems: 'center',
  },
})
