import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { and, eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { Image } from 'expo-image'
import { type Href, Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, AppState, Keyboard, ScrollView, StyleSheet, View } from 'react-native'
import { EnrichedTextInput, type EnrichedTextInputInstance, type OnChangeStateEvent } from 'react-native-enriched-html'

import { useAuth } from '@/auth/auth-context'
import { useConfirm } from '@/components/confirm-dialog'
import { ThemedText } from '@/components/themed-text'
import { DateField } from '@/components/ui/date-field'
import { Footer } from '@/components/ui/footer'
import { FormScreen } from '@/components/ui/form-screen'
import { Icon } from '@/components/ui/icon'
import { Chips, DeleteLink, Hint, IconButton, Label } from '@/components/ui/kit'
import { Press } from '@/components/ui/press'
import { TextInput } from '@/components/ui/text-input'
import { TimeField } from '@/components/ui/time-field'
import { FONT, Spacing, type Tint } from '@/constants/theme'
import { db } from '@/db/client'
import { addRecord, deleteRecord, updateRecord } from '@/db/repo'
import { records } from '@/db/schema'
import { useAllowReminders } from '@/hooks/use-allow-reminders'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import type { WalletIconName } from '@/lib/categories'
import { isEmptyNote, type NoteData, noteData, noteForForm, textToHtml, withoutImages } from '@/lib/note'
import { addNotePhotos, deleteNotePhotos } from '@/lib/note-photo'
import { parseBazar, parsePrice } from '@/lib/quick'
import { resolveReceipt } from '@/lib/receipt'

const COLORS: Tint[] = ['red', 'orange', 'green', 'teal', 'blue', 'violet', 'pink']

/** The toolbar and about two lines of text, which stay above the keyboard. */
const KEEP_CLEAR = 170

/** Write a note, or send one to the form where it belongs. */
export default function NoteForm() {
  const params = useLocalSearchParams<{ id?: string }>()
  const id = params.id ? Number(params.id) : null
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(records)
      .where(and(eq(records.id, id ?? -1), eq(records.kind, 'note'))),
    [id],
  )
  // Wait for the row, so the editor can start with its text.
  if (!updatedAt || (id !== null && !data[0])) return null
  return <Form id={id} existing={data[0]?.data as NoteData | undefined} />
}

