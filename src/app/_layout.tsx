import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator'
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'

import { AuthProvider, useAuth } from '@/auth/auth-context'
import { ConfirmProvider } from '@/components/confirm-dialog'
import { LockOverlay } from '@/components/lock-overlay'
import { NotificationRouter } from '@/components/notification-router'
import { RecurringRunner } from '@/components/recurring-runner'
import { ReminderSync } from '@/components/reminder-sync'
import { SmsImporter } from '@/components/sms-importer'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { WidgetUpdater } from '@/components/widget-updater'
import { FONT, Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import migrations from '@/db/migrations'
import { CategoriesProvider } from '@/hooks/use-categories'
import { PreferencesProvider, useT } from '@/hooks/use-preferences'
import { useScheme, useTheme } from '@/hooks/use-theme'
import { TOOLS } from '@/lib/tools'

/** A link into the app, such as the New note shortcut, opens on top of Home, so going back works. */
export const unstable_settings = { anchor: '(tabs)' }

function GateView({ message }: { message: string }) {
  const theme = useTheme()
  return (
    <ThemedView style={styles.center}>
      <ActivityIndicator color={theme.accent} />
      <ThemedText type="small" style={styles.gap}>
        {message}
      </ThemedText>
    </ThemedView>
  )
}

function RootNavigator() {
  const t = useT()
  const { status } = useAuth()
  // The navigator is ALWAYS mounted; LockOverlay covers it when locked so the
  // current route + any in-progress form state survive a re-lock. While locked it is also
  // hidden from screen readers, which could otherwise read the balance behind the lock.
  return (
    <View style={styles.flex} importantForAccessibility={status === 'unlocked' ? 'auto' : 'no-hide-descendants'}>
      {/* Pages slide in from the side and forms from the bottom, the same way on every phone. */}
      <Stack
        screenOptions={({ route }) => ({
          headerShown: false,
          animation: route.name.startsWith('modals/') ? 'slide_from_bottom' : 'slide_from_right',
        })}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="wallet/[id]" options={{ headerShown: true, title: t.common.wallet }} />
        <Stack.Screen name="transaction/[id]" options={{ headerShown: true, title: t.tx.title }} />
        <Stack.Screen name="person/[id]" options={{ headerShown: true, title: t.people.title }} />
        <Stack.Screen name="debt/[id]" options={{ headerShown: true, title: t.people.records }} />
        <Stack.Screen name="recurring" options={{ headerShown: true, title: t.recurring.title }} />
        <Stack.Screen name="categories" options={{ headerShown: true, title: t.category.title }} />
        <Stack.Screen name="tools/index" options={{ headerShown: true, title: t.tools.title }} />
        {TOOLS.map(({ key }) => (
          <Stack.Screen
            key={key}
            name={`tools/${key}`}
            options={{ headerShown: true, title: t.tools.items[key].name }}
          />
        ))}
        <Stack.Screen name="reports" options={{ headerShown: true, title: t.reports.title }} />
        <Stack.Screen
          name="modals/transaction-form"
          options={{ presentation: 'modal', headerShown: true, title: t.tx.new }}
        />
        <Stack.Screen
          name="modals/category-form"
          options={{ presentation: 'modal', headerShown: true, title: t.category.add }}
        />
        <Stack.Screen
          name="modals/budget-form"
          options={{ presentation: 'modal', headerShown: true, title: t.budget.monthly }}
        />
        <Stack.Screen name="modals/note" options={{ presentation: 'modal', headerShown: true, title: t.notes.new }} />
        <Stack.Screen
          name="modals/share"
          options={{ presentation: 'modal', headerShown: true, title: t.share.title }}
        />
        <Stack.Screen name="modals/record-form" options={{ presentation: 'modal', headerShown: true, title: '' }} />
        <Stack.Screen
          name="modals/amma-entry"
          options={{ presentation: 'modal', headerShown: true, title: t.amma.spent }}
        />
        <Stack.Screen
          name="modals/amma-list"
          options={{ presentation: 'modal', headerShown: true, title: t.amma.list }}
        />
        <Stack.Screen
          name="modals/reminder"
          options={{ presentation: 'modal', headerShown: true, title: t.reminder.title }}
        />
        <Stack.Screen
          name="modals/wallet-form"
          options={{ presentation: 'modal', headerShown: true, title: t.wallets.newWallet }}
        />
        <Stack.Screen
          name="modals/person-form"
          options={{ presentation: 'modal', headerShown: true, title: t.people.new }}
        />
        <Stack.Screen
          name="modals/debt-form"
          options={{ presentation: 'modal', headerShown: true, title: t.people.lendBorrow }}
        />
        <Stack.Screen
          name="modals/payment-form"
          options={{ presentation: 'modal', headerShown: true, title: t.debt.record }}
        />
        <Stack.Screen
          name="modals/transfer-form"
          options={{ presentation: 'modal', headerShown: true, title: t.common.transfer }}
        />
        <Stack.Screen
          name="modals/receipt"
          options={{ presentation: 'modal', headerShown: true, title: t.tx.receipt }}
        />
        <Stack.Screen
          name="modals/recurring-form"
          options={{ presentation: 'modal', headerShown: true, title: t.recurring.new }}
        />
        <Stack.Screen
          name="modals/backup-password"
          options={{ presentation: 'modal', headerShown: true, title: t.backup.password }}
        />
        <Stack.Screen
          name="modals/change-pin"
          options={{ presentation: 'modal', headerShown: true, title: t.pin.new }}
        />
      </Stack>
    </View>
  )
}

function App() {
  const theme = useTheme()
  const dark = useScheme() === 'dark'
  const base = dark ? DarkTheme : DefaultTheme
  // Native headers and screen backgrounds in the chosen look and font.
  const navigationTheme = {
    ...base,
    colors: {
      primary: theme.accent,
      background: theme.background,
      card: theme.background,
      text: theme.text,
      border: theme.border,
      notification: theme.expense,
    },
    fonts: {
      regular: { fontFamily: FONT, fontWeight: '400' as const },
      medium: { fontFamily: FONT, fontWeight: '500' as const },
      bold: { fontFamily: FONT, fontWeight: '600' as const },
      heavy: { fontFamily: FONT, fontWeight: '700' as const },
    },
  }

  return (
    <ThemeProvider value={navigationTheme}>
      <AuthProvider>
        <ConfirmProvider>
          <RootNavigator />
          <SmsImporter />
          <RecurringRunner />
          <WidgetUpdater />
          <ReminderSync />
          <NotificationRouter />
          <LockOverlay />
          <StatusBar style={dark ? 'light' : 'dark'} />
        </ConfirmProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}

export default function RootLayout() {
  const t = useT()
  const { success, error } = useMigrations(db, migrations)

  if (error) {
    return (
      <ThemedView style={styles.center}>
        <ThemedText type="subtitle">{t.common.databaseError}</ThemedText>
        <ThemedText type="small" style={styles.gap}>
          {error.message}
        </ThemedText>
      </ThemedView>
    )
  }

  if (!success) return <GateView message={t.common.preparing} />

  return (
    <GestureHandlerRootView style={styles.flex}>
      <PreferencesProvider>
        <CategoriesProvider>
          <App />
        </CategoriesProvider>
      </PreferencesProvider>
    </GestureHandlerRootView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  gap: { marginTop: Spacing.one },
})
