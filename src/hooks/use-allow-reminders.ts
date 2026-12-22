import { useConfirm } from '@/components/confirm-dialog'
import { getSetting, setSetting } from '@/db/repo'
import { useT } from '@/hooks/use-preferences'
import { ALARM_ASKED_KEY } from '@/lib/backup'
import { ensureNotificationPermission } from '@/lib/notifications'
import SmsListener from '../../modules/sms-listener'

/** Ask for what a reminder needs. False when the phone would not show it at all. */
export function useAllowReminders() {
  const t = useT()
  const confirm = useConfirm()

  return async (): Promise<boolean> => {
    if (!(await ensureNotificationPermission())) {
      await confirm({ title: t.reminders.denied, message: t.reminders.deniedHint, info: true })
      return false
    }
    // Android 14 and newer may ring up to an hour late until the person allows exact alarms. Asked only once.
    if (SmsListener?.canRingOnTime?.() === false && (await getSetting(ALARM_ASKED_KEY)) !== '1') {
      await setSetting(ALARM_ASKED_KEY, '1')
      const ok = await confirm({
        title: t.reminders.lateTitle,
        message: t.reminders.lateHint,
        confirmLabel: t.reminders.lateAllow,
        destructive: false,
      })
      if (ok) SmsListener.askToRingOnTime()
    }
    return true
  }
}
