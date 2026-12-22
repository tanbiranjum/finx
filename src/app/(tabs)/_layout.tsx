import { Tabs } from 'expo-router'

import { useReducedMotion } from 'react-native-reanimated'

import { AmmaHome } from '@/components/amma-home'
import { TabBar } from '@/components/tab-bar'
import { usePreferences, useT } from '@/hooks/use-preferences'

export default function TabsLayout() {
  const t = useT()
  const reduceMotion = useReducedMotion()
  if (usePreferences().simple) return <AmmaHome />
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: reduceMotion ? 'none' : 'shift' }}
      tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: t.tabs.home }} />
      <Tabs.Screen name="activity" options={{ title: t.tabs.activity }} />
      <Tabs.Screen name="wallets" options={{ title: t.tabs.wallets }} />
      <Tabs.Screen name="people" options={{ title: t.tabs.people }} />
      <Tabs.Screen name="settings" options={{ title: t.tabs.settings }} />
    </Tabs>
  )
}
