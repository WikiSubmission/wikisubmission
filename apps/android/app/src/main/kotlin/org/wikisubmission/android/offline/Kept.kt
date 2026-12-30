package org.wikisubmission.android.offline

import java.io.File
import java.io.IOException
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
 * connection (`online`).
 *
 * What a signed-in reader read of the Library may hold more than a stranger sees (a private
 * source in a topic), so a read made as the account (`account`) is kept apart, a folder to each
 * account, never given to a guest or to another account, and removed once that account is no
 * longer the one signed in (`keepOnly`). `owner` says who is signed in now.
 */
class Kept(
  private val folder: File,
  private val online: () -> Boolean = { true },
  private val owner: () -> String? = { null },
  private val now: () -> Long = System::currentTimeMillis,
) {
  /** A read whose owner changed while it ran: its answer was the last reader's. */
  class OwnerChanged : IOException("who is signed in changed while the read ran")

  private val accounts = File(folder, ACCOUNTS)

  /**
   * `fetch`'s answer, kept under `name`; when the fetch fails, the copy kept last, or the failure
   * where there is none. With no connection the copy answers without asking. A read made as the
   * account takes its owner as it starts, and its answer is kept, or given back, only while the
   * owner is still the same, so one that lands after a sign-out or a sign-in is neither written
   * into the wrong folder nor shown to the next reader.
   */
  suspend fun read(name: String, account: Boolean = false, fetch: suspend () -> JsonElement): JsonElement {
    val reader = if (account) owner() else null
    val file = file(name, reader)
    if (!online()) copy(file)?.let { return it }
    val answer =
      try {
        fetch()
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (failed: Exception) {
        if (account && owner() != reader) throw OwnerChanged()
        return copy(file) ?: throw failed
      }
    if (account && owner() != reader) throw OwnerChanged()
    keep(file, answer)
    return answer
  }

  /**
   * Removes what was kept for anyone but `account`, as who is signed in changes and at launch:
   * every other account's folder, and all of them for a guest, since a phone keeps one account's
   * at a time.
   */
  suspend fun keepOnly(account: String?) {
    withContext(Dispatchers.IO) {
      val stays = account?.let(::safe)
      accounts.listFiles()?.forEach { if (it.name != stays) it.deleteRecursively() }
    }
  }

  /**
   * Removes the copies not written in `LIFE`, at launch, so a root looked up once does not stay
   * for the life of the install. A copy read with a connection is written again, so only what is
   * no longer opened goes.
   */
  suspend fun prune() {
    withContext(Dispatchers.IO) {
      val old = now() - LIFE
      val folders = listOf(folder) + accounts.listFiles()?.filter { it.isDirectory }.orEmpty()
      for (each in folders) each.listFiles()?.forEach { if (it.isFile && it.lastModified() < old) it.delete() }
    }
  }

  /**
   * Where `name`'s copy is kept: the shared folder, or `account`'s own. A name carries what was
   * asked for (a root's letters, a slug), so anything but plain letters, digits, `-` and `_` is
   * escaped, and a name too long for a file is kept under its digest.
   */
  internal fun file(name: String, account: String? = null): File =
    File(account?.let { File(accounts, safe(it)) } ?: folder, "${safe(name)}.json")

  private fun safe(name: String): String {
    val escaped =
      buildString {
        for (byte in name.toByteArray(Charsets.UTF_8)) {
          val c = byte.toInt().toChar()
          if (byte >= 0 && (c.isLetterOrDigit() || c == '-' || c == '_')) append(c) else append('%').append("%02X".format(byte.toInt() and 0xFF))
        }
      }
    if (escaped.length <= LONGEST) return escaped
    return MessageDigest.getInstance("SHA-256").digest(name.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
  }

  private suspend fun copy(file: File): JsonElement? =
    withContext(Dispatchers.IO) { runCatching { Json.parseToJsonElement(file.readText()) }.getOrNull() }

  /** Written beside its place and moved onto it, so a copy is never read half written. */
  private suspend fun keep(file: File, answer: JsonElement) {
    withContext(Dispatchers.IO) {
      runCatching {
        val home = file.parentFile ?: folder
        home.mkdirs()
        val fresh = File(home, "${file.name}.new")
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

    /** The folder the accounts' own folders stand in; no shared copy can take its name, each ending `.json`. */
    private const val ACCOUNTS = "account"
  }
}

/** `fetch`'s answer through the kept copies where a reader has them, and as it is where it has none, as a test's. */
suspend fun Kept?.reading(name: String, account: Boolean = false, fetch: suspend () -> JsonElement): JsonElement =
  if (this == null) fetch() else read(name, account, fetch)
