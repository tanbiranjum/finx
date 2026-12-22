import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { Avatar } from '@/components/avatar'
import { DueText } from '@/components/due-text'
import { EmptyState } from '@/components/empty-state'
import { Money } from '@/components/money'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { debts, persons } from '@/db/schema'
import { useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'

export default function PeopleScreen() {
  const theme = useTheme()
  const t = useT()
  const router = useRouter()
  const { data: personRows, updatedAt } = useLiveQuery(db.select().from(persons))
  const { data: debtRows } = useLiveQuery(db.select().from(debts))

  // Net per person: +ve = they owe you, -ve = you owe them.
  const netByPerson = new Map<number, number>()
  for (const d of debtRows ?? []) {
    if (d.status !== 'open') continue
    const sign = d.type === 'lend' ? 1 : -1
    netByPerson.set(d.personId, (netByPerson.get(d.personId) ?? 0) + sign * d.outstanding)
  }

  // The earliest date each person should pay back, or be paid back.
  const dueByPerson = new Map<number, number>()
  for (const d of debtRows ?? [])
    if (d.status === 'open' && d.dueDate)
      dueByPerson.set(d.personId, Math.min(d.dueDate, dueByPerson.get(d.personId) ?? d.dueDate))

  const list = personRows ?? []

  return (
    <ThemedView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <SafeAreaView edges={['top']} style={styles.body}>
          <ThemedText type="subtitle">{t.people.title}</ThemedText>

          {!updatedAt ? null : list.length === 0 ? (
            <EmptyState
              icon="account-group"
              title={t.people.emptyTitle}
              message={t.people.emptyMessage}
              actionLabel={t.people.add}
              onAction={() => router.push('/modals/person-form')}
            />
          ) : (
            <View style={styles.list}>
              {list.map((p) => {
                const net = netByPerson.get(p.id) ?? 0
                const due = dueByPerson.get(p.id)
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => router.push(`/person/${p.id}`)}
                    style={({ pressed }) => [
                      styles.row,
                      { backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement },
                    ]}>
                    <Avatar name={p.name} uri={p.avatar} />
                    <View style={styles.middle}>
                      <ThemedText type="default">{p.name}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {net === 0 ? t.common.settled : net > 0 ? t.common.owesYou : t.common.youOwe}
                      </ThemedText>
                      {due ? <DueText dueDate={due} /> : null}
                    </View>
                    <Money value={net} signed={net !== 0} type="smallBold" />
                  </Pressable>
                )
              })}
            </View>
          )}
        </SafeAreaView>
      </ScrollView>
      {list.length ? (
        <Footer inTabs>
          <Button label={t.people.add} onPress={() => router.push('/modals/person-form')} />
        </Footer>
      ) : null}
    </ThemedView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, paddingBottom: Spacing.six },
  body: { gap: Spacing.three },
  list: { gap: Spacing.two, marginTop: Spacing.two },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Spacing.four,
  },
  middle: { flex: 1, gap: 2 },
})
