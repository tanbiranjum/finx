import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { Stack } from 'expo-router'
import { type ReactNode, useRef } from 'react'
import { ScrollView, StyleSheet, Switch, type TextInputProps, View } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { FormScreen } from '@/components/ui/form-screen'
import { Icon } from '@/components/ui/icon'
import { Press } from '@/components/ui/press'
import { TextInput } from '@/components/ui/text-input'
import { Spacing } from '@/constants/theme'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import type { WalletIconName } from '@/lib/categories'

// Small shared pieces for the tool screens, so each screen only holds its own logic.

/** A pushed screen: title, scrolling content, and one main button kept above the keyboard. */
export function Page({
  title,
  action,
  onEdit,
  children,
}: {
  title: string
  /** Shows a pencil in the header. */
  onEdit?: () => void
  action?: { label: string; onPress: () => void | Promise<unknown>; disabled?: boolean }
  children: ReactNode
}) {
  const t = useT()
  // A second fast tap must not save twice. State would be too late for that.
  const busy = useRef(false)
  const press = async () => {
    if (!action || busy.current) return
    busy.current = true
    try {
      await action.onPress()
    } finally {
      busy.current = false
    }
  }
  return (
    <FormScreen>
      <Stack.Screen
        options={{
          title,
          headerRight: onEdit ? () => <IconButton icon="pencil" label={t.common.edit} onPress={onEdit} /> : undefined,
        }}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {action ? (
        <Footer>
          <Button {...action} onPress={press} />
        </Footer>
      ) : null}
    </FormScreen>
  )
}

/** The one big number of a screen. */
export function Hero({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  const theme = useTheme()
  return (
    <View style={[styles.hero, { backgroundColor: theme.hero }]}>
      <ThemedText type="small" themeColor="heroAccent">
        {label}
      </ThemedText>
      <ThemedText themeColor="heroText" numberOfLines={1} adjustsFontSizeToFit style={styles.heroValue}>
        {value}
      </ThemedText>
      {children}
    </View>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
      {children}
    </ThemedText>
  )
}

export function Hint({ children, tone }: { children: ReactNode; tone?: 'expense' }) {
  return (
    <ThemedText type="small" themeColor={tone ?? 'textSecondary'}>
      {children}
    </ThemedText>
  )
}

export function Card({ children }: { children: ReactNode }) {
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      {children}
    </ThemedView>
  )
}

export function Row({
  icon,
  title,
  subtitle,
  value,
  valueTone,
  right,
  onPress,
  onLongPress,
}: {
  icon?: WalletIconName
  title: string
  subtitle?: string
  value?: string
  valueTone?: 'income' | 'expense' | 'textSecondary'
  right?: ReactNode
  onPress?: () => void
  onLongPress?: () => void
}) {
  const theme = useTheme()
  const body = (
    <>
      {icon ? (
        <View style={[styles.icon, { backgroundColor: theme.backgroundSelected }]}>
          <Icon name={icon} size={20} color={theme.text} />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <ThemedText type="default">{title}</ThemedText>
        {subtitle ? (
          <ThemedText type="small" themeColor="textSecondary">
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {value ? (
        <ThemedText type="smallBold" themeColor={valueTone} style={styles.value}>
          {value}
        </ThemedText>
      ) : null}
      {right}
    </>
  )
  if (!onPress && !onLongPress) return <View style={styles.row}>{body}</View>
  return (
    <Press style={styles.row} onPress={onPress} onLongPress={onLongPress} accessibilityRole="button">
      {body}
    </Press>
  )
}

export function Field({ label, style, ...input }: TextInputProps & { label: string }) {
  const theme = useTheme()
  return (
    <View style={styles.field}>
      <Label>{label}</Label>
      <TextInput
        accessibilityLabel={label}
        style={[styles.input, { backgroundColor: theme.backgroundElement }, input.multiline && styles.multiline, style]}
        {...input}
      />
    </View>
  )
}

/** An on/off setting. The whole row can be tapped, not only the small switch. */
export function SwitchRow({
  title,
  subtitle,
  value,
  onChange,
  disabled,
}: {
  title?: string
  subtitle?: string
  value: boolean
  onChange: (on: boolean) => void
  disabled?: boolean
}) {
  const theme = useTheme()
  return (
    <Press
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      style={styles.row}>
      {title ? (
        <View style={styles.switchText}>
          <ThemedText>{title}</ThemedText>
          {subtitle ? <Hint>{subtitle}</Hint> : null}
        </View>
      ) : null}
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <Switch value={value} disabled={disabled} trackColor={{ true: theme.accent }} />
      </View>
    </Press>
  )
}

/** A field for money. Read it with `parseMoney`. */
export function MoneyField(props: TextInputProps & { label: string }) {
  const f = useFormat()
  return <Field keyboardType="decimal-pad" placeholder={f.digits('0.00')} style={styles.money} {...props} />
}

export type ChipOption<T> = { value: T; label: string; icon?: WalletIconName }

/** Pick one of a few options. */
export function Chips<T extends string | number | null>({
  options,
  value,
  onChange,
}: {
  options: ChipOption<T>[]
  value: T
  onChange: (value: T) => void
}) {
  const theme = useTheme()
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = o.value === value
        const color = on ? theme.onAccent : theme.text
        return (
          <Press
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={[styles.chip, { backgroundColor: on ? theme.accent : theme.backgroundElement }]}>
            {o.icon ? <Icon name={o.icon} size={18} color={color} /> : null}
            <ThemedText style={{ color, flexShrink: 1 }}>{o.label}</ThemedText>
          </Press>
        )
      })}
    </View>
  )
}

