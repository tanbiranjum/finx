import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { inArray } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useState } from 'react'
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { useAuth } from '@/auth/auth-context'
import { BackupCard } from '@/components/backup-card'
import { useConfirm } from '@/components/confirm-dialog'
import { askSmsPermissions, SMS_IMPORT_KEY } from '@/components/sms-importer'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { SwitchRow } from '@/components/ui/kit'
import { Press } from '@/components/ui/press'
import { TimeField } from '@/components/ui/time-field'
import { Colors, type Look, Spacing, type Theme } from '@/constants/theme'
import { db } from '@/db/client'
import { type ResetSelection, resetData, setSetting } from '@/db/repo'
import { settings } from '@/db/schema'
import { useAllowReminders } from '@/hooks/use-allow-reminders'
import { useFormat, usePreferences, useT } from '@/hooks/use-preferences'
import { useScheme, useTheme } from '@/hooks/use-theme'
import { FAKE_SMS_KEY } from '@/lib/fake-sms'
import { CURRENCIES } from '@/lib/format'
import { type Mode, PREF_KEYS } from '@/lib/preferences'
import { EVENING_DEFAULT, EVENING_KEY } from '@/lib/reminders'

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
    <Press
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
    </Press>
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
  const allowReminders = useAllowReminders()
  const { pinSet, biometricEnabled, biometricAvailable, enableBiometric, removePin } = useAuth()
  const [resetOpen, setResetOpen] = useState(false)
  const [sel, setSel] = useState<ResetSelection>({})

  const { data: smsRows } = useLiveQuery(
    db
      .select()
      .from(settings)
      .where(inArray(settings.key, [SMS_IMPORT_KEY, FAKE_SMS_KEY, EVENING_KEY])),
  )
  const isOn = (key: string) => smsRows?.some((s) => s.key === key && s.value === '1') ?? false
  const smsImport = isOn(SMS_IMPORT_KEY)
  const fakeSms = isOn(FAKE_SMS_KEY)
  const evening = smsRows?.find((s) => s.key === EVENING_KEY)?.value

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

  const toggleEvening = async (on: boolean) => {
    if (on && !(await allowReminders())) return
    await setSetting(EVENING_KEY, on ? String(EVENING_DEFAULT) : '')
  }

  const toggleFakeSms = async (on: boolean) => {
    if (on && !(await askSmsPermissions(lang))) {
      await confirm({
        title: t.fakeSms.denied,
        message: t.fakeSms.deniedMessage,
        info: true,
      })
      return
    }
    await setSetting(FAKE_SMS_KEY, on ? '1' : '0')
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View>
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
                <Press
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
                </Press>
              ))}
            </View>
          </ThemedView>

          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            {t.settings.language}
          </ThemedText>
          <View style={styles.chips}>
            {(['en', 'bn'] as const).map((l) => (
              <Press
                key={l}
                onPress={() => setSetting(PREF_KEYS.lang, l)}
                accessibilityRole="radio"
                accessibilityState={{ checked: lang === l }}
                style={[styles.chip, { backgroundColor: lang === l ? theme.accent : theme.backgroundElement }]}>
                <ThemedText style={{ color: lang === l ? theme.onAccent : theme.text, fontWeight: '600' }}>
                  {LANGUAGES[l]}
                </ThemedText>
              </Press>
            ))}
          </View>

          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            {t.settings.currency}
          </ThemedText>
          <View style={styles.chips}>
            {CURRENCIES.map((c) => (
              <Press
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
              </Press>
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
            <SwitchRow
              title={t.settings.biometric}
              subtitle={
                !biometricAvailable
                  ? t.settings.biometricNo
                  : pinSet
                    ? t.settings.biometricYes
                    : t.settings.biometricNeedsPin
              }
              value={biometricEnabled}
              disabled={!biometricAvailable || !pinSet}
              onChange={enableBiometric}
            />
          </ThemedView>

          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            {t.settings.automation}
          </ThemedText>
          {Platform.OS === 'android' ? (
            <ThemedView type="backgroundElement" style={styles.card}>
              <SwitchRow
                title={t.settings.sms}
                subtitle={t.settings.smsHint}
                value={smsImport}
                onChange={(on) => setSetting(SMS_IMPORT_KEY, on ? '1' : '0')}
              />
              <SwitchRow title={t.fakeSms.label} subtitle={t.fakeSms.hint} value={fakeSms} onChange={toggleFakeSms} />
              <SwitchRow title={t.evening.label} subtitle={t.evening.hint} value={!!evening} onChange={toggleEvening} />
              {evening ? (
                <TimeField value={Number(evening)} onChange={(m) => setSetting(EVENING_KEY, String(m))} />
              ) : null}
            </ThemedView>
          ) : null}

          <ThemedView type="backgroundElement" style={styles.card}>
            <Press style={styles.rowBetween} onPress={() => router.push('/recurring')}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="calendar-sync" size={20} color={theme.text} />
                <ThemedText type="default">{t.settings.recurring}</ThemedText>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.textSecondary} />
            </Press>
            <Press style={styles.rowBetween} onPress={() => router.push('/categories')}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="tag-outline" size={20} color={theme.text} />
                <ThemedText type="default">{t.category.title}</ThemedText>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.textSecondary} />
            </Press>
          </ThemedView>

          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            {t.settings.data}
          </ThemedText>
          <BackupCard>
            <Press style={styles.rowBetween} onPress={() => setResetOpen(true)}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="trash-can-outline" size={20} color={theme.expense} />
                <ThemedText type="default" style={{ color: theme.expense }}>
                  {t.settings.reset}
                </ThemedText>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.textSecondary} />
            </Press>
          </BackupCard>

          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            {t.settings.about}
          </ThemedText>
          <ThemedView type="backgroundElement" style={styles.card}>
            <Press
              style={styles.rowBetween}
              onPress={() => WebBrowser.openBrowserAsync('https://github.com/tanbiranjum')}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="account-circle-outline" size={20} color={theme.text} />
                <ThemedText type="default">{t.settings.developer}</ThemedText>
              </View>
              <View style={styles.dataRow}>
                <ThemedText type="small" themeColor="textSecondary">
                  tanbiranjum
                </ThemedText>
                <MaterialCommunityIcons name="open-in-new" size={20} color={theme.textSecondary} />
              </View>
            </Press>
            <Press
              style={styles.rowBetween}
              onPress={() => WebBrowser.openBrowserAsync('https://github.com/tanbiranjum/finx')}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="github" size={20} color={theme.text} />
                <ThemedText type="default">{t.settings.source}</ThemedText>
              </View>
              <MaterialCommunityIcons name="open-in-new" size={20} color={theme.textSecondary} />
            </Press>
            <Press
              style={styles.rowBetween}
              onPress={() => WebBrowser.openBrowserAsync('https://github.com/tanbiranjum/finx#a-note-on-privacy')}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="shield-lock-outline" size={20} color={theme.text} />
                <ThemedText type="default">{t.settings.privacy}</ThemedText>
              </View>
              <MaterialCommunityIcons name="open-in-new" size={20} color={theme.textSecondary} />
            </Press>
            <Press
              style={styles.rowBetween}
              onPress={() => WebBrowser.openBrowserAsync('https://github.com/shahriyardx/finx')}>
              <View style={styles.dataRow}>
                <MaterialCommunityIcons name="heart-outline" size={20} color={theme.text} />
                <ThemedText type="default">{t.settings.thanks}</ThemedText>
              </View>
              <View style={styles.dataRow}>
                <ThemedText type="small" themeColor="textSecondary">
                  Shahriyar
                </ThemedText>
                <MaterialCommunityIcons name="open-in-new" size={20} color={theme.textSecondary} />
              </View>
            </Press>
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
        </View>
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
                <Press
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
                </Press>
              )
            })}

            <Press
              onPress={runReset}
              disabled={selectedCount === 0}
              style={[styles.deleteBtn, { backgroundColor: theme.expense, opacity: selectedCount === 0 ? 0.5 : 1 }]}>
              <ThemedText style={{ color: theme.onAccent, fontWeight: '700', textAlign: 'center' }}>
                {selectedCount === 0 ? t.settings.resetNone : t.settings.resetCount(f.digits(selectedCount))}
              </ThemedText>
            </Press>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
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
