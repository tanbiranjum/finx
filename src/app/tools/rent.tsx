import { useLocalSearchParams, useRouter } from 'expo-router'
import { useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { EmptyState } from '@/components/empty-state'
import { ThemedText } from '@/components/themed-text'
import { Card, Field, Hero, Hint, Label, Page, Row } from '@/components/ui/kit'
import { Spacing } from '@/constants/theme'
import { setSetting } from '@/db/repo'
import { useFormat, usePreferences, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { useSetting } from '@/hooks/use-setting'
import { useToday } from '@/hooks/use-today'
import { monthRange } from '@/lib/budget'
import { periodLabel } from '@/lib/date-range'
import { formatDate, formatMoney } from '@/lib/format'
import { shareImage } from '@/lib/share-image'
import { takaInWords } from '@/lib/words'

const OWNER_KEY = 'rent_owner'
type Bills = { gas: number; water: number; power: number }
type Flat = Bills & { name: string; tenant: string }
type Paid = Bills & { month: number; rent: number; more: number }

// The receipt is always Bangla: it is for the tenant.
const LINES = [
  ['rent', 'বাসা ভাড়া'],
  ['gas', 'গ্যাস'],
  ['water', 'পানি'],
  ['power', 'বিদ্যুৎ'],
  ['more', 'অন্যান্য'],
] as const

/** For landlords: rent and bills of each flat, with a Bangla receipt to share. */
export default function RentScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const { currency } = usePreferences()
  const params = useLocalSearchParams<{ id?: string; bill?: string }>()
  const { rows: flats, ready } = useRecords<Flat>('rent')
  const { rows: bills } = useRecords<Paid>('rent_paid')
  const month = monthRange(useToday()).start
  const savedOwner = useSetting(OWNER_KEY)
  const [typedOwner, setOwner] = useState<string | null>(null)
  const receipt = useRef<View>(null)
  const form = (query: string) => router.push(`/modals/record-form?${query}`)
  const monthName = (ms: number) => periodLabel('month', new Date(ms), f.lang)
  const billsOf = (flatId: number) =>
    bills.filter((b) => b.parentId === flatId).sort((a, b) => b.data.month - a.data.month || b.date - a.date)

  const bill = bills.find((b) => b.id === Number(params.bill))
  const flat = flats.find((x) => x.id === (bill?.parentId ?? Number(params.id)))

  if (flat && bill) {
    const owner = typedOwner ?? savedOwner ?? ''
    const taka = (minor: number) => formatMoney(minor, currency, 'bn')
    const send = async () => {
      await setSetting(OWNER_KEY, owner.trim())
      await shareImage(receipt).catch(() => confirm({ title: t.hal.failed, message: t.hal.failedMessage, info: true }))
    }
    return (
      <Page
        title={t.rent.receipt}
        onEdit={() => form(`kind=rent_paid&id=${bill.id}`)}
        action={{ label: t.rent.send, onPress: send }}>
        <View ref={receipt} collapsable={false} style={styles.receipt}>
          <ThemedText style={styles.title}>ভাড়ার রসিদ</ThemedText>
          <ThemedText style={styles.center}>{periodLabel('month', new Date(bill.data.month), 'bn')}</ThemedText>
          <View style={styles.line} />
          <Pair label="বাসা" value={flat.data.name} />
          {flat.data.tenant ? <Pair label="ভাড়াটিয়া" value={flat.data.tenant} /> : null}
          <Pair label="টাকা পাওয়ার তারিখ" value={formatDate(bill.date, 'bn')} />
          <View style={styles.line} />
          {LINES.map(([key, label]) =>
            bill.data[key] ? <Pair key={key} label={label} value={taka(bill.data[key])} /> : null,
          )}
          <View style={styles.line} />
          <Pair label="মোট" value={taka(bill.amount)} bold />
          {currency === 'BDT' ? <ThemedText style={styles.words}>কথায়: {takaInWords(bill.amount)}</ThemedText> : null}
          {owner.trim() ? <ThemedText style={styles.owner}>{owner.trim()}</ThemedText> : null}
        </View>
        <Field label={t.rent.owner} value={owner} onChangeText={setOwner} maxLength={50} />
      </Page>
    )
  }

  if (flat) {
    const list = billsOf(flat.id)
    const paid = list.some((b) => b.data.month === month)
    const { gas = 0, water = 0, power = 0 } = flat.data
    const preset = JSON.stringify({ rent: flat.amount, gas, water, power })
    return (
      <Page
        title={flat.data.name}
        onEdit={() => form(`kind=rent&id=${flat.id}`)}
        action={{
          label: t.forms.rent_paid.title,
          onPress: () =>
            form(
              `kind=rent_paid&parentId=${flat.id}&note=${encodeURIComponent(flat.data.name)}&preset=${encodeURIComponent(preset)}`,
            ),
        }}>
        <Hero label={t.rent.monthly} value={f.money(flat.amount + gas + water + power)} />
        <Card>
          {flat.data.tenant ? <Row title={t.rent.tenant} value={flat.data.tenant} /> : null}
          <Row
            title={monthName(month)}
            value={paid ? t.rent.paid : t.rent.notPaid}
            valueTone={paid ? 'income' : 'expense'}
          />
        </Card>
        <Label>{list.length ? t.rent.receipts : t.rent.none}</Label>
        {list.length ? (
          <Card>
            {list.map((b) => (
              <Row
                key={b.id}
                icon="file-document"
                title={monthName(b.data.month)}
                subtitle={t.rent.got(f.date(b.date))}
                value={f.money(b.amount)}
                onPress={() => router.push(`/tools/rent?bill=${b.id}`)}
              />
            ))}
          </Card>
        ) : null}
      </Page>
    )
  }

  const got = bills.filter((b) => b.data.month === month).reduce((s, b) => s + b.amount, 0)
  return (
    <Page
      title={t.tools.items.rent.name}
      action={flats.length ? { label: t.forms.rent.title, onPress: () => form('kind=rent') } : undefined}>
      {flats.length ? (
        <>
          <Hero label={t.rent.gotFor(monthName(month))} value={f.money(got)} />
          <Card>
            {flats.map((x) => {
              const paid = billsOf(x.id).some((b) => b.data.month === month)
              return (
                <Row
                  key={x.id}
                  icon="home-city"
                  title={x.data.name}
                  subtitle={x.data.tenant || undefined}
                  value={paid ? t.rent.paid : t.rent.notPaid}
                  valueTone={paid ? 'income' : 'expense'}
                  onPress={() => router.push(`/tools/rent?id=${x.id}`)}
                />
              )
            })}
          </Card>
        </>
      ) : ready ? (
        <EmptyState
          icon="home-city"
          title={t.rent.emptyTitle}
          message={t.rent.emptyMessage}
          actionLabel={t.forms.rent.title}
          onAction={() => form('kind=rent')}
        />
      ) : null}
      {flats.length ? <Hint>{t.rent.hint}</Hint> : null}
    </Page>
  )
}

function Pair({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={styles.pair}>
      <ThemedText style={[styles.ink, bold && styles.bold]}>{label}</ThemedText>
      <ThemedText style={[styles.ink, styles.right, bold && styles.bold]}>{value}</ThemedText>
    </View>
  )
}

const INK = '#1B2A24'
const styles = StyleSheet.create({
  receipt: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#0B6E4F',
    borderRadius: Spacing.three,
    padding: Spacing.four,
    gap: Spacing.two,
  },
  title: { color: '#0B6E4F', fontSize: 26, lineHeight: 40, fontWeight: '700', textAlign: 'center' },
  center: { color: INK, textAlign: 'center' },
  line: { height: 1, backgroundColor: '#C9D8D1' },
  pair: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.three },
  ink: { color: INK },
  right: { flexShrink: 1, textAlign: 'right' },
  bold: { fontWeight: '700', fontSize: 20, lineHeight: 32 },
  words: { color: INK, fontSize: 14, lineHeight: 24 },
  owner: { color: INK, fontWeight: '700', textAlign: 'right', marginTop: Spacing.three },
})
