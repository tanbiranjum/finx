import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Spacing } from '@/constants/theme'

/** Holds a screen's main button at the bottom, in thumb reach. */
export function Footer({ children, inTabs }: { children: ReactNode; inTabs?: boolean }) {
  const { bottom } = useSafeAreaInsets()
  // The tab bar already keeps tab screens clear of the system bar.
  return <View style={[styles.footer, !inTabs && { paddingBottom: bottom + Spacing.three }]}>{children}</View>
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: Spacing.three, paddingTop: Spacing.two, paddingBottom: Spacing.two },
})
