package org.wikisubmission.android.offline

import java.io.File
import java.security.MessageDigest
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement

/**
 * The last answer of a read the packs do not carry but a screen needs to open with no connection,
 * as the iOS app's `Kept` (docs/Features/offline.md): the day's verse, an appendix's overview, a
 * root's study and its verses as far as they were read, the subjects' opening lines, a topic's
 * page and a work's record. Each is kept as the JSON the server sent, one file a read, written
 * once it is read, and given back when the read fails, or at once while the phone knows it has no
 * connection (`online`). The app makes every one of these reads as the public does, so no copy
 * is one account's and none needs an owner, as the iOS app's do.
 */
class Kept(
  private val folder: File,
  private val online: () -> Boolean = { true },
  private val now: () -> Long = System::currentTimeMillis,
) {
  /**
   * `fetch`'s answer, kept under `name`; when the fetch fails, the copy kept last, or the failure
   * where there is none. With no connection the copy answers without asking.
   */
  suspend fun read(name: String, fetch: suspend () -> JsonElement): JsonElement {
    val file = file(name)
    if (!online()) copy(file)?.let { return it }
    val answer =
      try {
        fetch()
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (failed: Exception) {
        return copy(file) ?: throw failed
      }
    keep(file, answer)
    return answer
  }

  /**
   * Removes the copies not written in `LIFE`, at launch, so a root looked up once does not stay
   * for the life of the install. A copy read with a connection is written again, so only what is
   * no longer opened goes.
   */
  suspend fun prune() {
    withContext(Dispatchers.IO) {
      val old = now() - LIFE
      folder.listFiles()?.forEach { if (it.isFile && it.lastModified() < old) it.delete() }
    }
  }

  /**
   * Where `name`'s copy is kept. A name carries what was asked for (a root's letters, a slug), so
   * anything but plain letters, digits, `-` and `_` is escaped, and a name too long for a file is
   * kept under its digest.
   */
  internal fun file(name: String): File {
    val safe =
      buildString {
        for (byte in name.toByteArray(Charsets.UTF_8)) {
          val c = byte.toInt().toChar()
          if (byte >= 0 && (c.isLetterOrDigit() || c == '-' || c == '_')) append(c) else append('%').append("%02X".format(byte.toInt() and 0xFF))
        }
      }
    val short =
      if (safe.length <= LONGEST) safe
      else MessageDigest.getInstance("SHA-256").digest(name.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    return File(folder, "$short.json")
  }

  private suspend fun copy(file: File): JsonElement? =
    withContext(Dispatchers.IO) { runCatching { Json.parseToJsonElement(file.readText()) }.getOrNull() }

  /** Written beside its place and moved onto it, so a copy is never read half written. */
  private suspend fun keep(file: File, answer: JsonElement) {
    withContext(Dispatchers.IO) {
      runCatching {
        folder.mkdirs()
        val fresh = File(folder, "${file.name}.new")
        fresh.writeText(answer.toString())
        if (!fresh.renameTo(file)) {
          file.delete()
          fresh.renameTo(file)
        }
        // The read's own time, which a move alone would keep as the write's.
        file.setLastModified(now())
      }
    }
  }

  companion object {
    /** A copy not written again in this long is removed (`prune`). */
    const val LIFE = 60L * 24 * 60 * 60 * 1000

    /** The longest name a file takes as it is. */
    private const val LONGEST = 180
  }
}

/** `fetch`'s answer through the kept copies where a reader has them, and as it is where it has none, as a test's. */
suspend fun Kept?.reading(name: String, fetch: suspend () -> JsonElement): JsonElement = if (this == null) fetch() else read(name, fetch)
