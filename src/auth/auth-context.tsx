import * as LocalAuthentication from 'expo-local-authentication'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AppState, type AppStateStatus } from 'react-native'

import { clearPin, hasPin, isBiometricEnabled, setBiometricEnabled, setPin, verifyPin } from '@/auth/secure'
import { useT } from '@/hooks/use-preferences'

type Status = 'loading' | 'needsSetup' | 'locked' | 'unlocked'

/** Re-lock only after the app has been in the background this long. */
const GRACE_MS = 5 * 60 * 1000

type AuthContextValue = {
  status: Status
  pinSet: boolean
  biometricEnabled: boolean
  biometricAvailable: boolean
  setupPin: (pin: string) => Promise<void>
  removePin: () => Promise<void>
  unlockWithPin: (pin: string) => Promise<boolean>
  unlockWithBiometric: () => Promise<boolean>
  authenticateBiometric: () => Promise<boolean>
  enableBiometric: (enabled: boolean) => Promise<void>
  resetPin: (pin: string) => Promise<void>
  lock: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const t = useT()
  const [status, setStatus] = useState<Status>('loading')
  const [pinSet, setPinSetState] = useState(false)
  const [biometricEnabled, setBiometricState] = useState(false)
  const [biometricAvailable, setBiometricAvailable] = useState(false)
  const wasUnlocked = useRef(false)
  const pinSetRef = useRef(false)
  const backgroundedAt = useRef<number | null>(null)

  const setPinSet = useCallback((v: boolean) => {
    pinSetRef.current = v
    setPinSetState(v)
  }, [])

  // Bootstrap: figure out initial lock state + biometric availability.
  useEffect(() => {
    ;(async () => {
      const [pinSet, bioEnabled, hardware, enrolled] = await Promise.all([
        hasPin(),
        isBiometricEnabled(),
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ])
      setBiometricState(bioEnabled)
      setBiometricAvailable(hardware && enrolled)
      setPinSet(pinSet)
      // No PIN set → app opens unlocked. PIN is opt-in from Settings.
      setStatus(pinSet ? 'locked' : 'unlocked')
    })()
  }, [setPinSet])

  // Track unlocked state for the AppState re-lock check.
  useEffect(() => {
    wasUnlocked.current = status === 'unlocked'
  }, [status])

  // Re-lock only after the app has been backgrounded for the grace period.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'background' || next === 'inactive') {
        // Stamp the first time we leave the foreground while unlocked.
        if (wasUnlocked.current && backgroundedAt.current === null) {
          backgroundedAt.current = Date.now()
        }
      } else if (next === 'active') {
        const since = backgroundedAt.current
        backgroundedAt.current = null
        // Only re-lock when a PIN is actually set; otherwise there is nothing to unlock with.
        if (pinSetRef.current && wasUnlocked.current && since !== null && Date.now() - since >= GRACE_MS) {
          setStatus('locked')
        }
      }
    })
    return () => sub.remove()
  }, [])

  const setupPin = useCallback(
    async (pin: string) => {
      await setPin(pin)
      setPinSet(true)
      setStatus('unlocked')
    },
    [setPinSet],
  )

  const removePin = useCallback(async () => {
    await clearPin()
    await setBiometricEnabled(false)
    setBiometricState(false)
    setPinSet(false)
    setStatus('unlocked')
  }, [setPinSet])

  const unlockWithPin = useCallback(async (pin: string) => {
    const ok = await verifyPin(pin)
    if (ok) setStatus('unlocked')
    return ok
  }, [])

  const authenticateBiometric = useCallback(async () => {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: t.pin.unlockPrompt,
      cancelLabel: t.pin.usePin,
      disableDeviceFallback: true,
    })
    return result.success
  }, [t])

  const unlockWithBiometric = useCallback(async () => {
    const ok = await authenticateBiometric()
    if (ok) setStatus('unlocked')
    return ok
  }, [authenticateBiometric])

  const enableBiometric = useCallback(
    async (enabled: boolean) => {
      if (enabled) {
        const ok = await LocalAuthentication.authenticateAsync({
          promptMessage: t.pin.confirmBiometric,
          cancelLabel: t.common.cancel,
        })
        if (!ok.success) return
      }
      await setBiometricEnabled(enabled)
      setBiometricState(enabled)
    },
    [t],
  )

  const resetPin = useCallback(async (pin: string) => {
    await setPin(pin)
    setStatus('unlocked')
  }, [])

  const lock = useCallback(() => setStatus('locked'), [])

  return (
    <AuthContext.Provider
      value={{
        status,
        pinSet,
        biometricEnabled,
        biometricAvailable,
        setupPin,
        removePin,
        unlockWithPin,
        unlockWithBiometric,
        authenticateBiometric,
        enableBiometric,
        resetPin,
        lock,
      }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
