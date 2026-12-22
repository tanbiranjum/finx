package expo.modules.smslistener

import android.content.Context
import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import expo.modules.notifications.notifications.model.TextInputNotificationResponse
import expo.modules.notifications.service.NotificationsService

/**
 * Takes the place of Expo's own receiver (it has a higher priority in the manifest). Expo hands a typed reply only
 * to a running app, or to expo-task-manager, which would also start for Undo and View on SMS notifications.
 * So the reply to the evening question goes to the JS task "EveningTask", and everything else to Expo as before.
 */
class ReplyReceiver : NotificationsService() {
  override fun onReceiveNotificationResponse(context: Context, intent: Intent) {
    val response = NotificationsService.getNotificationResponseFromBroadcastIntent(intent)
    if (response !is TextInputNotificationResponse || response.actionIdentifier != "evening_reply") {
      return super.onReceiveNotificationResponse(context, intent)
    }
    context.startService(
      Intent(context, SmsHeadlessTaskService::class.java)
        .putExtra("task", "EveningTask")
        .putExtra("text", response.userText)
    )
    HeadlessJsTaskService.acquireWakeLockNow(context)
  }
}
