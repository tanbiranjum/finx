package expo.modules.smslistener

import android.app.Activity
import android.content.Intent
import android.os.Bundle

/**
 * Opens the link of an app icon shortcut in the running app. Android starts a shortcut with
 * FLAG_ACTIVITY_CLEAR_TASK, which would close the open screens, lose a half-filled form and
 * drop the link. This activity has its own task, so only that one is cleared.
 */
class ShortcutActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    startActivity(
      Intent(Intent.ACTION_VIEW, intent.data).setPackage(packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    )
    finish()
  }
}
