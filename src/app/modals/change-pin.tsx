import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet } from 'react-native'

import { useAuth } from '@/auth/auth-context'
import { verifyPin } from '@/auth/secure'
import { PinPad } from '@/components/pin-pad'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Press } from '@/components/ui/press'
import { useT } from '@/hooks/use-preferences'

type Step = 'current' | 'new' | 'confirm'

export default function ChangePin() {
  const router = useRouter()
  const t = useT()
  const { authenticateBiometric, biometricAvailable, pinSet, setupPin } = useAuth()
  // No PIN yet → this screen sets one; skip the "current PIN" step.
  const [step, setStep] = useState<Step>(pinSet ? 'current' : 'new')
  const [next, setNext] = useState<string | null>(null)

  const handle = async (pin: string) => {
    if (step === 'current') {
      const ok = await verifyPin(pin)
      if (!ok) return false
      setStep('new')
      return
    }
    if (step === 'new') {
      setNext(pin)
      setStep('confirm')
      return
    }
    // confirm
    if (pin !== next) {
      setNext(null)
      setStep('new')
      return false
    }
    await setupPin(pin)
    router.back()
  }

  // Forgot current PIN → verify identity with biometric, then skip to new PIN.
  const handleForgot = async () => {
    if (await authenticateBiometric()) setStep('new')
  }

  const titles: Record<Step, { title: string; subtitle: string }> = {
    current: { title: t.pin.current, subtitle: t.pin.currentHint },
    new: { title: t.pin.new, subtitle: t.pin.newHint },
    confirm: { title: t.pin.confirm, subtitle: t.pin.confirmHint },
  }

  return (
    <ThemedView style={styles.container}>
      <PinPad
        key={step}
        title={titles[step].title}
        subtitle={titles[step].subtitle}
        onComplete={handle}
        footer={
          step === 'current' && biometricAvailable ? (
            <Press onPress={handleForgot} hitSlop={12}>
              <ThemedText type="link" themeColor="accent">
                {t.pin.forgotBiometric}
              </ThemedText>
            </Press>
          ) : null
        }
      />
    </ThemedView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
