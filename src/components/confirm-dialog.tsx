import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { usePreferences, useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'

type ConfirmOptions = {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  /** Only a message, with one OK button. */
  info?: boolean
}

/** True or false for the two buttons, null when closed without an answer. */
type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean | null>

const ConfirmContext = createContext<ConfirmFn | null>(null)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const theme = useTheme()
  const t = useT()
  const { simple } = usePreferences()
  const [opts, setOpts] = useState<ConfirmOptions | null>(null)
  const resolver = useRef<((v: boolean | null) => void) | null>(null)

  const confirm = useCallback<ConfirmFn>((o) => {
    setOpts(o)
    return new Promise<boolean | null>((resolve) => {
      resolver.current = resolve
    })
  }, [])

  const close = (value: boolean | null) => {
    resolver.current?.(value)
    resolver.current = null
    setOpts(null)
  }

  const destructive = opts?.destructive ?? !opts?.info

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal visible={opts !== null} transparent animationType="fade" onRequestClose={() => close(null)}>
        <Pressable style={styles.backdrop} onPress={() => close(null)}>
          <Pressable style={[styles.card, { backgroundColor: theme.backgroundElement }]} onPress={() => {}}>
            <ScrollView style={styles.body} contentContainerStyle={styles.text}>
              <ThemedText type="subtitle" style={styles.title}>
                {opts?.title}
              </ThemedText>
              {opts?.message ? (
                <ThemedText type="small" themeColor="textSecondary" style={[styles.message, simple && styles.large]}>
                  {opts.message}
                </ThemedText>
              ) : null}
            </ScrollView>

            <View style={styles.actions}>
              {opts?.info ? null : (
                <Pressable
                  onPress={() => close(false)}
                  style={[styles.btn, { backgroundColor: theme.backgroundSelected }]}>
                  <ThemedText style={[styles.btnText, simple && styles.large]}>
                    {opts?.cancelLabel ?? t.common.cancel}
                  </ThemedText>
                </Pressable>
              )}
              <Pressable
                onPress={() => close(true)}
                style={[styles.btn, { backgroundColor: destructive ? theme.expense : theme.accent }]}>
                <ThemedText style={[styles.btnText, simple && styles.large, { color: theme.onAccent }]}>
                  {opts?.confirmLabel ?? (opts?.info ? t.common.ok : t.common.delete)}
                </ThemedText>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </ConfirmContext.Provider>
  )
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirm must be used within ConfirmProvider')
  return ctx
}

const styles = StyleSheet.create({
  body: { flexGrow: 0, flexShrink: 1 },
  text: { gap: Spacing.two },
  large: { fontSize: 22, lineHeight: 36 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  card: {
    maxHeight: '100%',
    width: '100%',
    maxWidth: 360,
    borderRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.two,
  },
  title: { fontSize: 22, lineHeight: 34 },
  message: { marginBottom: Spacing.two },
  actions: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.two },
  btn: { flex: 1, paddingVertical: Spacing.three, borderRadius: Spacing.three, alignItems: 'center' },
  btnText: { fontWeight: '700', textAlign: 'center' },
})
