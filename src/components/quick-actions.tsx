import { type Href, useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { ThemedText } from '@/components/themed-text'
import { Icon } from '@/components/ui/icon'
import { Press } from '@/components/ui/press'
import { Spacing, type Tint } from '@/constants/theme'
import { useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { useTools } from '@/hooks/use-tools'
import type { WalletIconName } from '@/lib/categories'
import { HOME_TOOLS } from '@/lib/tools'

type Action = { icon: WalletIconName; label: string; href: string; tint: Tint }

/** Home: the everyday jobs, then the starred tools, then the way to all tools. */
export function QuickActions() {
  const theme = useTheme()
  const t = useT()
  const router = useRouter()
  const { pinned } = useTools()

  const actions: Action[] = [
    { icon: 'minus-circle', label: t.common.expense, href: '/modals/transaction-form?type=expense', tint: 'red' },
    { icon: 'plus-circle', label: t.common.income, href: '/modals/transaction-form?type=income', tint: 'green' },
    { icon: 'swap-horizontal', label: t.home.move, href: '/modals/transfer-form', tint: 'blue' },
    { icon: 'hand-coin', label: t.home.lend, href: '/modals/debt-form', tint: 'teal' },
    { icon: 'basket', label: t.home.bazar, href: '/tools/bazar', tint: 'orange' },
    { icon: 'chart-donut', label: t.home.budget, href: '/tools/budget', tint: 'violet' },
    { icon: 'note-edit-outline', label: t.home.note, href: '/modals/note', tint: 'pink' },
    ...pinned
      .filter((tool) => !HOME_TOOLS.includes(tool.key))
      .map((tool) => ({
        icon: tool.icon,
        label: t.tools.items[tool.key].name,
        href: `/tools/${tool.key}`,
        tint: 'blue' as const,
      })),
    { icon: 'view-grid', label: t.tools.all, href: '/tools', tint: 'grey' },
  ]

  return (
    <View style={styles.grid}>
      {actions.map(({ icon, label, href, tint }) => (
        <Press key={href} onPress={() => router.push(href as Href)} accessibilityRole="button" style={styles.action}>
          {/* 26 is about 15% in hex. */}
          <View style={[styles.icon, { backgroundColor: `${theme[tint]}26` }]}>
            <Icon name={icon} size={30} color={theme[tint]} />
          </View>
          <ThemedText type="small" numberOfLines={2} style={styles.label}>
            {label}
          </ThemedText>
        </Press>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.three },
  action: { width: '25%', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  icon: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  label: { textAlign: 'center', fontWeight: '600', lineHeight: 20 },
})
