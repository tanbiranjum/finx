import { StyleSheet, View } from 'react-native'

import { ThemedText } from '@/components/themed-text'
import { Stepper } from '@/components/ui/kit'
import { Spacing } from '@/constants/theme'
import { useFormat, useT } from '@/hooks/use-preferences'

const DAY = 24 * 60

/** A time of day, as minutes after midnight. */
export function TimeField({ value, onChange }: { value: number; onChange: (minutes: number) => void }) {
  const t = useT()
  const f = useFormat()
  const hour = Math.floor(value / 60)
  const minute = value % 60
  const move = (by: number) => onChange((value + by + DAY) % DAY)
  // Minutes turn around inside their hour, and land on 0, 5, 10.
  const turn = (by: number) => onChange(hour * 60 + ((Math.round(minute / 5) * 5 + by + 60) % 60))
  return (
    <View style={styles.box}>
      <ThemedText style={styles.time}>{f.time(new Date(2026, 0, 1, hour, minute).getTime())}</ThemedText>
      <View style={styles.steps}>
        <Stepper
          label={t.reminders.hour}
          value={f.digits(hour % 12 || 12)}
          onLess={() => move(-60)}
          onMore={() => move(60)}
        />
        <Stepper
          label={t.reminders.minute}
          value={f.digits(String(minute).padStart(2, '0'))}
          onLess={() => turn(-5)}
          onMore={() => turn(5)}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  time: { fontWeight: '700', paddingRight: Spacing.two },
  steps: { flexDirection: 'row' },
})
