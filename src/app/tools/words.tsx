import { useState } from 'react'
import { Share, StyleSheet, View } from 'react-native'

import { ThemedText } from '@/components/themed-text'
import { Hint, MoneyField, Page } from '@/components/ui/kit'
import { Spacing } from '@/constants/theme'
import { useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { parseMoney } from '@/lib/format'
import { takaInWords } from '@/lib/words'

/** An amount in Bangla words, for cheques and receipts. */
export default function AmountInWords() {
  const theme = useTheme()
  const t = useT()
  const [amount, setAmount] = useState('')
  const minor = parseMoney(amount)
  const text = `${takaInWords(minor)} মাত্র`

  return (
    <Page
      title={t.tools.items.words.name}
      action={{ label: t.common.share, onPress: () => Share.share({ message: text }), disabled: minor === 0 }}>
      <MoneyField label={t.common.amount} value={amount} onChangeText={setAmount} autoFocus />
      {minor ? (
        <>
          <View style={[styles.words, { backgroundColor: theme.hero }]}>
            <ThemedText selectable themeColor="heroText" style={styles.text}>
              {text}
            </ThemedText>
          </View>
          <Hint>{t.words.hint}</Hint>
        </>
      ) : null}
    </Page>
  )
}

const styles = StyleSheet.create({
  words: { borderRadius: Spacing.four, padding: Spacing.four },
  text: { fontSize: 24, lineHeight: 40, fontWeight: '700' },
})
