import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { EmptyState } from '@/components/empty-state'
import { ThemedText } from '@/components/themed-text'
import { Hint, Label, Page } from '@/components/ui/kit'
import { Press } from '@/components/ui/press'
import { TextInput } from '@/components/ui/text-input'
import { Spacing } from '@/constants/theme'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import { type NoteData, type NoteLine, noteLines } from '@/lib/note'
import { resolveReceipt } from '@/lib/receipt'

const MAX_LINES = 8

type Note = { id: number; date: number; data: NoteData; lines: NoteLine[] }

/** All notes in two columns, pinned ones first. */
export default function NotesScreen() {
  const t = useT()
  const theme = useTheme()
  const router = useRouter()
  const [search, setSearch] = useState('')
  const { rows, ready } = useRecords<NoteData>('note')

  const find = search.trim().normalize('NFC').toLowerCase()
  const notes = rows
    .filter((r) => `${r.data.title ?? ''}\n${r.data.text}`.normalize('NFC').toLowerCase().includes(find))
    .map((r) => {
      const lines = r.data.html ? noteLines(r.data.html) : r.data.text.split('\n').map((text) => ({ text }))
      return { ...r, lines: lines.filter((l) => l.text.trim()) }
    })
  const pinned = notes.filter((n) => n.data.pinned)
  const others = notes.filter((n) => !n.data.pinned)

  return (
    <Page title={t.tools.items.notes.name} action={{ label: t.notes.new, onPress: () => router.push('/modals/note') }}>
      {ready && !rows.length ? (
        <EmptyState icon="note-edit-outline" title={t.notes.empty} message={t.notes.emptyHint} />
      ) : null}
      {rows.length ? (
        <View style={[styles.search, { backgroundColor: theme.backgroundElement }]}>
          <MaterialCommunityIcons name="magnify" size={22} color={theme.textSecondary} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t.notes.search}
            accessibilityLabel={t.notes.search}
            style={styles.searchInput}
          />
        </View>
      ) : null}
      {rows.length && !notes.length ? <Hint>{t.notes.noMatch}</Hint> : null}
      {pinned.length ? (
        <View>
          <Label>{t.notes.pinned}</Label>
          <Columns notes={pinned} />
        </View>
      ) : null}
      {others.length ? (
        <View>
          {pinned.length ? <Label>{t.notes.others}</Label> : null}
          <Columns notes={others} />
        </View>
      ) : null}
    </Page>
  )
}

/** Each note goes under the shorter column. The height is a guess, which is enough to keep both about even. */
function Columns({ notes }: { notes: Note[] }) {
  const columns: Note[][] = [[], []]
  const heights = [0, 0]
  for (const n of notes) {
    const to = heights[0] <= heights[1] ? 0 : 1
    columns[to].push(n)
    const words = n.lines.slice(0, MAX_LINES).reduce((sum, l) => sum + Math.min(3, Math.ceil(l.text.length / 20)), 0)
    heights[to] += 3 + (n.data.photos?.length ? 5 : 0) + (n.data.title ? 1.5 : 0) + words
  }
  return (
    <View style={styles.columns}>
      {columns.map((column, i) => (
        <View key={i === 0 ? 'left' : 'right'} style={styles.column}>
          {column.map((n) => (
            <NoteCard key={n.id} note={n} />
          ))}
        </View>
      ))}
    </View>
  )
}

const MARKS = { todo: 'checkbox-blank-outline', done: 'checkbox-marked', bullet: 'circle-small' } as const

function NoteCard({ note: { id, date, data, lines } }: { note: Note }) {
  const theme = useTheme()
  const f = useFormat()
  const router = useRouter()
  const today = useToday()
  const shown = lines.slice(0, MAX_LINES)
  const photos = data.photos ?? []
  // The place in its own list, not in the note: a list can start after some text.
  const place = (i: number) => {
    let first = i
    while (first > 0 && shown[first - 1].mark === 'number') first--
    return i - first + 1
  }
  return (
    <Press
      onPress={() => router.push(`/modals/note?id=${id}`)}
      accessibilityRole="button"
      style={[styles.card, { backgroundColor: data.color ? `${theme[data.color]}26` : theme.backgroundElement }]}>
      {photos.length ? (
        <View style={[styles.cover, { backgroundColor: theme.backgroundSelected }]}>
          <MaterialCommunityIcons name="image-off-outline" size={28} color={theme.textSecondary} />
          <Image source={{ uri: resolveReceipt(photos[0]) }} style={StyleSheet.absoluteFill} contentFit="cover" />
          {photos.length > 1 ? (
            <View style={styles.more}>
              <ThemedText type="small" style={styles.moreText}>
                +{f.digits(photos.length - 1)}
              </ThemedText>
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={styles.words}>
        {data.title ? <ThemedText style={styles.title}>{data.title}</ThemedText> : null}
        {shown.map((l, i) => (
          <View key={i} style={styles.line}>
            {l.mark === 'number' ? (
              <ThemedText type="small" themeColor="textSecondary">
                {f.digits(place(i))}.
              </ThemedText>
            ) : l.mark ? (
              <MaterialCommunityIcons
                name={MARKS[l.mark]}
                size={18}
                color={l.mark === 'done' ? theme.textSecondary : theme.accent}
                style={styles.mark}
              />
            ) : null}
            <ThemedText
              type="small"
              numberOfLines={3}
              themeColor={l.mark === 'done' ? 'textSecondary' : undefined}
              style={[styles.text, l.heading && styles.title, l.mark === 'done' && styles.done]}>
              {l.text}
            </ThemedText>
          </View>
        ))}
        {lines.length > MAX_LINES ? <ThemedText type="small">…</ThemedText> : null}
        {data.remindAt && data.remindAt >= today ? (
          <View style={styles.line}>
            <MaterialCommunityIcons name="bell-ring" size={16} color={theme.accent} style={styles.mark} />
            <ThemedText type="small" style={styles.text}>
              {f.date(data.remindAt)}, {f.time(data.remindAt)}
            </ThemedText>
          </View>
        ) : null}
        <ThemedText type="small" themeColor="textSecondary" style={styles.date}>
          {f.date(date)}
        </ThemedText>
      </View>
    </Press>
  )
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.three,
  },
  searchInput: { flex: 1, minHeight: 52, fontSize: 16 },
  columns: { flexDirection: 'row', gap: Spacing.two },
  column: { flex: 1, gap: Spacing.two },
  card: { borderRadius: 20, overflow: 'hidden' },
  cover: { height: 120, alignItems: 'center', justifyContent: 'center' },
  more: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  moreText: { color: '#FFFFFF', fontWeight: '600' },
  words: { padding: 14, gap: 4 },
  title: { fontSize: 16, lineHeight: 26, fontWeight: '700' },
  line: { flexDirection: 'row', gap: 6 },
  mark: { marginTop: 2 },
  text: { flex: 1 },
  done: { textDecorationLine: 'line-through' },
  date: { marginTop: 4, fontSize: 12, lineHeight: 18 },
})
