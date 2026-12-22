package expo.modules.smslistener

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/**
 * Runs the JS "SmsImportTask" (registered in index.js) with the incoming SMS, or the task
 * named in the intent (see [ReplyReceiver]).
 * allowedInForeground = true so a single code path imports whether the app is
 * killed, backgrounded, or open.
 *
 * React Native 0.85 no longer registers the module through which JS reports a finished
 * task, so without [finish] every SMS kept this service and its wake lock for the full 30
 * seconds. If Android ended the app in that time, it delivered the same SMS again.
 */
class SmsHeadlessTaskService : HeadlessJsTaskService() {
  companion object {
    private var running: SmsHeadlessTaskService? = null

    /** JS is done with this SMS. The service stays if a newer one has come in. */
    fun finish(startId: Int) {
      running?.stopSelf(startId)
    }
  }

  override fun onCreate() {
    super.onCreate()
    running = this
  }

  override fun onDestroy() {
    running = null
    super.onDestroy()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    intent?.putExtra("startId", startId)
    return super.onStartCommand(intent, flags, startId)
  }

  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val extras = intent?.extras ?: return null
    return HeadlessJsTaskConfig(
      extras.getString("task") ?: "SmsImportTask",
      Arguments.fromBundle(extras),
      30000,
      true,
    )
  }
}
