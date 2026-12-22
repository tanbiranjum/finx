import { useRouter } from 'expo-router'

import { EmptyState } from '@/components/empty-state'
import { Card, Hint, Page, Row } from '@/components/ui/kit'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'

/** Notes written in a hurry, waiting to be added somewhere. */
export default function NotesScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const { rows, ready } = useRecords<{ text: string }>('note')
  return (
    <Page title={t.tools.items.notes.name} action={{ label: t.notes.new, onPress: () => router.push('/modals/note') }}>
      {ready && !rows.length ? (
        <EmptyState icon="note-edit-outline" title={t.notes.empty} message={t.notes.emptyHint} />
      ) : null}
      {rows.length ? (
        <>
          <Hint>{t.notes.waitingHint}</Hint>
          <Card>
            {rows.map((r) => (
              <Row
                key={r.id}
                icon="note-outline"
                title={r.data.text}
                subtitle={f.date(r.date)}
                onPress={() => router.push(`/modals/note?id=${r.id}`)}
              />
            ))}
          </Card>
        </>
      ) : null}
    </Page>
  )
}
