import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { desc, eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { Avatar } from '@/components/avatar'
import { useConfirm } from '@/components/confirm-dialog'
import { DueText } from '@/components/due-text'
import { Money } from '@/components/money'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { deletePerson } from '@/db/repo'
import { debts, persons } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'

export default function PersonDetail() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const { id } = useLocalSearchParams<{ id: string }>()
  const personId = Number(id)

  const { data: personRows } = useLiveQuery(db.select().from(persons).where(eq(persons.id, personId)), [personId])
  const { data: debtRows } = useLiveQuery(
    db.select().from(debts).where(eq(debts.personId, personId)).orderBy(desc(debts.date)),
    [personId],
  )
  const person = personRows?.[0]
  const list = debtRows ?? []
  const net = list
    .filter((d) => d.status === 'open')
    .reduce((s, d) => s + (d.type === 'lend' ? d.outstanding : -d.outstanding), 0)

  const confirmDeletePerson = async () => {
    if (await confirm({ title: t.people.delete, message: t.people.deleteMessage })) {
      await deletePerson(personId)
      router.back()
    }
  }

  if (!person) {
    return (
      <ThemedView style={styles.container}>
        <ThemedText style={styles.empty}>{t.people.notFound}</ThemedText>
      </ThemedView>
    )
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          title: person.name,
          headerRight: () => (
            <Pressable
              onPress={() => router.push(`/modals/person-form?id=${personId}`)}
              hitSlop={14}
              accessibilityLabel={t.common.edit}>
              <MaterialCommunityIcons name="pencil" size={22} color={theme.accent} />
            </Pressable>
          ),
        }}
      />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={[styles.hero, { backgroundColor: theme.hero }]}>
          <View style={styles.heroTop}>
            <Avatar name={person.name} uri={person.avatar} size={56} />
            <View style={styles.flex}>
              <ThemedText type="default" style={{ color: theme.heroText }}>
                {person.name}
              </ThemedText>
              {person.phone ? (
                <ThemedText type="small" style={{ color: theme.heroAccent }}>
                  {person.phone}
                </ThemedText>
              ) : null}
            </View>
          </View>
          <ThemedText type="small" style={{ color: theme.heroAccent }}>
            {net === 0 ? t.common.settled : net > 0 ? t.common.owesYou : t.common.youOwe}
          </ThemedText>
          <Money
            value={Math.abs(net)}
            themeColor="heroText"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={styles.heroAmount}
          />
        </View>

        <ThemedText type="subtitle" style={styles.sectionTitle}>
          {t.people.records}
        </ThemedText>
        {list.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
            {t.people.empty(person.name)}
          </ThemedText>
        ) : (
          <View style={styles.list}>
            {list.map((d) => (
              <Pressable
                key={d.id}
                onPress={() => router.push(`/debt/${d.id}`)}
                style={({ pressed }) => [
                  styles.debt,
                  { backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement },
                ]}>
                <View style={styles.debtTop}>
                  <ThemedText type="default" style={styles.debtTitle}>
                    {d.type === 'lend' ? t.debt.lent : t.debt.borrowed}
                    {d.note ? ` · ${d.note}` : ''}
                  </ThemedText>
                  <Money value={d.type === 'lend' ? d.outstanding : -d.outstanding} signed type="smallBold" />
                </View>
                <ThemedText type="small" themeColor="textSecondary">
                  {f.date(d.date)} ·{' '}
                  {d.carriedTo ? t.debt.moved : d.status === 'settled' ? t.common.settled : t.common.open}
                </ThemedText>
                {d.status === 'open' && d.dueDate ? <DueText dueDate={d.dueDate} /> : null}
              </Pressable>
            ))}
          </View>
        )}

        <Pressable onPress={confirmDeletePerson} style={styles.deleteBtn}>
          <ThemedText type="small" style={{ color: theme.expense, fontWeight: '600' }}>
            {t.people.delete}
          </ThemedText>
        </Pressable>
      </ScrollView>
      <Footer>
        <Button label={t.people.lendBorrow} onPress={() => router.push(`/modals/debt-form?personId=${personId}`)} />
      </Footer>
    </ThemedView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  hero: { borderRadius: Spacing.four, padding: Spacing.four, gap: Spacing.one },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, marginBottom: Spacing.two },
  flex: { flex: 1, gap: 2 },
  heroAmount: { fontSize: 34, fontWeight: '700', lineHeight: 52 },
  deleteBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 22, lineHeight: 34, marginTop: Spacing.two },
  list: { gap: Spacing.two },
  debt: { borderRadius: Spacing.four, padding: Spacing.three, gap: Spacing.one },
  debtTitle: { flex: 1 },
  debtTop: { flexDirection: 'row', gap: Spacing.two, justifyContent: 'space-between', alignItems: 'center' },
  empty: { paddingVertical: Spacing.four, textAlign: 'center' },
})
