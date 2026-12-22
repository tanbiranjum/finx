import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { and, gte, lt } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { ThemedText } from '@/components/themed-text'
import { Chips, Hint, IconButton, Page } from '@/components/ui/kit'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { transactions } from '@/db/schema'
import { useCategories } from '@/hooks/use-categories'
import { useFormat, usePreferences, useT } from '@/hooks/use-preferences'
import { useToday } from '@/hooks/use-today'
import type { WalletIconName } from '@/lib/categories'
import { bounds, periodLabel, shiftAnchor } from '@/lib/date-range'
import { hiddenMoney } from '@/lib/format'
import { shareImage } from '@/lib/share-image'
import { monthStory } from '@/lib/story'

// Dark enough for white text on every card.
const COLORS = ['#0B6E4F', '#9C2C5A', '#1F4E8C', '#8A4B08', '#5B3A9B']

/** A month as a few bright cards, each one a picture to share. */
export default function StoryScreen() {
  const t = useT()
  const f = useFormat()
  const confirm = useConfirm()
  const { hideAmounts, currency } = usePreferences()
  const categories = useCategories()
  const today = useToday()
  const view = useRef<View>(null)
  const [anchor, setAnchor] = useState(() => new Date())
  const [card, setCard] = useState(0)
  const [hidden, setHidden] = useState<boolean | null>(null)
  const hide = hidden ?? hideAmounts

  const { start, end } = bounds('month', anchor)
  const before = bounds('month', shiftAnchor('month', anchor, -1)).start
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(transactions)
      .where(and(gte(transactions.date, before), lt(transactions.date, end))),
    [before, end],
  )
  const story = monthStory(
    data.filter((x) => x.date >= start),
    // Half a month against a whole one would always look like less.
    end <= today ? data.filter((x) => x.date < start) : [],
    start,
    Math.min(end, today + 86400000),
  )
  const money = (minor: number) => (hide ? hiddenMoney(currency) : f.money(minor))
  const { top, biggest, change } = story
  const saved = story.income - story.spent

  const cards: { icon: WalletIconName; label: string; big: string; small: string }[] = [
    {
      icon: 'wallet',
      label: t.story.spent,
      big: money(story.spent),
      small:
        change === null
          ? t.story.entries(f.digits(story.count))
          : change === 0
            ? t.story.same
            : change < 0
              ? t.story.less(f.digits(-change))
              : t.story.more(f.digits(change)),
    },
  ]
  if (top)
    cards.push({
      icon: categories.icon(top.category),
      label: t.story.top,
      big: categories.label(top.category),
      small: t.story.topShare(f.digits(top.percent)),
    })
  if (biggest)
    cards.push({
      icon: 'trophy',
      label: t.story.biggest,
      big: biggest.note?.trim() || categories.label(biggest.category),
      small: `${money(biggest.amount)} · ${f.date(biggest.date)}`,
    })
  cards.push({
    icon: 'sprout',
    label: t.story.quiet,
    big: t.story.days(f.digits(story.quietDays)),
    small: t.story.quietHint,
  })
  if (story.income > 0)
    cards.push({
      icon: saved >= 0 ? 'piggy-bank' : 'scale-unbalanced',
      label: saved >= 0 ? t.story.saved : t.story.overspent,
      big: money(Math.abs(saved)),
      small: t.story.income(money(story.income)),
    })

  const shown = Math.min(card, cards.length - 1)
  const c = cards[shown]
  const step = (dir: 1 | -1) => {
    setAnchor((a) => shiftAnchor('month', a, dir))
    setCard(0)
  }
  const share = () =>
    shareImage(view).catch(() =>
      confirm({ title: t.hal.failed, message: t.hal.failedMessage, confirmLabel: t.common.ok, destructive: false }),
    )

  return (
    <Page title={t.tools.items.story.name} action={{ label: t.story.share, onPress: share, disabled: !story.count }}>
      <View style={styles.bar}>
        <IconButton icon="chevron-left" label={t.common.previous} onPress={() => step(-1)} />
        <ThemedText style={styles.bold}>{periodLabel('month', anchor, f.lang)}</ThemedText>
        {end <= today ? (
          <IconButton icon="chevron-right" label={t.common.next} onPress={() => step(1)} />
        ) : (
          <View style={styles.blank} />
        )}
      </View>
      {!updatedAt ? null : !story.count ? (
        <Hint>{t.story.empty}</Hint>
      ) : (
        <>
          <View ref={view} collapsable={false} style={[styles.card, { backgroundColor: COLORS[shown] }]}>
            <MaterialCommunityIcons name={c.icon} size={64} color="#ffffff" />
            <ThemedText style={styles.label}>{c.label}</ThemedText>
            <ThemedText style={styles.big} numberOfLines={3} adjustsFontSizeToFit>
              {c.big}
            </ThemedText>
            <ThemedText style={styles.label}>{c.small}</ThemedText>
            <ThemedText style={styles.sign}>{periodLabel('month', anchor, f.lang)} · FinX</ThemedText>
          </View>
          <View style={styles.bar}>
            <IconButton
              icon="arrow-left"
              label={t.common.previous}
              onPress={() => setCard((shown + cards.length - 1) % cards.length)}
            />
            <ThemedText type="small" themeColor="textSecondary">
              {f.digits(shown + 1)} / {f.digits(cards.length)}
            </ThemedText>
            <IconButton icon="arrow-right" label={t.common.next} onPress={() => setCard((shown + 1) % cards.length)} />
          </View>
          <Chips
            options={[
              { value: 0, label: t.home.showAmounts },
              { value: 1, label: t.home.hideAmounts },
            ]}
            value={hide ? 1 : 0}
            onChange={(v) => setHidden(v === 1)}
          />
        </>
      )}
    </Page>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  blank: { width: 48, height: 48 },
  bold: { fontWeight: '700' },
  card: {
    minHeight: 360,
    borderRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { color: '#ffffff', textAlign: 'center' },
  big: { color: '#ffffff', fontSize: 38, lineHeight: 58, fontWeight: '700', textAlign: 'center' },
  sign: { color: '#ffffff', fontSize: 13, marginTop: Spacing.three },
})
