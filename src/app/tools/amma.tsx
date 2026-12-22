import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'

import { Card, Hint, Page, Row } from '@/components/ui/kit'
import { db } from '@/db/client'
import { createWallet, setSetting } from '@/db/repo'
import { wallets } from '@/db/schema'
import { useT } from '@/hooks/use-preferences'
import { PREF_KEYS } from '@/lib/preferences'

/** Turns on Amma mode: very large Bangla text and three big buttons. */
export default function AmmaScreen() {
  const t = useT()
  const router = useRouter()
  const { data: walletRows, updatedAt } = useLiveQuery(db.select().from(wallets))

  const turnOn = async () => {
    // The mode has no wallet screen, so make sure there is one to write in.
    if (!walletRows.length) await createWallet({ name: 'নগদ টাকা', color: '#0B6E4F', icon: 'cash', opening: 0 })
    await setSetting(PREF_KEYS.simple, '1')
    router.dismissTo('/')
  }

  return (
    <Page title={t.tools.items.amma.name} action={{ label: t.amma.on, onPress: turnOn, disabled: !updatedAt }}>
      <Card>
        <Row icon="format-text" title={t.amma.big} />
        <Row icon="gesture-tap" title={t.amma.buttons} />
        <Row icon="translate" title={t.amma.bangla} />
      </Card>
      <Hint>{t.amma.back}</Hint>
      <Hint>{t.amma.stays}</Hint>
    </Page>
  )
}
