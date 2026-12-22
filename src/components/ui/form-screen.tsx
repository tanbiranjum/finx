import { useHeaderHeight } from 'expo-router/react-navigation'
import type { ReactNode } from 'react'
import { KeyboardAvoidingView } from 'react-native'

import { useTheme } from '@/hooks/use-theme'

/** Form page that keeps its footer button above the keyboard. Android no longer resizes the window for us. */
export function FormScreen({ children }: { children: ReactNode }) {
  const theme = useTheme()
  const headerHeight = useHeaderHeight()
  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      style={{ flex: 1, backgroundColor: theme.background }}>
      {children}
    </KeyboardAvoidingView>
  )
}
