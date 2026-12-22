import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { type Href, useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { Card, Hint, Label, Page, Row } from '@/components/ui/kit'
import { Press } from '@/components/ui/press'
import { useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { useTools } from '@/hooks/use-tools'
import { HOME_TOOLS, TOOL_GROUPS, TOOLS } from '@/lib/tools'

export default function ToolsScreen() {
  const theme = useTheme()
  const t = useT()
  const router = useRouter()
  const { pinned, toggle } = useTools()

  return (
    <Page title={t.tools.title}>
      <Hint>{t.tools.intro}</Hint>
      {TOOL_GROUPS.map((group) => (
        <View key={group}>
          <Label>{t.tools.groups[group]}</Label>
          <Card>
            {TOOLS.filter((tool) => tool.group === group).map((tool) => {
              const { name, hint } = t.tools.items[tool.key]
              const on = pinned.includes(tool)
              return (
                <Row
                  key={tool.key}
                  icon={tool.icon}
                  title={name}
                  subtitle={hint}
                  onPress={() => router.push(`/tools/${tool.key}` as Href)}
                  right={
                    HOME_TOOLS.includes(tool.key) ? undefined : (
                      <Press
                        onPress={() => toggle(tool.key, !on)}
                        accessibilityRole="switch"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={t.tools.pin(name)}
                        style={styles.pin}>
                        <MaterialCommunityIcons
                          name={on ? 'star' : 'star-outline'}
                          size={24}
                          color={on ? theme.accent : theme.textSecondary}
                        />
                      </Press>
                    )
                  }
                />
              )
            })}
          </Card>
        </View>
      ))}
    </Page>
  )
}

const styles = StyleSheet.create({
  pin: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
})
