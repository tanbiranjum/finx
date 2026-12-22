import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'
import { ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { EmptyState } from '@/components/empty-state'
import { Money } from '@/components/money'
import { ThemedText } from '@/components/themed-text'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { Press } from '@/components/ui/press'
import { WalletCard } from '@/components/wallet-card'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { wallets } from '@/db/schema'
import { useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { walletIcon } from '@/lib/wallet-kind'

export default function WalletsScreen() {
  const theme = useTheme()
  const t = useT()
  const router = useRouter()
  const { data, updatedAt } = useLiveQuery(db.select().from(wallets))
  const list = data ?? []
  const total = list.reduce((s, w) => s + w.balance, 0)

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.body}>
          <View style={styles.head}>
            <View>
              <ThemedText type="subtitle">{t.wallets.title}</ThemedText>
              <Money hideable value={total} type="small" themeColor="textSecondary" />
            </View>
            {list.length >= 2 ? (
              <Press
                onPress={() => router.push('/modals/transfer-form')}
                accessibilityRole="button"
                style={[styles.iconBtn, { backgroundColor: theme.backgroundElement }]}>
                <MaterialCommunityIcons name="swap-horizontal" size={20} color={theme.text} />
                <ThemedText type="small">{t.common.transfer}</ThemedText>
              </Press>
            ) : null}
          </View>

          {!updatedAt ? null : list.length === 0 ? (
            <EmptyState
              icon="wallet-plus"
              title={t.wallets.emptyTitle}
              message={t.wallets.emptyMessage}
              actionLabel={t.wallets.add}
              onAction={() => router.push('/modals/wallet-form')}
            />
          ) : (
            <View style={styles.list}>
              {list.map((w) => (
                <WalletCard
                  key={w.id}
                  name={w.name}
                  balance={w.balance}
                  color={w.color}
                  icon={walletIcon(w)}
                  onPress={() => router.push(`/wallet/${w.id}`)}
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>
      {list.length ? (
        <Footer inTabs>
          <Button label={t.wallets.add} onPress={() => router.push('/modals/wallet-form')} />
        </Footer>
      ) : null}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, paddingBottom: Spacing.six },
  body: { gap: Spacing.three },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iconBtn: {
    flexDirection: 'row',
    gap: Spacing.two,
    minHeight: 48,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Spacing.three,
  },
  list: { gap: Spacing.two, marginTop: Spacing.two },
})
