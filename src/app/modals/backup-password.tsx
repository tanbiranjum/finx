import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { ThemedText } from '@/components/themed-text'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { FormScreen } from '@/components/ui/form-screen'
import { Press } from '@/components/ui/press'
import { TextInput } from '@/components/ui/text-input'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { settings } from '@/db/schema'
import { useT } from '@/hooks/use-preferences'
import { pendingFile, useRestore } from '@/hooks/use-restore'
import { useTheme } from '@/hooks/use-theme'
import { runAutoBackup } from '@/lib/backup'
import {
  LOCKED_KEY,
  lockText,
  MIN_PASSWORD,
  makeKey,
  normalizePassword,
  removeBackupKey,
  saveBackupKey,
  unlockFile,
} from '@/lib/backup-lock'

/** Set the backup password, or type it to open a locked backup (`?open=1`). */
export default function BackupPassword() {
  const theme = useTheme()
  const t = useT()
  const router = useRouter()
  const confirm = useConfirm()
  const restore = useRestore()
  const opening = useLocalSearchParams<{ open?: string }>().open === '1'

  const { data } = useLiveQuery(db.select().from(settings).where(eq(settings.key, LOCKED_KEY)))
  const locked = data?.[0]?.value === '1'

  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [show, setShow] = useState(false)
  const [written, setWritten] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const same = normalizePassword(password) === normalizePassword(again)
  const ready = opening ? password.length > 0 : password.length >= MIN_PASSWORD && same && written

  const open = async () => {
    const file = pendingFile.current
    if (!file) return router.back()
    const opened = await unlockFile(file, password).catch(() => null)
    if (!opened) return setError(t.backup.wrong)
    await restore(opened.data, opened.key)
    pendingFile.current = null
    router.back()
  }

  const save = async () => {
    try {
      const key = await makeKey(password)
      await lockText('FinX', key) // never turn on a lock that does not work on this phone
      await saveBackupKey(key)
    } catch {
      return setError(t.backup.notSet)
    }
    await runAutoBackup() // only runs if one is due, for example after a lost password
    router.back()
  }

  const submit = async () => {
    if (!ready || busy) return
    setBusy(true)
    setError('')
    await (opening ? open() : save())
    setBusy(false)
  }

  const remove = async () => {
    const ok = await confirm({
      title: t.backup.removeTitle,
      message: t.backup.removeMessage,
      confirmLabel: t.settings.remove,
    })
    if (!ok) return
    await removeBackupKey()
    router.back()
  }

  const field = (value: string, onChange: (text: string) => void, label: string, first: boolean) => (
    <>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        value={value}
        onChangeText={(text) => {
          onChange(text)
          setError('')
        }}
        secureTextEntry={!show}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus={first}
        editable={!busy}
        accessibilityLabel={label}
        style={[styles.input, { backgroundColor: theme.backgroundElement }]}
      />
    </>
  )

  const check = (on: boolean, label: string, onPress: () => void) => (
    <Press
      onPress={onPress}
      style={styles.check}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}>
      <MaterialCommunityIcons
        name={on ? 'checkbox-marked' : 'checkbox-blank-outline'}
        size={24}
        color={on ? theme.accent : theme.textSecondary}
      />
      <ThemedText type="default" style={styles.shrink}>
        {label}
      </ThemedText>
    </Press>
  )

  const hint = error || (!opening && again.length > 0 && !same ? t.backup.different : '')

  return (
    <FormScreen>
      <Stack.Screen options={{ title: opening ? t.backup.openTitle : t.backup.password }} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <ThemedText type="default" style={styles.intro}>
          {opening ? t.backup.openHint : locked ? t.backup.changeHint : t.backup.setHint}
        </ThemedText>
        {field(password, setPassword, opening ? t.backup.password : t.backup.newPassword, true)}
        {opening ? null : field(again, setAgain, t.backup.again, false)}
        {hint ? (
          <ThemedText type="small" style={{ color: theme.expense }} accessibilityLiveRegion="polite">
            {hint}
          </ThemedText>
        ) : null}
        {check(show, t.backup.show, () => setShow(!show))}
        {opening ? null : (
          <>
            <View style={[styles.warning, { backgroundColor: theme.backgroundElement }]}>
              <MaterialCommunityIcons name="alert-outline" size={24} color={theme.expense} />
              <ThemedText type="default" style={styles.shrink}>
                {t.backup.warning}
              </ThemedText>
            </View>
            {check(written, t.backup.written, () => setWritten(!written))}
            {locked ? (
              <Press onPress={remove} disabled={busy} style={styles.remove} accessibilityRole="button">
                <ThemedText type="small" style={{ color: theme.expense, fontWeight: '600' }}>
                  {t.backup.remove}
                </ThemedText>
              </Press>
            ) : null}
          </>
        )}
      </ScrollView>
      <Footer>
        <Button
          label={busy ? t.backup.wait : opening ? t.settings.import : t.backup.save}
          disabled={!ready || busy}
          onPress={submit}
        />
      </Footer>
    </FormScreen>
  )
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.two },
  intro: { marginBottom: Spacing.two },
  input: { borderRadius: Spacing.three, padding: Spacing.three, fontSize: 16, marginBottom: Spacing.two },
  check: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 48 },
  shrink: { flexShrink: 1 },
  warning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  remove: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
})