export function IconPicker({
  icons,
  value,
  onChange,
}: {
  icons: WalletIconName[]
  value: string
  onChange: (icon: WalletIconName) => void
}) {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  return (
    <View style={styles.chips}>
      {icons.map((icon, i) => {
        const on = icon === value
        return (
          <Press
            key={icon}
            onPress={() => onChange(icon)}
            accessibilityRole="radio"
            accessibilityLabel={f.lang === 'bn' ? `${t.wallets.icon} ${f.digits(i + 1)}` : icon.replace(/-/g, ' ')}
            accessibilityState={{ checked: on }}
            style={[styles.iconPick, { backgroundColor: on ? theme.accent : theme.backgroundElement }]}>
            <Icon name={icon} size={24} color={on ? theme.onAccent : theme.text} />
          </Press>
        )
      })}
    </View>
  )
}

/** Minus, a value, plus. */
export function Stepper({
  value,
  label,
  onLess,
  onMore,
}: {
  value: string
  label: string
  onLess: () => void
  onMore: () => void
}) {
  const t = useT()
  return (
    <View style={styles.stepper}>
      <IconButton icon="minus-circle-outline" label={`${label}: ${t.common.less}`} onPress={onLess} />
      <ThemedText style={styles.stepValue}>{value}</ThemedText>
      <IconButton icon="plus-circle-outline" label={`${label}: ${t.common.more}`} onPress={onMore} />
    </View>
  )
}

export function IconButton({ icon, label, onPress }: { icon: WalletIconName; label: string; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.iconButton}>
      <MaterialCommunityIcons name={icon} size={22} color={theme.textSecondary} />
    </Press>
  )
}

/** Quiet red text button at the end of a form or detail screen. */
export function DeleteLink({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Press onPress={onPress} style={styles.delete} accessibilityRole="button">
      <MaterialCommunityIcons name="trash-can-outline" size={18} color={theme.expense} />
      <ThemedText type="small" style={{ color: theme.expense, fontWeight: '600' }}>
        {label}
      </ThemedText>
    </Press>
  )
}

const styles = StyleSheet.create({
  page: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.five },
  hero: { borderRadius: Spacing.four, padding: Spacing.four, gap: Spacing.one },
  heroValue: { fontSize: 34, lineHeight: 52, fontWeight: '700' },
  label: { marginBottom: Spacing.one },
  card: { borderRadius: Spacing.four, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 56, paddingVertical: Spacing.one },
  value: { flexShrink: 1, textAlign: 'right' },
  rowText: { flexGrow: 1, flexShrink: 1, flexBasis: '45%', gap: 2 },
  switchText: { flex: 1, gap: 2 },
  icon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  field: {},
  input: { borderRadius: Spacing.three, padding: Spacing.three, fontSize: 16 },
  multiline: { minHeight: 160, textAlignVertical: 'top' },
  money: { fontSize: 22, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 48,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.four,
  },
  iconPick: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepValue: { minWidth: 32, textAlign: 'center', fontWeight: '700' },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  delete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.one, minHeight: 48 },
})
