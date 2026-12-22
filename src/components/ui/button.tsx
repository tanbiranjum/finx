import type { ReactNode } from 'react'
import { ActivityIndicator, type PressableProps, StyleSheet, type ViewStyle } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { usePreferences } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'

export type ButtonVariant = 'primary' | 'success' | 'danger' | 'outline' | 'ghost'
export type ButtonSize = 'sm' | 'md'

type Props = {
  label?: string
  children?: ReactNode
  variant?: ButtonVariant
  size?: ButtonSize
  onPress?: PressableProps['onPress']
  disabled?: boolean
  loading?: boolean
  leftIcon?: ReactNode
  /** Stretch to fill the cross axis (e.g. flex:1 inside a row). */
  fill?: boolean
  style?: ViewStyle
}

export function Button({
  label,
  children,
  variant = 'primary',
  size = 'md',
  onPress,
  disabled,
  loading,
  leftIcon,
  fill,
  style,
}: Props) {
  const theme = useTheme()
  // Amma mode: large text everywhere.
  const { simple } = usePreferences()

  const palette: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
    primary: { bg: theme.accent, fg: theme.onAccent, border: 'transparent' },
    success: { bg: theme.positive, fg: theme.onAccent, border: 'transparent' },
    danger: { bg: theme.negative, fg: theme.onAccent, border: 'transparent' },
    outline: { bg: 'transparent', fg: theme.text, border: theme.border },
    ghost: { bg: 'transparent', fg: theme.accent, border: 'transparent' },
  }
  const isDisabled = disabled || loading
  // Grey, not see-through: faded text on a faded button cannot be read.
  const off = disabled && !loading && variant !== 'ghost' && variant !== 'outline'
  const c = off ? { ...palette[variant], bg: theme.backgroundSelected, fg: theme.textSecondary } : palette[variant]

  return (
    <Press
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      style={[
        styles.base,
        size === 'sm' ? styles.sm : styles.md,
        {
          backgroundColor: c.bg,
          borderColor: c.border,
          borderWidth: variant === 'outline' ? 1 : 0,
        },
        fill && styles.fill,
        isDisabled && !off && { opacity: 0.5 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={c.fg} />
      ) : (
        <>
          {leftIcon}
          {children ?? (
            <ThemedText type="default" style={[styles.label, { color: c.fg }, simple && size === 'md' && styles.large]}>
              {label}
            </ThemedText>
          )}
        </>
      )}
    </Press>
  )
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.three,
  },
  md: { paddingVertical: Spacing.three, paddingHorizontal: Spacing.four },
  sm: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, minHeight: 48 },
  fill: { flex: 1 },
  label: { fontWeight: '700', textAlign: 'center' },
  large: { fontSize: 24, lineHeight: 38 },
})
