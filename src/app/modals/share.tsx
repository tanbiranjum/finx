import { Image } from 'expo-image'
import { type Href, useLocalSearchParams, useRouter } from 'expo-router'
import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing'
import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { EmptyState } from '@/components/empty-state'
import { ThemedText } from '@/components/themed-text'
import { Card, Page, Row } from '@/components/ui/kit'
import { Spacing } from '@/constants/theme'
import { addRecord, findWalletBySmsSender } from '@/db/repo'
import { useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { readShared } from '@/lib/banks'
import { noteData, noteForForm, textToHtml } from '@/lib/note'
import { persistPhoto } from '@/lib/receipt'

/** What the entry form starts with. A bank message is read like an SMS, but the person still checks and saves it. */
async function entryParams(text: string): Promise<string> {
  const read = readShared(text)
  if (read) {
    const wallet = read.bank && (await findWalletBySmsSender(read.bank))
    // The amount goes last: in "৳500 K MART" the K would make it 500 thousand.
    const words = `${read.shop ?? read.note ?? ''} ৳${read.amount / 100}`
    return `type=${read.type}&quick=${encodeURIComponent(words)}${wallet ? `&walletId=${wallet.id}` : ''}`
  }
  // A long message has many numbers. Only a line that speaks of money fills in the amount.
  const long = text.includes('\n') || text.length > 60
  const { line, plain } = noteForForm({ text, ...(long && { title: '' }) })
  return `quick=${encodeURIComponent(line.slice(0, 200))}${plain ? '&plain=1' : ''}`
}

/** Pictures or text shared from another app: keep them as a note, or start an entry with them. */
export default function Share() {
  const { at } = useLocalSearchParams<{ at?: string }>()
  return <Shared key={at} />
}

function Shared() {
  const t = useT()
  const theme = useTheme()
  const router = useRouter()
  const confirm = useConfirm()
  // Read as it is. Expo's "resolved" version would open shared links on the internet.
  const [shared] = useState(getSharedPayloads)
  const [busy, setBusy] = useState(false)
  useEffect(() => clearSharedPayloads(), [])

  const images = shared.filter((s) => s.shareType === 'image').map((s) => s.value)
  const text = shared
    .filter((s) => s.shareType === 'text' || s.shareType === 'url')
    .map((s) => s.value)
    .join('\n')
    .trim()

  const run = async (make: () => Promise<Href>) => {
    if (busy) return
    setBusy(true)
    try {
      router.replace(await make())
    } catch {
      setBusy(false)
      confirm({ title: t.notes.photoFailed, message: t.notes.photoFailedHint, info: true })
    }
  }
  const toNote = async (): Promise<Href> => {
    const photos: string[] = []
    for (const uri of images) photos.push(await persistPhoto({ uri }, 'notes'))
    const id = await addRecord({ kind: 'note', data: noteData({ html: textToHtml(text), photos }) })
    return `/modals/note?id=${id}`
  }
  const toEntry = async (): Promise<Href> => {
    const params = text ? await entryParams(text) : ''
    const receipt = images.length ? `receipt=${encodeURIComponent(await persistPhoto({ uri: images[0] }))}` : ''
    return `/modals/transaction-form?${params}${receipt}` as Href
  }

  if (!images.length && !text)
    return (
      <Page title={t.share.title}>
        <EmptyState icon="image-multiple" title={t.share.nothing} message={t.share.nothingHint} />
      </Page>
    )
  return (
    <Page title={t.share.title}>
      {images.length ? (
        <View style={styles.photos}>
          {images.map((uri) => (
            <Image
              key={uri}
              source={{ uri }}
              style={images.length === 1 ? styles.one : styles.many}
              contentFit="cover"
            />
          ))}
        </View>
      ) : null}
      {text ? (
        <Card>
          <ThemedText numberOfLines={8}>{text}</ThemedText>
        </Card>
      ) : null}
      {busy ? (
        <ActivityIndicator color={theme.accent} />
      ) : (
        <Card>
          {images.length > 1 ? null : (
            <Row
              icon="swap-vertical"
              title={t.notes.entry}
              subtitle={images.length ? t.share.entryPhoto : t.share.entryText}
              onPress={() => run(toEntry)}
            />
          )}
          <Row icon="note-edit-outline" title={t.notes.new} subtitle={t.share.noteHint} onPress={() => run(toNote)} />
        </Card>
      )}
    </Page>
  )
}

const styles = StyleSheet.create({
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  one: { width: '100%', height: 260, borderRadius: Spacing.three },
  many: { flexGrow: 1, flexBasis: '30%', height: 120, borderRadius: Spacing.three },
})
