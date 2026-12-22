import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useState } from 'react'
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { useAuth } from '@/auth/auth-context'
import { useConfirm } from '@/components/confirm-dialog'
import { SMS_IMPORT_KEY } from '@/components/sms-importer'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Colors, type Look, Spacing, type Theme } from '@/constants/theme'
import { db } from '@/db/client'
import { importData, type ResetSelection, resetData, setSetting } from '@/db/repo'
import { settings } from '@/db/schema'
import { useFormat, usePreferences, useT } from '@/hooks/use-preferences'
import { useScheme, useTheme } from '@/hooks/use-theme'
import { exportBackupFile, pickBackupFile } from '@/lib/backup'
import { CURRENCIES } from '@/lib/format'
import { type Mode, PREF_KEYS } from '@/lib/preferences'

type ResetKey = keyof ResetSelection
const RESET_KEYS: ResetKey[] = ['transactions', 'wallets', 'people', 'debts']
const LANGUAGES = { en: 'English', bn: 'বাংলা' }

/** A small picture of the balance card in one look. */
function LookPreview({
  label,
  colors,
  selected,
  onPress,
}: {
  label: string
  colors: Theme
  selected: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      style={styles.look}>
      <View
        style={[
          styles.lookScreen,
          { backgroundColor: colors.background, borderColor: selected ? theme.accent : theme.border },
        ]}>
        <View style={[styles.lookHero, { backgroundColor: colors.hero }]}>
          <View style={[styles.lookLine, { width: '40%', backgroundColor: colors.heroAccent }]} />
          <View style={[styles.lookLine, { width: '70%', height: 10, backgroundColor: colors.heroText }]} />
        </View>
        <View style={[styles.lookButton, { backgroundColor: colors.accent }]} />
      </View>
      <View style={styles.lookLabel}>
        {selected ? <MaterialCommunityIcons name="check-circle" size={18} color={theme.accent} /> : null}
        <ThemedText type="small" style={{ fontWeight: selected ? '700' : '500', flexShrink: 1 }}>
          {label}
        </ThemedText>
      </View>
    </Pressable>
  )
}

