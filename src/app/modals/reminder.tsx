import { eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Linking, Share, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Field, Hint, Page } from '@/components/ui/kit'
import { db } from '@/db/client'
import { debts, persons } from '@/db/schema'
import { usePreferences, useT } from '@/hooks/use-preferences'
import { mobileNumber, reminderText } from '@/lib/khata'

/** A polite reminder in Bangla, sent by the person from their own WhatsApp or SMS app. */
export default function Reminder() {
  const t = useT()
  const { currency } = usePreferences()
  const confirm = useConfirm()
  const debtId = Number(useLocalSearchParams<{ debtId: string }>().debtId)
  const { data } = useLiveQuery(
    db
      .select({ name: persons.name, phone: persons.phone, amount: debts.outstanding, dueDate: debts.dueDate })
      .from(debts)
      .innerJoin(persons, eq(debts.personId, persons.id))
      .where(eq(debts.id, debtId)),
    [debtId],
  )
  const [typed, setTyped] = useState<string | null>(null)
  const debt = data[0]
  if (!debt) return null

  const text = typed ?? reminderText({ ...debt, currency })
  const mobile = mobileNumber(debt.phone)
  const share = () => Share.share({ message: text })
  const open = async (url: string) => {
    try {
      await Linking.openURL(url)
    } catch {
      const ok = await confirm({
        title: t.reminder.cannotOpen,
        message: t.reminder.cannotOpenMessage,
        confirmLabel: t.reminder.other,
        destructive: false,
      })
      if (ok) share()
    }
  }

  return (
    <Page
      title={t.reminder.title}
      action={
        mobile
          ? {
              label: t.reminder.whatsapp,
              onPress: () => open(`whatsapp://send?phone=${mobile}&text=${encodeURIComponent(text)}`),
            }
          : { label: t.common.share, onPress: share }
      }>
      <Field label={t.reminder.message} value={text} onChangeText={setTyped} multiline />
      <Hint>{mobile ? t.reminder.hint : t.reminder.noPhone}</Hint>
      {mobile ? (
        <View style={{ gap: 8 }}>
          <Button
            variant="outline"
            label={t.reminder.sms}
            onPress={() => open(`sms:+${mobile}?body=${encodeURIComponent(text)}`)}
          />
          <Button variant="outline" label={t.reminder.other} onPress={share} />
        </View>
      ) : null}
    </Page>
  )
}
