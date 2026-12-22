import { ThemedText, type ThemedTextProps } from '@/components/themed-text'
import { useFormat, usePreferences } from '@/hooks/use-preferences'
import { hiddenMoney } from '@/lib/format'

type Props = ThemedTextProps & {
  value: number // minor units
  /** Color positive/negative with semantic tokens. */
  signed?: boolean
  showPlus?: boolean
  /** Show dots instead when the user has hidden amounts. */
  hideable?: boolean
  /** Leave out ".00". */
  short?: boolean
}

export function Money({ value, signed, showPlus, hideable, short, themeColor, ...rest }: Props) {
  const { currency, hideAmounts } = usePreferences()
  const f = useFormat()
  const hidden = hideable && hideAmounts
  const color = signed && !hidden ? (value < 0 ? 'negative' : 'positive') : themeColor
  const prefix = showPlus && value > 0 ? '+' : ''
  return (
    <ThemedText themeColor={color} {...rest}>
      {hidden ? hiddenMoney(currency) : prefix + (short ? f.short(value) : f.money(value))}
    </ThemedText>
  )
}
