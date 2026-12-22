package expo.modules.smslistener

import android.content.Context
import android.net.Uri
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * A backup with photos: a zip with `backup.json` and the picture files. Written here one photo at a time,
 * because all of them together would not fit in the memory of a small phone.
 */
object PhotoZip {
  private const val TEXT = "backup.json"
  private const val IV = 12

  /** The only places a file from a backup may go. */
  private val PHOTO = Regex("""^(notes|receipts|warranty|avatars)/[\w-]+\.\w+$""")

  fun write(context: Context, to: Uri, text: String, photos: List<String>, key: String?) {
    val out = requireNotNull(context.contentResolver.openOutputStream(to)) { "Cannot write the backup" }
    ZipOutputStream(out.buffered()).use { zip ->
      zip.setLevel(0) // photos are already small
      zip.putNextEntry(ZipEntry(TEXT))
      zip.write(text.toByteArray(Charsets.UTF_8))
      for (name in photos.distinct()) {
        val file = File(context.filesDir, name)
        if (!PHOTO.matches(name) || !file.isFile) continue
        zip.putNextEntry(ZipEntry(name))
        zip.write(if (key == null) file.readBytes() else lock(file.readBytes(), name, key))
      }
    }
  }

  /** The text of the backup, or null when the file is not a zip. */
  fun readText(context: Context, from: Uri): String? = entries(context, from) { zip, name ->
    if (name == TEXT) zip.readBytes().toString(Charsets.UTF_8) else null
  }

  /** Put the photos back. Returns how many could not be opened. */
  fun restore(context: Context, from: Uri, key: String?): Int {
    var failed = 0
    entries<Unit>(context, from) { zip, name ->
      if (PHOTO.matches(name)) {
        runCatching {
          val bytes = zip.readBytes()
          val file = File(context.filesDir, name)
          file.parentFile?.mkdirs()
          file.writeBytes(if (key == null) bytes else unlock(bytes, name, key))
        }.onFailure { failed++ }
      }
      null
    }
    return failed
  }

  /** Walk through the files until `visit` returns something. */
  private fun <T> entries(context: Context, from: Uri, visit: (ZipInputStream, String) -> T?): T? {
    val input = requireNotNull(context.contentResolver.openInputStream(from)) { "Cannot read the backup" }
    ZipInputStream(input.buffered()).use { zip ->
      while (true) {
        val entry = zip.nextEntry ?: return null
        visit(zip, entry.name)?.let { return it }
      }
    }
  }

  // The name is part of the seal, so photos in a locked file cannot be swapped.
  private fun cipher(mode: Int, name: String, key: String, iv: ByteArray?): Cipher {
    val bytes = key.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
    return Cipher.getInstance("AES/GCM/NoPadding").apply {
      if (iv == null) init(mode, SecretKeySpec(bytes, "AES"))
      else init(mode, SecretKeySpec(bytes, "AES"), GCMParameterSpec(128, iv))
      updateAAD(name.toByteArray(Charsets.UTF_8))
    }
  }

  private fun lock(bytes: ByteArray, name: String, key: String): ByteArray {
    val c = cipher(Cipher.ENCRYPT_MODE, name, key, null)
    return c.iv + c.doFinal(bytes)
  }

  private fun unlock(bytes: ByteArray, name: String, key: String): ByteArray =
    cipher(Cipher.DECRYPT_MODE, name, key, bytes.copyOf(IV)).doFinal(bytes, IV, bytes.size - IV)
}
