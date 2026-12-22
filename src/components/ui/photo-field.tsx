import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { ThemedText } from '@/components/themed-text'
import { Press } from '@/components/ui/press'
import { Spacing } from '@/constants/theme'
import { useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'
import { captureReceiptPhoto, type PhotoFolder, pickReceiptFromLibrary, resolveReceipt } from '@/lib/receipt'

/** One photo: take it, choose it, look at it or remove it. */
export function PhotoField({
  value,
  onChange,
  folder,
}: {
  value: string | null
  onChange: (path: string | null) => void
  folder?: PhotoFolder
}) {
  const theme = useTheme()
  const t = useT()
  const router = useRouter()
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)

  const add = async (from: 'camera' | 'library') => {
    setBusy(true)
    try {
      const path = await (from === 'camera' ? captureReceiptPhoto(folder) : pickReceiptFromLibrary(folder))
      if (path) onChange(path)
    } catch {
      confirm({ title: t.notes.photoFailed, message: t.notes.photoFailedHint, info: true })
    } finally {
      setBusy(false)
    }
  }

  if (busy) return <ActivityIndicator color={theme.accent} style={styles.row} />
  if (value)
    return (
      <View style={styles.row}>
        <Press
          onPress={() => router.push(`/modals/receipt?uri=${encodeURIComponent(value)}`)}
          accessibilityRole="imagebutton"
          accessibilityLabel={t.notes.openPhoto}>
          <Image source={{ uri: resolveReceipt(value) }} style={styles.thumb} contentFit="cover" />
        </Press>
        <Press onPress={() => onChange(null)} hitSlop={14} accessibilityRole="button" style={styles.remove}>
          <MaterialCommunityIcons name="trash-can-outline" size={18} color={theme.expense} />
          <ThemedText type="small" style={{ color: theme.expense, fontWeight: '600' }}>
            {t.tx.remove}
          </ThemedText>
        </Press>
      </View>
    )
  const button = (from: 'camera' | 'library', icon: 'camera-outline' | 'image-outline', label: string) => (
    <Press
      onPress={() => add(from)}
      accessibilityRole="button"
      style={[styles.button, { backgroundColor: theme.backgroundElement }]}>
      <MaterialCommunityIcons name={icon} size={18} color={theme.text} />
      <ThemedText type="small" style={styles.bold}>
        {label}
      </ThemedText>
    </Press>
  )
  return (
    <View style={styles.row}>
      {button('camera', 'camera-outline', t.tx.takePhoto)}
      {button('library', 'image-outline', t.tx.choose)}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, marginBottom: Spacing.two },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
  },
  bold: { fontWeight: '600' },
  thumb: { width: 64, height: 64, borderRadius: Spacing.two },
  remove: { flexDirection: 'row', alignItems: 'center', gap: Spacing.half },
})