export default function SettingsScreen() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const { currency, lang, look, mode } = usePreferences()
  const scheme = useScheme()
  const { pinSet, biometricEnabled, biometricAvailable, enableBiometric, removePin } = useAuth()
  const [resetOpen, setResetOpen] = useState(false)
  const [sel, setSel] = useState<ResetSelection>({})

  const { data: smsRows } = useLiveQuery(db.select().from(settings).where(eq(settings.key, SMS_IMPORT_KEY)))
  const smsImport = smsRows?.[0]?.value === '1'

  const selectedCount = Object.values(sel).filter(Boolean).length

  const toggle = (k: ResetKey) => setSel((s) => ({ ...s, [k]: !s[k] }))

  const runReset = async () => {
    const chosen = sel
    const labels = RESET_KEYS.filter((k) => chosen[k]).map((k) => t.settings.resetItems[k].label)
    // Close the sheet first — otherwise the confirm dialog renders behind it.
    setResetOpen(false)
    const ok = await confirm({
      title: t.settings.resetTitle,
      message: t.settings.resetMessage(labels.join(', ')),
    })
    if (!ok) {
      setResetOpen(true) // reopen so the user can adjust / retry
      return
    }
    await resetData(chosen)
    setSel({})
  }

  const doRemovePin = async () => {
    const ok = await confirm({
      title: t.settings.removePinTitle,
      message: t.settings.removePinMessage,
      confirmLabel: t.settings.remove,
    })
    if (!ok) return
    await removePin()
  }

  const doExport = async () => {
    try {
      const res = await exportBackupFile()
      if (res.method === 'saved') {
        await confirm({
          title: t.settings.exported,
          message: t.settings.exportedMessage(res.name),
          confirmLabel: t.common.ok,
          destructive: false,
        })
      }
    } catch {
      await confirm({
        title: t.settings.exportFailed,
        message: t.settings.exportFailedMessage,
        confirmLabel: t.common.ok,
        destructive: false,
      })
    }
  }

  const doImport = async () => {
    try {
      const parsed = await pickBackupFile()
      if (parsed == null) return // user cancelled the file picker
      const ok = await confirm({
        title: t.settings.importTitle,
        message: t.settings.importMessage,
        confirmLabel: t.settings.importConfirm,
      })
      if (!ok) return
      const counts = await importData(parsed)
      await confirm({
        title: t.settings.imported,
        message: t.settings.importedMessage(
          f.digits(counts.wallets),
          f.digits(counts.transactions),
          f.digits(counts.persons),
          f.digits(counts.debts),
        ),
        confirmLabel: t.common.ok,
        destructive: false,
      })
    } catch {
      await confirm({
        title: t.settings.importFailed,
        message: t.settings.importFailedMessage,
        confirmLabel: t.common.ok,
        destructive: false,
      })
    }
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <SafeAreaView edges={['top']}>
          <ThemedText type="subtitle">{t.settings.title}</ThemedText>

          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            {t.settings.look}
          </ThemedText>
          <ThemedView type="backgroundElement" style={styles.card}>
            <View style={styles.looks}>
              {(['dew', 'sky'] as Look[]).map((k) => (
                <LookPreview
                  key={k}
                  label={t.settings[k]}
                  colors={Colors[k][scheme]}
                  selected={look === k}
                  onPress={() => setSetting(PREF_KEYS.look, k)}
                />
              ))}
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {t.settings.mode}
            </ThemedText>
            <View style={[styles.segment, { backgroundColor: theme.background }]}>
              {(['auto', 'light', 'dark'] as Mode[]).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setSetting(PREF_KEYS.mode, m)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: mode === m }}
                  style={[styles.segItem, mode === m && { backgroundColor: theme.accent }]}>
                  <ThemedText
                    type="small"
                    style={{ color: mode === m ? theme.onAccent : theme.text, fontWeight: '700', textAlign: 'center' }}>
                    {t.settings[m]}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          </ThemedView>

          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            {t.settings.language}
          </ThemedText>
          <View style={styles.chips}>
            {(['en', 'bn'] as const).map((l) => (
              <Pressable
                key={l}
                onPress={() => setSetting(PREF_KEYS.lang, l)}
                accessibilityRole="radio"
                accessibilityState={{ checked: lang === l }}
                style={[styles.chip, { backgroundColor: lang === l ? theme.accent : theme.backgroundElement }]}>
                <ThemedText style={{ color: lang === l ? theme.onAccent : theme.text, fontWeight: '600' }}>
                  {LANGUAGES[l]}
                </ThemedText>
              </Pressable>
            ))}
          </View>

          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            {t.settings.currency}
          </ThemedText>
          <View style={styles.chips}>
            {CURRENCIES.map((c) => (
              <Pressable
                key={c}
                onPress={() => setSetting('currency', c)}
                style={[
                  styles.chip,
                  { backgroundColor: theme.backgroundElement },
                  currency === c && { backgroundColor: theme.accent },
                ]}>
                <ThemedText style={{ color: currency === c ? theme.onAccent : theme.text, fontWeight: '600' }}>
                  {c}
                </ThemedText>
              </Pressable>
            ))}
          </View>

          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            {t.settings.pin}
          </ThemedText>
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="small" themeColor="textSecondary">
              {pinSet ? t.settings.pinOn : t.settings.pinOff}
            </ThemedText>

            {pinSet ? (
              <View style={styles.btnRow}>
                <Button
                  variant="outline"
                  fill
                  label={t.settings.changePin}
                  onPress={() => router.push('/modals/change-pin')}
                />
                <Button variant="danger" fill label={t.settings.removePin} onPress={doRemovePin} />
              </View>
            ) : (
              <Button
                variant="outline"
                label={t.settings.setPin}
                style={{ marginTop: Spacing.one }}
                onPress={() => router.push('/modals/change-pin')}
              />
            )}
          </ThemedView>

          <ThemedView type="backgroundElement" style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <ThemedText type="default">{t.settings.biometric}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {!biometricAvailable
                    ? t.settings.biometricNo
                    : pinSet
                      ? t.settings.biometricYes
                      : t.settings.biometricNeedsPin}
                </ThemedText>
              </View>
              <Switch
                value={biometricEnabled}
                disabled={!biometricAvailable || !pinSet}
                onValueChange={enableBiometric}
                trackColor={{ true: theme.accent }}
              />
            </View>
          </ThemedView>

          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            {t.settings.automation}
          </ThemedText>
          {Platform.OS === 'android' ? (
            <ThemedView type="backgroundElement" style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <ThemedText type="default">{t.settings.sms}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {t.settings.smsHint}
                  </ThemedText>
                </View>
                <Switch
                  value={smsImport}
                  onValueChange={(on) => setSetting(SMS_IMPORT_KEY, on ? '1' : '0')}
                  trackColor={{ true: theme.accent }}
                />
              </View>
            </ThemedView>
          ) : null}

          <ThemedView type="backgroundElement" style={styles.card}>
            <Pressable style={styles.rowBetween} onPress={() => router.push('/recurring')}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="calendar-sync" size={20} color={theme.text} />
                <ThemedText type="default">{t.settings.recurring}</ThemedText>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.textSecondary} />
            </Pressable>
          </ThemedView>

          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            {t.settings.data}
          </ThemedText>
          <ThemedView type="backgroundElement" style={styles.card}>
            <Pressable style={styles.rowBetween} onPress={doExport}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="export-variant" size={20} color={theme.text} />
                <ThemedText type="default">{t.settings.export}</ThemedText>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.textSecondary} />
            </Pressable>
            <Pressable style={styles.rowBetween} onPress={doImport}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="import" size={20} color={theme.text} />
                <ThemedText type="default">{t.settings.import}</ThemedText>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.textSecondary} />
            </Pressable>
            <Pressable style={styles.rowBetween} onPress={() => setResetOpen(true)}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="trash-can-outline" size={20} color={theme.expense} />
                <ThemedText type="default" style={{ color: theme.expense }}>
                  {t.settings.reset}
                </ThemedText>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.textSecondary} />
            </Pressable>
          </ThemedView>

          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            {t.settings.about}
          </ThemedText>
          <ThemedView type="backgroundElement" style={styles.card}>
            <Pressable style={styles.rowBetween} onPress={() => WebBrowser.openBrowserAsync('https://shahriyar.dev')}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="account-circle-outline" size={20} color={theme.text} />
                <ThemedText type="default">{t.settings.developer}</ThemedText>
              </View>
              <View style={styles.dataRow}>
                <ThemedText type="small" themeColor="textSecondary">
                  Shahriyar
                </ThemedText>
                <MaterialCommunityIcons name="open-in-new" size={20} color={theme.textSecondary} />
              </View>
            </Pressable>
            <Pressable
              style={styles.rowBetween}
              onPress={() => WebBrowser.openBrowserAsync('https://github.com/shahriyardx/finx')}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="github" size={20} color={theme.text} />
                <ThemedText type="default">{t.settings.source}</ThemedText>
              </View>
              <MaterialCommunityIcons name="open-in-new" size={20} color={theme.textSecondary} />
            </Pressable>
            <Pressable
              style={styles.rowBetween}
              onPress={() => WebBrowser.openBrowserAsync('https://shahriyar.dev/apps/finx/privacy')}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="shield-lock-outline" size={20} color={theme.text} />
                <ThemedText type="default">{t.settings.privacy}</ThemedText>
              </View>
              <MaterialCommunityIcons name="open-in-new" size={20} color={theme.textSecondary} />
            </Pressable>
            <View style={styles.rowBetween}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="information-outline" size={20} color={theme.text} />
                <ThemedText type="default">{t.settings.version}</ThemedText>
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {f.digits(Constants.expoConfig?.version ?? '—')}
              </ThemedText>
            </View>
          </ThemedView>
        </SafeAreaView>
      </ScrollView>

      {/* reset-data selection modal */}
      <Modal visible={resetOpen} transparent animationType="slide" onRequestClose={() => setResetOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setResetOpen(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: theme.backgroundElement }]} onPress={() => {}}>
            <View style={styles.handle} />
            <ThemedText type="subtitle" style={styles.sheetTitle}>
              {t.settings.reset}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t.settings.resetHint}
            </ThemedText>

            {RESET_KEYS.map((key) => {
              const item = t.settings.resetItems[key]
              const on = !!sel[key]
              return (
                <Pressable
                  key={key}
                  style={styles.resetRow}
                  onPress={() => toggle(key)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}>
                  <View
                    style={[
                      styles.checkbox,
                      { borderColor: theme.border },
                      on && { backgroundColor: theme.expense, borderColor: theme.expense },
                    ]}>
                    {on ? <MaterialCommunityIcons name="check" size={16} color={theme.onAccent} /> : null}
                  </View>
                  <View style={styles.flex}>
                    <ThemedText type="default">{item.label}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {item.hint}
                    </ThemedText>
                  </View>
                </Pressable>
              )
            })}

            <Pressable
              onPress={runReset}
              disabled={selectedCount === 0}
              style={[styles.deleteBtn, { backgroundColor: theme.expense, opacity: selectedCount === 0 ? 0.5 : 1 }]}>
              <ThemedText style={{ color: theme.onAccent, fontWeight: '700', textAlign: 'center' }}>
                {selectedCount === 0 ? t.settings.resetNone : t.settings.resetCount(f.digits(selectedCount))}
              </ThemedText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </ThemedView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.two, paddingBottom: Spacing.six },
  label: { marginTop: Spacing.three },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.one },
  chip: { minHeight: 48, justifyContent: 'center', paddingHorizontal: Spacing.three, borderRadius: Spacing.four },
  card: { borderRadius: Spacing.four, padding: Spacing.three, marginTop: Spacing.one, gap: Spacing.two },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    gap: Spacing.two,
  },
  looks: { flexDirection: 'row', gap: Spacing.three },
  look: { flex: 1, gap: Spacing.two },
  lookScreen: { borderRadius: 16, borderWidth: 2, padding: Spacing.two, gap: Spacing.two },
  lookHero: { borderRadius: 10, padding: Spacing.two, gap: 6 },
  lookLine: { height: 5, borderRadius: 5 },
  lookButton: { height: 14, borderRadius: 6 },
  lookLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.one },
  segment: { flexDirection: 'row', borderRadius: 16, padding: Spacing.half },
  segItem: { flex: 1, minHeight: 48, justifyContent: 'center', borderRadius: 14, padding: Spacing.one },
  dataRow: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  btnRow: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  flex: { flex: 1, gap: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    padding: Spacing.four,
    paddingBottom: Spacing.six,
    gap: Spacing.three,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#8884' },
  sheetTitle: { fontSize: 22, lineHeight: 34 },
  resetRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: { marginTop: Spacing.two, padding: Spacing.three, borderRadius: Spacing.three, alignItems: 'center' },
})
