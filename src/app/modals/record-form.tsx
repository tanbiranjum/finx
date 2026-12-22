import { eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { DateField } from '@/components/ui/date-field'
import { Chips, DeleteLink, Field, Hint, Label, MoneyField, Page } from '@/components/ui/kit'
import { db } from '@/db/client'
import { addRecord, deleteRecord, updateRecord, updateTransaction } from '@/db/repo'
import { records, type ToolRecord, wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { dayStart } from '@/lib/date-range'
import { asciiDigits, parseMoney } from '@/lib/format'
import { type FormKind, type FormSpec, RECORD_FORMS } from '@/lib/record-forms'
import { namesIn } from '@/lib/split'

type Params = {
  kind: FormKind
  id?: string
  parentId?: string
  amount?: string
  note?: string
  members?: string
  max?: string
}

function categoryOf(entry: NonNullable<FormSpec['entry']>, data: Record<string, unknown>): string {
  const by = entry.categoryBy
  return by?.map[String(data[by.key])] ?? entry.category
}

/** Midnight marks a bill the app posted, so a day picked as today gets the time, and an unchanged day keeps its own. */
function withTime(day: number, saved: number | undefined): number {
  if (saved !== undefined && dayStart(day) === dayStart(saved)) return saved
  return dayStart(day) === dayStart(Date.now()) ? Date.now() : day
}

/** Add or change one record of any tool. The fields come from `RECORD_FORMS`. */
export default function RecordForm() {
  const params = useLocalSearchParams<Params>()
  const id = params.id ? Number(params.id) : null
  const { data, updatedAt } = useLiveQuery(
    db
      .select()
      .from(records)
      .where(eq(records.id, id ?? -1)),
    [id],
  )
  // Wait for the row, so the fields can start with its values.
  if (!updatedAt || (id !== null && !data[0])) return null
  return <Form params={params} existing={data[0]} />
}

function Form({ params, existing }: { params: Params; existing?: ToolRecord }) {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const { data: walletRows } = useLiveQuery(db.select().from(wallets))
  const parentId = existing?.parentId ?? (params.parentId ? Number(params.parentId) : null)
  const { data: parents } = useLiveQuery(
    db
      .select()
      .from(records)
      .where(eq(records.id, parentId ?? -1)),
    [parentId],
  )
  const members = namesIn(String(parents[0]?.data.members ?? ''))
  const spec: FormSpec = RECORD_FORMS[params.kind]
  const labels: Record<string, string> = t.forms[params.kind]
  const options: Record<string, string> = t.forms.options

  const typedMoney = (minor: number) => (minor ? f.digits(minor / 100) : '')
  // Text fields hold what was typed. Dates hold milliseconds, choices hold their value.
  const [values, setValues] = useState<Record<string, string | number | null>>(() => {
    const start: Record<string, string | number | null> = {}
    for (const { key, type, options: choices } of spec.fields) {
      const saved = key === 'amount' ? existing?.amount : key === 'date' ? existing?.date : existing?.data[key]
      if (type === 'money') start[key] = typedMoney(Number(saved ?? (key === 'amount' ? (params.amount ?? 0) : 0)))
      else if (type === 'number') start[key] = saved == null ? '' : f.digits(String(saved))
      else if (type === 'date') start[key] = existing ? ((saved as number) ?? null) : new Date().setHours(0, 0, 0, 0)
      else if (type === 'choice') start[key] = (saved as string) ?? choices?.[0] ?? null
      else start[key] = (saved as string) ?? (key === 'members' ? (params.members ?? '') : '')
    }
    return start
  })
  const [walletId, setWalletId] = useState<number | null | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const from = walletId === undefined ? (walletRows[0]?.id ?? null) : walletId

  const set = (key: string, value: string | number | null) => setValues((v) => ({ ...v, [key]: value }))
  const read = (key: string, type: string) => {
    const v = values[key]
    if (type === 'money') return parseMoney(String(v ?? ''))
    if (type === 'number') return Number.parseInt(asciiDigits(String(v ?? '')), 10) || 0
    if (type === 'member') return v || members[0]
    return typeof v === 'string' ? v.trim() : v
  }
  // `max` limits the count, or the amount in a form without one.
  const limited = (type: string) => type === (spec.fields.some((x) => x.type === 'number') ? 'number' : 'money')
  const max = params.max ? Number(params.max) : null
  const tooMany = max !== null && spec.fields.some((x) => limited(x.type) && Number(read(x.key, x.type)) > max)
  const complete =
    !tooMany && spec.fields.every(({ key, type, optional }) => optional || type === 'wallet' || read(key, type))

  const save = async () => {
    setSaving(true)
    const data: Record<string, unknown> = { ...existing?.data }
    let amount = existing?.amount ?? 0
    let date = existing?.date ?? Date.now()
    for (const { key, type } of spec.fields) {
      if (type === 'wallet') continue
      const value = read(key, type)
      if (key === 'amount') amount = value as number
      else if (key === 'date') date = withTime(value as number, existing?.date)
      else data[key] = value
    }
    if (existing) {
      if (existing.transactionId) {
        const by = spec.entry?.categoryBy
        const moved = spec.entry && by && data[by.key] !== existing.data[by.key]
        const category = moved ? categoryOf(spec.entry as NonNullable<FormSpec['entry']>, data) : undefined
        await updateTransaction(existing.transactionId, { amount, date, ...(category && { category }) })
      }
      await updateRecord(existing.id, { amount, date, data })
    } else {
      const wantsEntry = spec.entry && spec.fields.some((x) => x.type === 'wallet')
      await addRecord({
        kind: params.kind,
        parentId,
        amount,
        date,
        data,
        entry:
          spec.entry && wantsEntry && from
            ? {
                type: spec.entry.type,
                category: categoryOf(spec.entry, data),
                walletId: from,
                note: params.note || String(data.what || data.name || '') || undefined,
              }
            : undefined,
      })
    }
    router.back()
  }

  const remove = async () => {
    if (!existing) return
    const message = existing.transactionId ? t.forms.deleteMoney : t.forms.deleteOnly
    if (!(await confirm({ title: t.forms.deleteTitle, message }))) return
    await deleteRecord(existing.id)
    // The page of the deleted record is right below this form, so leave both.
    if (spec.page) router.dismiss(2)
    else router.back()
  }

  return (
    <Page
      title={existing ? t.common.edit : labels.title}
      action={{ label: t.common.save, onPress: save, disabled: !complete || saving }}>
      {spec.fields.map(({ key, type, options: choices, optional }, i) => {
        const label = labels[key] + (optional ? ` (${t.common.optional})` : '')
        const text = String(values[key] ?? '')
        const focus = !existing && i === 0
        if (type === 'money')
          return <MoneyField key={key} label={label} value={text} onChangeText={(v) => set(key, v)} autoFocus={focus} />
        if (type === 'date')
          return (
            <DateField
              key={key}
              label={label}
              value={values[key] as number | null}
              optional={optional}
              onChange={(v) => set(key, v)}
            />
          )
        if (type === 'choice' || type === 'member')
          return (
            <View key={key}>
              <Label>{label}</Label>
              <Chips
                options={
                  type === 'member'
                    ? [...new Set([...members, ...(text ? [text] : [])])].map((value) => ({ value, label: value }))
                    : (choices ?? []).map((value) => ({ value, label: options[value] }))
                }
                value={text || (members[0] ?? '')}
                onChange={(v) => set(key, v)}
              />
            </View>
          )
        if (type === 'wallet')
          return existing ? null : (
            <View key={key}>
              <Label>{label}</Label>
              <Chips<number | null>
                options={[
                  ...walletRows.map((w) => ({ value: w.id as number | null, label: w.name })),
                  { value: null, label: t.common.noWallet },
                ]}
                value={from}
                onChange={setWalletId}
              />
            </View>
          )
        return (
          <Field
            key={key}
            label={label}
            value={text}
            onChangeText={(v) => set(key, v)}
            autoFocus={focus}
            keyboardType={type === 'number' ? 'number-pad' : 'default'}
          />
        )
      })}
      {tooMany && max !== null ? (
        <Hint tone="expense">{t.forms.max(params.kind === 'jar_out' ? f.money(max) : f.digits(max))}</Hint>
      ) : null}
      {existing ? <DeleteLink label={t.forms.deleteTitle} onPress={remove} /> : null}
    </Page>
  )
}
