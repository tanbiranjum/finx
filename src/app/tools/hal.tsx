import { and, eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'
import { useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { ThemedText } from '@/components/themed-text'
import { Button } from '@/components/ui/button'
import { DateField } from '@/components/ui/date-field'
import { Card, Field, Hero, Hint, Label, Page, Row } from '@/components/ui/kit'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { openNewKhata, setSetting } from '@/db/repo'
import { debts, persons } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useSetting } from '@/hooks/use-setting'
import { formatDate, localDigits } from '@/lib/format'
import { banglaYear, KHATA_SHOP_KEY, KHATA_YEAR_KEY } from '@/lib/khata'
import { shareImage } from '@/lib/share-image'

/** Halkhata: who still owes what, a new khata for the new year, and an invitation card. */
export default function HalkhataScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const card = useRef<View>(null)
  const { data } = useLiveQuery(
    db
      .select({ id: debts.id, personId: persons.id, name: persons.name, outstanding: debts.outstanding })
      .from(debts)
      .innerJoin(persons, eq(debts.personId, persons.id))
      .where(and(eq(debts.type, 'lend'), eq(debts.status, 'open'))),
  )
  const [year] = useState(() => banglaYear(new Date()))
  const openedYear = Number(useSetting(KHATA_YEAR_KEY) ?? 0)
  const savedShop = useSetting(KHATA_SHOP_KEY)
  const [shop, setShop] = useState<string | null>(null)
  const [place, setPlace] = useState('')
  const [date, setDate] = useState<number | null>(null)
  const name = shop ?? savedShop ?? ''

  const people = new Map<number, { name: string; total: number }>()
  for (const d of data) {
    const p = people.get(d.personId) ?? { name: d.name, total: 0 }
    people.set(d.personId, { ...p, total: p.total + d.outstanding })
  }
  const list = [...people].sort((a, b) => b[1].total - a[1].total)
  const total = list.reduce((s, [, p]) => s + p.total, 0)

  const open = async () => {
    const ok = await confirm({
      title: t.hal.openTitle(f.digits(year)),
      message: t.hal.openMessage,
      confirmLabel: t.hal.open,
      destructive: false,
    })
    if (!ok) return
    await openNewKhata(t.hal.note(f.digits(year)))
    await setSetting(KHATA_YEAR_KEY, String(year))
  }

  const send = async () => {
    await setSetting(KHATA_SHOP_KEY, name.trim())
    await shareImage(card).catch(() =>
      confirm({ title: t.hal.failed, message: t.hal.failedMessage, confirmLabel: t.common.ok, destructive: false }),
    )
  }

  return (
    <Page title={t.tools.items.hal.name} action={{ label: t.hal.send, onPress: send, disabled: !name.trim() }}>
      <Hero label={t.hal.owed} value={f.money(total)} />
      {list.length ? (
        <Card>
          {list.map(([id, p]) => (
            <Row
              key={id}
              icon="account"
              title={p.name}
              value={f.money(p.total)}
              onPress={() => router.push(`/person/${id}`)}
            />
          ))}
        </Card>
      ) : (
        <Hint>{t.hal.nobody}</Hint>
      )}
      {list.length && openedYear !== year ? (
        <>
          <Button variant="outline" label={t.hal.openTitle(f.digits(year)).replace('?', '')} onPress={open} />
          <Hint>{t.hal.openHint}</Hint>
        </>
      ) : null}

      <View>
        <Label>{t.hal.card}</Label>
        {/* Always Bangla and always these colours: it is a picture for other people. */}
        <View ref={card} collapsable={false} style={styles.card}>
          <View style={styles.inner}>
            <ThemedText style={styles.small}>শুভ নববর্ষ {localDigits(year, 'bn')}</ThemedText>
            <ThemedText style={styles.big}>শুভ হালখাতা</ThemedText>
            <ThemedText style={styles.text}>নতুন বছরের নতুন খাতায় আপনাকে সাদর আমন্ত্রণ।</ThemedText>
            {date ? <ThemedText style={styles.bold}>{formatDate(date, 'bn')}</ThemedText> : null}
            {place.trim() ? <ThemedText style={styles.text}>{place.trim()}</ThemedText> : null}
            <ThemedText style={styles.shop}>{name.trim() || '—'}</ThemedText>
          </View>
        </View>
      </View>
      <Field label={t.hal.shop} value={name} onChangeText={setShop} maxLength={50} />
      <DateField label={t.common.date} value={date} onChange={setDate} optional />
      <Field label={t.hal.place} value={place} onChangeText={setPlace} maxLength={80} />
    </Page>
  )
}

const RED = '#B3141D'
const styles = StyleSheet.create({
  card: { backgroundColor: RED, padding: Spacing.three, borderRadius: Spacing.three },
  inner: {
    backgroundColor: '#FFF6E0',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#E0A100',
    borderRadius: Spacing.two,
    padding: Spacing.four,
    alignItems: 'center',
    gap: Spacing.two,
  },
  small: { color: '#7A4B00', fontWeight: '600' },
  big: { color: RED, fontSize: 36, lineHeight: 56, fontWeight: '700', textAlign: 'center' },
  text: { color: '#3B2A14', textAlign: 'center' },
  bold: { color: '#3B2A14', fontWeight: '700', textAlign: 'center' },
  shop: { color: RED, fontSize: 20, lineHeight: 32, fontWeight: '700', textAlign: 'center' },
})
