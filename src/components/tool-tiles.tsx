import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { type Href, useRouter } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'

import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { useTools } from '@/hooks/use-tools'
import type { WalletIconName } from '@/lib/categories'

/** Home: the starred tools, then the way to all of them. */
export function ToolTiles() {
  const theme = useTheme()
  const t = useT()
  const router = useRouter()
  const { pinned } = useTools()

  const tile = (key: string, icon: WalletIconName, label: string, href: string) => (
    <Pressable
      key={key}
      onPress={() => router.push(href as Href)}
      accessibilityRole="button"
      style={[styles.tile, { backgroundColor: theme.backgroundElement }]}>
      <MaterialCommunityIcons name={icon} size={24} color={theme.accent} />
      <ThemedText type="small" numberOfLines={2} style={styles.label}>
        {label}
      </ThemedText>
    </Pressable>
  )

  return (
    <View style={styles.tiles}>
      {pinned.map((tool) => tile(tool.key, tool.icon, t.tools.items[tool.key].name, `/tools/${tool.key}`))}
      {tile('all', 'view-grid-outline', pinned.length ? t.tools.all : t.tools.title, '/tools')}
    </View>
  )
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: {
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    padding: Spacing.two,
    borderRadius: Spacing.three,
  },
  label: { textAlign: 'center' },
})
