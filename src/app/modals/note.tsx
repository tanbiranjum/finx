import { and, eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { type Href, useLocalSearchParams, useRouter } from 'expo-router'
import { useRef, useState } from 'react'

import { useAuth } from '@/auth/auth-context'
import { useConfirm } from '@/components/confirm-dialog'
import { Card, DeleteLink, Field, Hint, Label, Page, Row } from '@/components/ui/kit'
import { db } from '@/db/client'
import { addRecord, deleteRecord, updateRecord } from '@/db/repo'
import { records, type ToolRecord } from '@/db/schema'
import { useT } from '@/hooks/use-preferences'
import { parsePrice } from '@/lib/quick'

/** Write a quick note, or send one to the form where it belongs. */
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
  // Wait for the row, so the field can start with its text.
  if (!updatedAt || (id !== null && !data[0])) return null
  return <Form existing={data[0]} />
}

function Form({ existing }: { existing?: ToolRecord }) {
  const t = useT()
  const router = useRouter()
  const confirm = useConfirm()
  const unlocked = useAuth().status === 'unlocked'
  const [text, setText] = useState(String(existing?.data.text ?? ''))
  const note = text.trim()
  // A second fast tap must not save the note twice.
  const leaving = useRef(false)

  const store = async () => {
    const data = { text: note }
    if (!existing) return addRecord({ kind: 'note', data })
    if (note !== existing.data.text) await updateRecord(existing.id, { data })
    return existing.id
  }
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
    const id = await store()
    router.replace(`/modals/${form}&noteId=${id}` as Href)
  }
  const quick = `quick=${encodeURIComponent(note)}`

  const remove = async () => {
    if (!existing) return
    if (!(await confirm({ title: t.notes.deleteTitle, message: t.notes.deleteMessage }))) return
    await deleteRecord(existing.id)
    router.back()
  }

  return (
    <Page
      title={existing ? t.notes.edit : t.notes.new}
      action={{ label: t.common.save, onPress: save, disabled: !note }}>
      {/* The icon shortcut can open this behind the lock. The keyboard would cover the PIN pad, so it waits. */}
      <Field
        key={String(unlocked)}
        label={t.common.note}
        value={text}
        onChangeText={setText}
        placeholder={t.notes.placeholder}
        autoFocus={!existing && unlocked}
        multiline
        style={{ minHeight: 88 }}
      />
      {note ? (
        <>
          <Label>{t.notes.addTo}</Label>
          <Card>
            <Row icon="swap-vertical" title={t.notes.entry} onPress={() => addTo(`transaction-form?${quick}`)} />
            <Row icon="account-cash-outline" title={t.notes.debt} onPress={() => addTo(`debt-form?${quick}`)} />
            <Row icon="bank-transfer" title={t.notes.transfer} onPress={() => addTo(`transfer-form?${quick}`)} />
            <Row
              icon="basket"
              title={t.notes.price}
              onPress={() =>
                addTo(`record-form?kind=price&preset=${encodeURIComponent(JSON.stringify(parsePrice(note)))}`)
              }
            />
          </Card>
          <Hint>{t.notes.hint}</Hint>
        </>
      ) : null}
      {existing ? <DeleteLink label={t.common.delete} onPress={remove} /> : null}
    </Page>
  )
}
