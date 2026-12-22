import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Button } from '@/components/ui/button'
import { IconButton, Label } from '@/components/ui/kit'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'

type Props = {
  label: string
  value: number | null
  /** Local midnight of the picked day, or null when cleared. */
  onChange: (date: number | null) => void
  /** Offer "No date". */
  optional?: boolean
}

/** A day, picked from a month calendar. */
export function DateField({ label, value, onChange, optional }: Props) {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(() => new Date())

  const show = () => {
    const d = new Date(value ?? Date.now())
    setMonth(new Date(d.getFullYear(), d.getMonth(), 1))
    setOpen(true)
  }
  const pick = (date: number | null) => {
    onChange(date)
    setOpen(false)
  }
  const step = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))

  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells = [
    ...Array.from({ length: month.getDay() }, () => null),
    ...Array.from({ length: count }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1).getTime()),
  ]
  const chosen = value === null ? null : new Date(value).setHours(0, 0, 0, 0)

  return (
    <View>
      <Label>{label}</Label>
      <Press
        onPress={show}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value === null ? t.common.noDate : f.date(value)}`}
        style={[styles.field, { backgroundColor: theme.backgroundElement }]}>
        <ThemedText themeColor={value === null ? 'textSecondary' : 'text'}>
          {value === null ? t.common.noDate : f.date(value)}
        </ThemedText>
        <MaterialCommunityIcons name="calendar" size={22} color={theme.textSecondary} />
      </Press>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: theme.background }]} onPress={() => {}}>
            <View style={styles.head}>
              <IconButton icon="chevron-left" label={t.common.previous} onPress={() => step(-1)} />
              <ThemedText style={styles.month}>
                {t.monthsShort[month.getMonth()]} {f.digits(month.getFullYear())}
              </ThemedText>
              <IconButton icon="chevron-right" label={t.common.next} onPress={() => step(1)} />
            </View>
            <ScrollView contentContainerStyle={styles.grid}>
              {t.weekdaysShort.map((d) => (
                <View key={d} style={styles.cell}>
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} adjustsFontSizeToFit>
                    {d}
                  </ThemedText>
                </View>
              ))}
              {cells.map((date, i) =>
                date === null ? (
                  <View key={`blank-${i}`} style={styles.cell} />
                ) : (
                  <Press
                    key={date}
                    onPress={() => pick(date)}
                    accessibilityRole="button"
                    accessibilityLabel={f.date(date)}
                    accessibilityState={{ selected: date === chosen }}
                    style={[styles.cell, styles.day, date === chosen && { backgroundColor: theme.accent }]}>
                    <ThemedText style={{ color: date === chosen ? theme.onAccent : theme.text }}>
                      {f.digits(new Date(date).getDate())}
                    </ThemedText>
                  </Press>
                ),
              )}
            </ScrollView>
            {optional ? <Button variant="ghost" label={t.common.noDate} onPress={() => pick(null)} /> : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: Spacing.two },
  sheet: {
    borderRadius: Spacing.four,
    padding: Spacing.one,
    maxHeight: '100%',
    gap: Spacing.two,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  day: { borderRadius: 14 },
})