function Form({ id, existing }: { id: number | null; existing?: NoteData }) {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const allowReminders = useAllowReminders()
  const unlocked = useAuth().status === 'unlocked'

  // The editor keeps its own text, so its start value must not follow what is saved later.
  const [start] = useState(() => withoutImages(existing?.html ?? textToHtml(existing?.text ?? '')))
  const [html, setHtml] = useState(start)
  const [title, setTitle] = useState(existing?.title ?? '')
  const [photos, setPhotos] = useState(existing?.photos ?? [])
  const [color, setColor] = useState(existing?.color)
  const [pinned, setPinned] = useState(!!existing?.pinned)
  // One that has already rung is dropped with the next change.
  const [remindAt, setRemindAt] = useState(() =>
    existing?.remindAt && existing.remindAt > Date.now() ? existing.remindAt : undefined,
  )
  // The row above the toolbar.
  const [panel, setPanel] = useState<'color' | 'format' | 'alarm' | null>(null)
  const toggle = (name: 'color' | 'format' | 'alarm') => setPanel(panel === name ? null : name)
  const [style, setStyle] = useState<OnChangeStateEvent>()
  const editor = useRef<EnrichedTextInputInstance>(null)

  const [adding, setAdding] = useState(false)
  const note = noteData({ title, html, photos, color, pinned, remindAt })
  const empty = isEmptyNote(note)

  const row = useRef(id)
  const saved = useRef({
    json: JSON.stringify(noteData({ ...existing, remindAt, html: start })),
    photos: existing?.photos ?? [],
  })
  const gone = useRef(false)
  const drop = async () => {
    gone.current = true
    if (row.current !== null) await deleteRecord(row.current)
    await deleteNotePhotos([...new Set([...photos, ...saved.current.photos])])
  }
  const left = useRef(false)
  /** `late` are photos that were still being copied when the page was left. */
  const store = async (late: string[] = []) => {
    if (gone.current) return deleteNotePhotos(late)
    const kept = [...photos, ...late]
    const data = noteData({ title, html, photos: kept, color, pinned, remindAt })
    const json = JSON.stringify(data)
    if (isEmptyNote(data)) {
      // Everything was erased. Only leaving the page removes the note, not a look at another app.
      if (left.current && row.current !== null) await drop()
      return
    }
    if (json === saved.current.json) return
    const removed = saved.current.photos.filter((p) => !kept.includes(p))
    saved.current = { json, photos: kept }
    if (row.current === null) row.current = await addRecord({ kind: 'note', data })
    else await updateRecord(row.current, { data, date: Date.now() })
    await deleteNotePhotos(removed)
  }

  // Leaving the page or the app saves the note, so nothing written is lost.
  const latest = useRef(store)
  useEffect(() => {
    latest.current = store
  })
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state !== 'active' && latest.current())
    return () => {
      sub.remove()
      left.current = true
      latest.current()
    }
  }, [])

  // The icon shortcut can open this behind the lock. The keyboard would cover the PIN pad, so it waits.
  useEffect(() => {
    if (id === null && unlocked) editor.current?.focus()
  }, [id, unlocked])

  // Focusing a long note makes Android scroll it to another place, and the keyboard can cover the tapped line.
  // So the page goes back to where it was tapped, and up if that line is under the keyboard.
  const scroll = useRef<ScrollView>(null)
  const offset = useRef(0)
  const tapped = useRef<{ y: number; offset: number } | null>(null)
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', (e) => {
      if (!tapped.current) return
      const { y, offset } = tapped.current
      tapped.current = null
      const hidden = Math.max(0, y - (e.endCoordinates.screenY - KEEP_CLEAR))
      // A moment later the page has made room for the keyboard and can scroll that far.
      setTimeout(() => scroll.current?.scrollTo({ y: offset + hidden }), 50)
    })
    return () => sub.remove()
  }, [])

  // A second fast tap must not open two forms.
  const leaving = useRef(false)
  const save = async () => {
    if (leaving.current) return
    leaving.current = true
    await store()
    router.back()
  }
  // The note is stored first and removed by the form, so leaving that form without saving loses nothing.
  const addTo = async (form: string) => {
    if (leaving.current) return
    leaving.current = true
    await store()
    router.replace(`/modals/${form}&noteId=${row.current}` as Href)
  }
  const { line, plain } = noteForForm(note)
  const quick = `quick=${encodeURIComponent(line)}${plain ? '&plain=1' : ''}`
  const price = encodeURIComponent(JSON.stringify(plain ? parseBazar(line) : parsePrice(line)))

  const addPhotos = async (from: 'camera' | 'library') => {
    setAdding(true)
    try {
      const added = await addNotePhotos(from)
      if (left.current) await latest.current(added)
      else setPhotos((old) => [...old, ...added])
    } catch {
      confirm({ title: t.notes.photoFailed, message: t.notes.photoFailedHint, info: true })
    } finally {
      setAdding(false)
    }
  }

  const remove = async () => {
    if (!(await confirm({ title: t.notes.deleteTitle, message: t.notes.deleteMessage }))) return
    await drop()
    router.back()
  }

  const remind = async (at: number) => {
    setRemindAt(at)
    await allowReminders()
  }
  const at = new Date(remindAt ?? 0)
  // Checked every half minute while the page is open.
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  const passed = remindAt !== undefined && remindAt <= now
  const evening = new Date(now).getHours() < 21
  // Days ahead of today, at this hour.
  const later = (days: number, hour: number) => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, hour).getTime()
  }

  const tool = (name: keyof typeof t.notes.tools, icon: WalletIconName, press: () => void, on?: boolean) => (
    <Press
      onPress={press}
      accessibilityRole="button"
      accessibilityLabel={t.notes.tools[name]}
      accessibilityState={{ selected: !!on }}
      style={[styles.tool, on && { backgroundColor: theme.accent }]}>
      <MaterialCommunityIcons name={icon} size={24} color={on ? theme.onAccent : theme.text} />
    </Press>
  )
  const target = (icon: WalletIconName, label: string, form: string) => (
    <Press
      onPress={() => addTo(form)}
      accessibilityRole="button"
      style={[styles.target, { backgroundColor: theme.backgroundElement }]}>
      <Icon name={icon} size={18} color={theme.text} />
      <ThemedText type="small" style={styles.bold}>
        {label}
      </ThemedText>
    </Press>
  )

  return (
    <FormScreen>
      <Stack.Screen
        options={{
          title: id === null ? t.notes.new : t.notes.edit,
          headerRight: () => (
            <View style={styles.header}>
              <IconButton
                icon={remindAt ? 'bell-ring' : 'bell-outline'}
                label={t.reminders.set}
                onPress={() => {
                  Keyboard.dismiss()
                  toggle('alarm')
                }}
              />
              <IconButton
                icon={pinned ? 'pin' : 'pin-outline'}
                label={pinned ? t.notes.unpin : t.notes.pin}
                onPress={() => setPinned(!pinned)}
              />
            </View>
          ),
        }}
      />
      <ScrollView
        ref={scroll}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y
        }}
        scrollEventThrottle={16}
        onTouchStart={(e) => {
          tapped.current = { y: e.nativeEvent.pageY, offset: offset.current }
        }}
        style={color && { backgroundColor: `${theme[color]}1F` }}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled">
        {adding ? <ActivityIndicator color={theme.accent} /> : null}
        {photos.length ? (
          <View style={styles.photos}>
            {photos.map((path) => (
              <View key={path} style={photos.length === 1 ? styles.wide : styles.half}>
                <Press
                  onPress={() => router.push(`/modals/receipt?uri=${encodeURIComponent(path)}`)}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={t.notes.openPhoto}
                  style={[styles.photo, { backgroundColor: theme.backgroundSelected }]}>
                  {/* Seen only when the file is missing, for example after a restore on a new phone. */}
                  <MaterialCommunityIcons name="image-off-outline" size={32} color={theme.textSecondary} />
                  <Image
                    source={{ uri: resolveReceipt(path) }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    accessible={false}
                  />
                </Press>
                <Press
                  onPress={() => {
                    setPhotos(photos.filter((p) => p !== path))
                    // A saved one goes when the note is saved without it.
                    if (!saved.current.photos.includes(path)) deleteNotePhotos([path])
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t.notes.removePhoto}
                  hitSlop={8}
                  style={styles.cross}>
                  <MaterialCommunityIcons name="close" size={20} color="#FFFFFF" />
                </Press>
              </View>
            ))}
          </View>
        ) : null}
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={t.notes.title}
          accessibilityLabel={t.notes.title}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => editor.current?.focus()}
          style={styles.title}
        />
        {remindAt ? (
          <Press
            onPress={() => toggle('alarm')}
            accessibilityRole="button"
            style={[styles.alarm, { backgroundColor: theme.backgroundSelected }]}>
            <MaterialCommunityIcons name="bell-ring" size={18} color={theme.accent} />
            <ThemedText type="small" style={styles.bold}>
              {f.date(remindAt)}, {f.time(remindAt)}
            </ThemedText>
          </Press>
        ) : null}
        <EnrichedTextInput
          ref={editor}
          defaultValue={start}
          onChangeHtml={(e) => setHtml(e.nativeEvent.value)}
          onChangeState={(e) => setStyle(e.nativeEvent)}
          placeholder={t.notes.placeholder}
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel={t.common.note}
          cursorColor={theme.accent}
          linkRegex={null}
          scrollEnabled={false}
          htmlStyle={{
            h2: { fontSize: 22, bold: true },
            ul: { bulletColor: theme.accent, bulletSize: 7, marginLeft: 16, gapWidth: 12 },
            ol: { markerColor: theme.accent, marginLeft: 16, gapWidth: 10 },
            ulCheckbox: { boxColor: theme.accent, boxSize: 22, marginLeft: 0, gapWidth: 12 },
          }}
          style={{ color: theme.text, fontFamily: FONT, fontSize: 17, lineHeight: 30, minHeight: 160 }}
        />
        {empty ? null : (
          <>
            <Label>{t.notes.addTo}</Label>
            <View style={styles.targets}>
              {target('swap-vertical', t.notes.entry, `transaction-form?${quick}`)}
              {target('account-cash-outline', t.notes.debt, `debt-form?${quick}`)}
              {target('bank-transfer', t.notes.transfer, `transfer-form?${quick}`)}
              {target('basket', t.notes.price, `record-form?kind=price&preset=${price}`)}
            </View>
            <Hint>{t.notes.hint}</Hint>
          </>
        )}
        {id === null ? null : <DeleteLink label={t.common.delete} onPress={remove} />}
      </ScrollView>
      <Footer>
        {panel === 'alarm' ? (
          <View style={[styles.alarmPanel, { borderTopColor: theme.border }]}>
            {remindAt ? (
              <>
                <DateField
                  label={t.reminders.when}
                  value={remindAt}
                  onChange={(day) => {
                    if (day !== null) setRemindAt(new Date(day).setHours(at.getHours(), at.getMinutes()))
                  }}
                />
                <TimeField
                  value={at.getHours() * 60 + at.getMinutes()}
                  onChange={(m) => setRemindAt(new Date(remindAt).setHours(Math.floor(m / 60), m % 60, 0, 0))}
                />
                {passed ? <Hint tone="expense">{t.reminders.past}</Hint> : null}
                <DeleteLink
                  label={t.reminders.remove}
                  onPress={() => {
                    setRemindAt(undefined)
                    setPanel(null)
                  }}
                />
              </>
            ) : (
              <>
                <Label>{t.reminders.set}</Label>
                <Chips
                  options={[
                    ...(evening ? [{ value: 'tonight', label: t.reminders.tonight }] : []),
                    { value: 'tomorrow', label: t.reminders.tomorrow },
                    { value: 'week', label: t.reminders.week },
                  ]}
                  value={null}
                  onChange={(v) => remind(v === 'tonight' ? later(0, 21) : later(v === 'week' ? 7 : 1, 10))}
                />
              </>
            )}
          </View>
        ) : null}
        {panel === 'color' ? (
          <View style={styles.colors}>
            {[undefined, ...COLORS].map((c, i) => (
              <Press
                key={c ?? 'none'}
                onPress={() => setColor(c)}
                accessibilityRole="radio"
                accessibilityLabel={c ? t.notes.colorName(f.digits(i)) : t.notes.noColor}
                accessibilityState={{ checked: color === c }}
                style={[styles.swatch, { backgroundColor: c ? theme[c] : theme.backgroundSelected }]}>
                {color === c ? (
                  <MaterialCommunityIcons name="check" size={20} color={c ? theme.background : theme.text} />
                ) : null}
              </Press>
            ))}
          </View>
        ) : null}
        {panel === 'format' ? (
          <View style={[styles.tools, styles.format, { backgroundColor: theme.backgroundElement }]}>
            {tool('bold', 'format-bold', () => editor.current?.toggleBold(), style?.bold.isActive)}
            {tool('heading', 'format-size', () => editor.current?.toggleH2(), style?.h2.isActive)}
            {tool(
              'bullet',
              'format-list-bulleted',
              () => editor.current?.toggleUnorderedList(),
              style?.unorderedList.isActive,
            )}
            {tool(
              'number',
              'format-list-numbered',
              () => editor.current?.toggleOrderedList(),
              style?.orderedList.isActive,
            )}
            {tool('italic', 'format-italic', () => editor.current?.toggleItalic(), style?.italic.isActive)}
            {tool('underline', 'format-underline', () => editor.current?.toggleUnderline(), style?.underline.isActive)}
          </View>
        ) : null}
        <View style={styles.bar}>
          <View style={[styles.tools, styles.grow, { backgroundColor: theme.backgroundElement }]}>
            {tool(
              'check',
              'format-list-checks',
              () => editor.current?.toggleCheckboxList(false),
              style?.checkboxList.isActive,
            )}
            {tool('camera', 'camera-outline', () => addPhotos('camera'))}
            {tool('library', 'image-outline', () => addPhotos('library'))}
            {tool('color', 'palette-outline', () => toggle('color'), panel === 'color')}
            {tool('format', 'format-letter-case', () => toggle('format'), panel === 'format')}
          </View>
          <Press
            onPress={save}
            disabled={empty}
            accessibilityRole="button"
            accessibilityState={{ disabled: empty }}
            style={[styles.save, { backgroundColor: empty ? theme.backgroundSelected : theme.accent }]}>
            <ThemedText style={[styles.bold, { color: empty ? theme.textSecondary : theme.onAccent }]}>
              {t.notes.save}
            </ThemedText>
          </Press>
        </View>
      </Footer>
    </FormScreen>
  )
}

