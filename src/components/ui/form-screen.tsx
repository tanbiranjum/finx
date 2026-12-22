import { useHeaderHeight } from 'expo-router/react-navigation'
import { type ReactNode, useEffect, useState } from 'react'
import { Keyboard, View } from 'react-native'

import { useTheme } from '@/hooks/use-theme'

/**
 * Form page that keeps its footer button above the keyboard. Android no longer resizes the window for us.
 * React Native's KeyboardAvoidingView misses a keyboard that is already open, for example when one form
 * opens another, so the current keyboard is read at the start.
 */
export function FormScreen({ children }: { children: ReactNode }) {
  const theme = useTheme()
  const headerHeight = useHeaderHeight()
  const [height, setHeight] = useState(0)
  const [keyboardTop, setKeyboardTop] = useState(() => Keyboard.metrics()?.screenY)

  useEffect(() => {
    const subs = [
      Keyboard.addListener('keyboardDidShow', (e) => setKeyboardTop(e.endCoordinates.screenY)),
      Keyboard.addListener('keyboardDidHide', () => setKeyboardTop(undefined)),
    ]
    return () => {
      for (const sub of subs) sub.remove()
    }
  }, [])

  const covered = keyboardTop === undefined ? 0 : Math.max(0, headerHeight + height - keyboardTop)
  return (
    <View
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      style={{ flex: 1, backgroundColor: theme.background, paddingBottom: covered }}>
      {children}
    </View>
  )
}
