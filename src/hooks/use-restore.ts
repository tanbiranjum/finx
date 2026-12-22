import { useConfirm } from '@/components/confirm-dialog'
import { useAllowReminders } from '@/hooks/use-allow-reminders'
import { useFormat, useT } from '@/hooks/use-preferences'
import { restoreBackup } from '@/lib/backup'
import type { BackupKey, LockedFile } from '@/lib/backup-lock'
import { hasReminders } from '@/lib/reminders'

/** The locked file the password screen is about to open. Too big for a route parameter. */
export const pendingFile: { current: LockedFile | null } = { current: null }

/** Ask, replace all data with the backup, and say how it went. */
export function useRestore() {
  const t = useT()
  const f = useFormat()
  const confirm = useConfirm()
  const allowReminders = useAllowReminders()

  return async (raw: unknown, key?: BackupKey) => {
    const ok = await confirm({
      title: t.settings.importTitle,
      message: t.settings.importMessage,
      confirmLabel: t.settings.importConfirm,
    })
    if (!ok) return
    try {
      const counts = await restoreBackup(raw, key)
      await confirm({
        title: t.settings.imported,
        message: [
          t.settings.importedMessage(
            f.digits(counts.wallets),
            f.digits(counts.transactions),
            f.digits(counts.persons),
            f.digits(counts.debts),
          ),
          ...(counts.lostPhotos ? [t.backup.lostPhotos] : []),
        ].join('\n\n'),
        info: true,
      })
      if (await hasReminders()) await allowReminders()
    } catch {
      await confirm({
        title: t.settings.importFailed,
        message: t.settings.importFailedMessage,
        info: true,
      })
    }
  }
}