const styles = StyleSheet.create({
  page: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.five, flexGrow: 1 },
  header: { flexDirection: 'row' },
  alarm: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.two,
    minHeight: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: 20,
  },
  alarmPanel: { gap: Spacing.two, paddingTop: Spacing.two, paddingBottom: Spacing.two, borderTopWidth: 1 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  wide: { width: '100%', height: 220 },
  half: { flexGrow: 1, flexBasis: '45%', height: 150 },
  photo: { flex: 1, borderRadius: Spacing.three, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  cross: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  title: { fontSize: 24, fontWeight: '700', paddingVertical: Spacing.one, paddingHorizontal: 0 },
  targets: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  target: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 48,
    paddingHorizontal: Spacing.three,
    borderRadius: 24,
  },
  bold: { fontWeight: '600' },
  colors: { flexDirection: 'row', justifyContent: 'space-between', paddingBottom: Spacing.two },
  swatch: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', gap: Spacing.two },
  tools: { flexDirection: 'row', borderRadius: Spacing.three },
  format: { marginBottom: Spacing.two },
  grow: { flex: 1 },
  tool: { flex: 1, height: 52, borderRadius: Spacing.three, alignItems: 'center', justifyContent: 'center' },
  save: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 20, borderRadius: Spacing.three },
})
