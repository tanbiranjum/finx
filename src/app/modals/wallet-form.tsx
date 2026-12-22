import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { eq } from 'drizzle-orm'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { ColorPicker } from '@/components/color-picker'
import { ThemedText } from '@/components/themed-text'
import { Button } from '@/components/ui/button'
import { Footer } from '@/components/ui/footer'
import { FormScreen } from '@/components/ui/form-screen'
import { Chips } from '@/components/ui/kit'
import { Press } from '@/components/ui/press'
import { TextInput } from '@/components/ui/text-input'
import { WalletIconBadge } from '@/components/wallet-icon-badge'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { createWallet, updateWallet } from '@/db/repo'
import { wallets } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'
import { useTheme } from '@/hooks/use-theme'
import { BANKS, senderId } from '@/lib/banks'
import { WALLET_COLORS, WALLET_ICONS, type WalletIconName } from '@/lib/categories'
import { readableOn } from '@/lib/color'
import { parseMoney } from '@/lib/format'
import { SMS_FORMAT, type SmsFormat } from '@/lib/sms-format'
import { KIND_ICONS, WALLET_KINDS, type WalletKind, walletIcon, walletKind } from '@/lib/wallet-kind'

export default function WalletFormScreen() {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const params = useLocalSearchParams<{ id?: string }>()
  const editId = params.id ? Number(params.id) : null

  const { data } = useLiveQuery(
    db
      .select()
      .from(wallets)
      .where(eq(wallets.id, editId ?? -1)),
    [editId],
  )

  const [name, setName] = useState('')
  const [opening, setOpening] = useState('')
  const [color, setColor] = useState<string>(WALLET_COLORS[0])
  const [icon, setIcon] = useState<WalletIconName>(WALLET_ICONS[0])
  const [smsSender, setSmsSender] = useState<string | null>(null)
  // Guessed from the name until the person picks one.
  const [kind, setKind] = useState<WalletKind | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  // Live value while dragging in the picker; committed to `color` on Done.
  const [draftColor, setDraftColor] = useState<string>(color)

  const isCustom = !WALLET_COLORS.includes(color)

  useEffect(() => {
    if (editId && !loaded && data?.[0]) {
      const w = data[0]
      /* eslint-disable react-hooks/set-state-in-effect */
      setName(w.name)
      setColor(w.color)
      setIcon(w.icon as WalletIconName)
      setSmsSender(w.smsSender ?? null)
      setKind(w.kind)
      setLoaded(true)
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [editId, loaded, data])

  // Senders the user taught, plus the one this wallet already has.
  const { rows: formats } = useRecords<SmsFormat>(SMS_FORMAT)
  const taughtIds = new Set(formats.map((r) => senderId(r.data.sender)).concat(smsSender))
  const taught = [...taughtIds]
    .filter((id) => id?.startsWith('own:'))
    .map((id) => ({ id, label: id?.slice(4), supported: true }))

  const canSave = name.trim().length > 0 && !saving

  const save = async () => {
    if (!canSave) return
    setSaving(true)
    if (editId) {
      await updateWallet(editId, { name: name.trim(), color, icon, smsSender, kind })
    } else {
      await createWallet({ name: name.trim(), color, icon, opening: parseMoney(opening), smsSender, kind })
    }
    router.back()
  }

  return (
    <FormScreen>
      <Stack.Screen options={{ title: editId ? t.wallets.editWallet : t.wallets.newWallet }} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <ThemedText type="small" themeColor="textSecondary">
          {t.common.name}
        </ThemedText>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t.wallets.namePlaceholder}
          style={[styles.input, { backgroundColor: theme.backgroundElement }]}
          autoFocus={!editId}
        />

        {editId ? null : (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {t.wallets.opening}
            </ThemedText>
            <TextInput
              value={opening}
              onChangeText={setOpening}
              placeholder={f.digits('0.00')}
              keyboardType="decimal-pad"
              style={[styles.input, { backgroundColor: theme.backgroundElement }]}
            />
          </>
        )}

        <ThemedText type="small" themeColor="textSecondary">
          {t.wallets.kind}
        </ThemedText>
        <Chips
          options={WALLET_KINDS.map((value) => ({ value, label: t.wallets.kinds[value], icon: KIND_ICONS[value] }))}
          value={walletKind({ kind, name, smsSender, icon })}
          onChange={setKind}
        />

        <ThemedText type="small" themeColor="textSecondary">
          {t.wallets.color}
        </ThemedText>
        <View style={styles.colors}>
          {/* Rainbow disk → custom color picker */}
          <Press
            onPress={() => {
              setDraftColor(color)
              setPickerOpen(true)
            }}
            style={[
              styles.swatch,
              styles.disk,
              isCustom && { backgroundColor: color, borderColor: theme.text, borderWidth: 3 },
            ]}>
            <MaterialCommunityIcons name="palette" size={22} color={isCustom ? readableOn(color) : '#ffffff'} />
          </Press>
          {WALLET_COLORS.map((c) => (
            <Press
              key={c}
              onPress={() => setColor(c)}
              style={[
                styles.swatch,
                { backgroundColor: c },
                color === c && { borderColor: theme.text, borderWidth: 3 },
              ]}
            />
          ))}
        </View>

        <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
          <Pressable style={styles.pickerBackdrop} onPress={() => setPickerOpen(false)}>
            <Pressable style={[styles.pickerCard, { backgroundColor: theme.background }]} onPress={() => {}}>
              <ColorPicker value={draftColor} onChange={setDraftColor} />
              <View style={styles.pickerActions}>
                <Press onPress={() => setPickerOpen(false)} style={styles.pickerBtn}>
                  <ThemedText themeColor="textSecondary" style={{ fontWeight: '600' }}>
                    {t.common.cancel}
                  </ThemedText>
                </Press>
                <Press
                  onPress={() => {
                    setColor(draftColor)
                    setPickerOpen(false)
                  }}
                  style={[styles.pickerBtn, { backgroundColor: theme.accent, borderRadius: Spacing.three }]}>
                  <ThemedText style={{ color: theme.onAccent, fontWeight: '700' }}>{t.wallets.useColor}</ThemedText>
                </Press>
              </View>
            </Pressable>
          </Pressable>
        </Modal>

        <ThemedText type="small" themeColor="textSecondary">
          {t.wallets.icon}
        </ThemedText>
        <View style={styles.icons}>
          {WALLET_ICONS.map((ic) => (
            <Press
              key={ic}
              onPress={() => setIcon(ic)}
              style={[styles.iconWrap, icon === ic && { borderColor: theme.accent, borderWidth: 3 }]}>
              <WalletIconBadge name={walletIcon({ icon: ic, name, smsSender, kind })} color={color} size={44} />
            </Press>
          ))}
        </View>

        <ThemedText type="small" themeColor="textSecondary">
          {t.wallets.smsFrom}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
          {t.wallets.smsHint}
        </ThemedText>
        <View style={styles.chips}>
          {[{ id: null, label: t.common.none, supported: true }, ...BANKS, ...taught].map((b) => {
            const active = smsSender === b.id
            return (
              <Press
                key={b.id ?? 'none'}
                onPress={() => setSmsSender(b.id)}
                style={[
                  styles.chip,
                  { backgroundColor: theme.backgroundElement },
                  active && { backgroundColor: theme.accent },
                ]}>
                <ThemedText style={{ color: active ? theme.onAccent : theme.text }}>
                  {b.label}
                  {b.supported ? '' : ` (${t.wallets.soon})`}
                </ThemedText>
              </Press>
            )
          })}
        </View>
      </ScrollView>
      <Footer>
        <Button label={editId ? t.common.saveChanges : t.wallets.save} disabled={!canSave} onPress={save} />
      </Footer>
    </FormScreen>
  )
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.two },
  input: { borderRadius: Spacing.three, padding: Spacing.three, fontSize: 16, marginBottom: Spacing.two },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginVertical: Spacing.two },
  swatch: { width: 48, height: 48, borderRadius: 24 },
  disk: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#9333EA',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  pickerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: Spacing.four },
  pickerCard: { borderRadius: Spacing.four, padding: Spacing.four, gap: Spacing.three },
  pickerActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing.two, marginTop: Spacing.two },
  pickerBtn: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginVertical: Spacing.two },
  iconWrap: { borderRadius: 18, borderWidth: 3, borderColor: 'transparent', padding: 2 },
  hint: { marginBottom: Spacing.one },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginVertical: Spacing.two },
  chip: { minHeight: 48, justifyContent: 'center', paddingHorizontal: Spacing.three, borderRadius: Spacing.four },
})
