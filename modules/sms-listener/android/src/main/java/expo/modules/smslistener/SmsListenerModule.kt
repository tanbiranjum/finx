package expo.modules.smslistener

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.provider.Telephony
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * Emits an `onSmsReceived` event with `{ sender, body }` for every incoming SMS
 * while a JS listener is attached. Multipart messages are concatenated into one
 * body. Requires the RECEIVE_SMS permission (granted at runtime from JS).
 */
class SmsListenerModule : Module() {
  private var receiver: BroadcastReceiver? = null

  override fun definition() = ModuleDefinition {
    Name("SmsListener")

    Events("onSmsReceived")

    OnStartObserving { registerReceiver() }
    OnStopObserving { unregisterReceiver() }
    OnDestroy { unregisterReceiver() }

    Function("finishSms") { startId: Int -> SmsHeadlessTaskService.finish(startId) }

    AsyncFunction("pbkdf2") { password: String, salt: String, rounds: Int ->
      pbkdf2(password, Base64.decode(salt, Base64.DEFAULT), rounds)
    }
  }

  /**
   * PBKDF2-HMAC-SHA256, 32 bytes as hex. Written out because Android's own
   * "PBKDF2WithHmacSHA256" needs API 26 and FinX supports API 24.
   */
  private fun pbkdf2(password: String, salt: ByteArray, rounds: Int): String {
    val mac = Mac.getInstance("HmacSHA256")
    mac.init(SecretKeySpec(password.toByteArray(Charsets.UTF_8), "HmacSHA256"))
    mac.update(salt)
    // One 32-byte block is all we need, so the block number is always 1.
    var block = mac.doFinal(byteArrayOf(0, 0, 0, 1))
    val out = block.copyOf()
    repeat(rounds - 1) {
      block = mac.doFinal(block)
      for (i in out.indices) out[i] = (out[i].toInt() xor block[i].toInt()).toByte()
    }
    return out.joinToString("") { "%02x".format(it) }
  }

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  private fun registerReceiver() {
    if (receiver != null) return
    val r = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        if (messages.isEmpty()) return
        val sender = messages[0].displayOriginatingAddress ?: ""
        val body = StringBuilder()
        for (m in messages) body.append(m.messageBody ?: "")
        sendEvent("onSmsReceived", mapOf("sender" to sender, "body" to body.toString()))
      }
    }
    val filter = IntentFilter(Telephony.Sms.Intents.SMS_RECEIVED_ACTION)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      context.registerReceiver(r, filter, Context.RECEIVER_EXPORTED)
    } else {
      @Suppress("UnspecifiedRegisterReceiverFlag")
      context.registerReceiver(r, filter)
    }
    receiver = r
  }

  private fun unregisterReceiver() {
    receiver?.let {
      runCatching { context.unregisterReceiver(it) }
    }
    receiver = null
  }
}
