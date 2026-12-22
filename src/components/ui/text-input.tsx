import { TextInput as RNTextInput, type TextInputProps } from 'react-native'

import { FONT } from '@/constants/theme'
import { useTheme } from '@/hooks/use-theme'

/** Text field in the app font and colors. */
export function TextInput({ style, ...rest }: TextInputProps) {
  const theme = useTheme()
  return (
    <RNTextInput
      placeholderTextColor={theme.textSecondary}
      style={[{ color: theme.text, fontFamily: FONT }, style]}
      {...rest}
    />
  )
}
