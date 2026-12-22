import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useLiveQuery } from 'drizzle-orm/expo-sqlite'
import { useRouter } from 'expo-router'
import type { ComponentProps, ReactNode } from 'react'
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { ThemedText } from '@/components/themed-text'
import { ThemedView } from '@/components/themed-view'
import { Button } from '@/components/ui/button'
import { Spacing } from '@/constants/theme'
import { db } from '@/db/client'
import { setSetting } from '@/db/repo'
import { settings } from '@/db/schema'
import { useFormat, useT } from '@/hooks/use-preferences'
import { pendingFile, useRestore } from '@/hooks/use-restore'
import { useTheme } from '@/hooks/use-theme'
import {
  BACKUP_KEYS,
  type ExportResult,
  exportBackupFile,
  pickBackupFile,
  pickBackupFolder,
  runAutoBackup,
  shareBackupFile,
} from '@/lib/backup'
import { isLockedFile, LOCKED_KEY, MissingKeyError } from '@/lib/backup-lock'

function Row({
  icon,
  label,
  value,
  onPress,
}: {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name']
  label: string
  value?: string
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Pressable style={styles.row} onPress={onPress} accessibilityRole="button">
      <View style={styles.rowLabel}>
        <MaterialCommunityIcons name={icon} size={20} color={theme.text} />
        <ThemedText type="default" style={styles.shrink}>
          {label}
        </ThemedText>
      </View>
      <View style={styles.rowEnd}>
        {value ? (
          <ThemedText type="small" themeColor="textSecondary">
            {value}
          </ThemedText>
        ) : null}
        <MaterialCommunityIcons name="chevron-right" size={22} color={theme.textSecondary} />
      </View>
    </Pressable>
  )
}

/** Everything about backups in Settings. `children` are more rows for the same card. */
export function BackupCard({ children }: { children?: ReactNode }) {
  const theme = useTheme()
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const confirm = useConfirm()
  const restore = useRestore()
  const { data } = useLiveQuery(db.select().from(settings))
  const get = (key: string) => data?.find((s) => s.key === key)?.value

  const weekly = get(BACKUP_KEYS.auto) === '1'
  const lastAt = Number(get(BACKUP_KEYS.autoAt) ?? 0)
  const problem = get(BACKUP_KEYS.autoError)
  const locked = get(LOCKED_KEY) === '1'

  const tell = (title: string, message: string) =>
    confirm({ title, message, confirmLabel: t.common.ok, destructive: false })

  const make = async (run: () => Promise<ExportResult>) => {
    try {
      const res = await run()
      if (res.method === 'saved') await tell(t.settings.exported, t.settings.exportedMessage(res.name))
    } catch (error) {
      const message = error instanceof MissingKeyError ? t.backup.failedPassword : t.settings.exportFailedMessage
      await tell(t.settings.exportFailed, message)
    }
  }

  const open = async () => {
    try {
      const file = await pickBackupFile()
      if (file == null) return // user cancelled the file picker
      if (isLockedFile(file)) {
        pendingFile.current = file
        router.push('/modals/backup-password?open=1')
        return
      }
      await restore(file)
    } catch {
      await tell(t.settings.importFailed, t.settings.importFailedMessage)
    }
  }

  const startWeekly = async () => {
    const ok = await confirm({
      title: t.backup.folderTitle,
      message: t.backup.folderMessage,
      confirmLabel: t.backup.chooseFolder,
      destructive: false,
    })
    if (!ok) return
    try {
      if (!(await pickBackupFolder())) return
      await setSetting(BACKUP_KEYS.auto, '1')
      await runAutoBackup({ force: true })
    } catch {
      await tell(t.settings.exportFailed, t.settings.exportFailedMessage)
    }
  }

  return (
    <>
      <ThemedView type="backgroundElement" style={styles.card}>
        {Platform.OS === 'android' ? (
          <>
            <View style={styles.row}>
              <View style={styles.text}>
                <ThemedText type="default">{t.backup.weekly}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {!weekly ? t.backup.weeklyHint : lastAt ? t.backup.last(f.date(lastAt)) : t.backup.none}
                </ThemedText>
              </View>
              <Switch
                value={weekly}
                onValueChange={(on) => (on ? startWeekly() : setSetting(BACKUP_KEYS.auto, '0'))}
                trackColor={{ true: theme.accent }}
                accessibilityLabel={t.backup.weekly}
              />
            </View>
            {weekly && problem ? (
              <View style={styles.problem}>
                <ThemedText type="small" style={{ color: theme.expense }}>
                  {problem === 'password' ? t.backup.failedPassword : t.backup.failedFolder}
                </ThemedText>
                {problem === 'password' ? null : (
                  <Button variant="outline" label={t.backup.chooseAgain} onPress={startWeekly} />
                )}
              </View>
            ) : null}
          </>
        ) : null}
        <Row
          icon="lock-outline"
          label={t.backup.password}
          value={locked ? t.backup.on : t.backup.off}
          onPress={() => router.push('/modals/backup-password')}
        />
        <Row icon="content-save-outline" label={t.settings.export} onPress={() => make(exportBackupFile)} />
        <Row icon="share-variant-outline" label={t.backup.send} onPress={() => make(shareBackupFile)} />
        <Row icon="folder-open-outline" label={t.settings.import} onPress={open} />
        {children}
      </ThemedView>
      <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
        {t.backup.note}
      </ThemedText>
    </>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: Spacing.four, padding: Spacing.three, marginTop: Spacing.one, gap: Spacing.two },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    gap: Spacing.two,
  },
  rowLabel: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  rowEnd: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  shrink: { flexShrink: 1 },
  text: { flex: 1, gap: 2 },
  problem: { gap: Spacing.two },
  note: { marginTop: Spacing.one },
})
