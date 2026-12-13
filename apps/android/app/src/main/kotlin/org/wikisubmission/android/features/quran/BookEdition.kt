package org.wikisubmission.android.features.quran

import java.io.File
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.wikisubmission.android.backend.AppConfig

/**
 * A book edition of the Quran as the reader's choices name it, as the iOS app's `BookEdition`: a
 * translation alone, or with the Arabic beside it, as the site names one (`Edition` in
 * `packages/quran`). Every publish builds each of these.
 */
data class BookEdition(val language: Translation, val arabic: Boolean) {
  /** The key the edition is kept under in `quran_editions` and the site's address spells ("english", "english+arabic"): a wire value. */
  val key: String get() = if (arabic) "${language.column}+arabic" else language.column

  /** The site's address for the file, which stays the same while the file behind it is replaced at each publish. */
  val address: String get() = "${AppConfig.siteUrl.trimEnd('/')}/quran/book/$key.pdf"

  /** The name the file is kept and shared by. */
  fun fileName(label: String): String = "Quran ($label).pdf"

  /** An edition no publish has built yet. */
  class NotBuilt : IOException("This edition has not been built")

  /**
   * The edition's file on the phone, fetched when the phone holds no copy of the current build, as
   * the iOS app's: the table says which build is current (its file's hash), so a copy already read
   * is handed on without fetching it again, and a publish is noticed the next time the book opens.
   * The hash rides on the address too, so no cache between answers with the build before. Offline,
   * or when the table cannot be read, the copy last kept is the book.
   */
  suspend fun file(
    caches: File,
    label: String,
    current: suspend () -> String?,
    http: OkHttpClient = OkHttpClient(),
    progress: (received: Long, expected: Long) -> Unit,
  ): File =
    withContext(Dispatchers.IO) {
      val folder = File(caches, "library/book/$key")
      val name = fileName(label)
      val hash =
        try {
          current() ?: throw NotBuilt()
        } catch (e: NotBuilt) {
          throw e
        } catch (e: Exception) {
          folder.listFiles().orEmpty().map { File(it, name) }.firstOrNull(File::exists)?.let { return@withContext it }
          throw e
        }
      val build = File(folder, hash)
      val kept = File(build, name)
      if (kept.exists()) return@withContext kept
      build.mkdirs()
      val partial = File(build, "$name.part")
      val request = Request.Builder().url("$address?v=$hash").build()
      http.newCall(request).execute().use { response ->
        if (!response.isSuccessful) throw IOException("The book answered ${response.code}")
        val body = response.body
        val expected = body.contentLength()
        var received = 0L
        body.byteStream().use { input ->
          partial.outputStream().use { output ->
            val buffer = ByteArray(BUFFER)
            while (true) {
              ensureActive()
              val read = input.read(buffer)
              if (read < 0) break
              output.write(buffer, 0, read)
              received += read
              progress(received, expected)
            }
          }
        }
      }
      if (!partial.renameTo(kept)) throw IOException("The book could not be kept")
      // The builds before this one are not read again.
      folder.listFiles().orEmpty().filter { it.name != hash }.forEach { it.deleteRecursively() }
      kept
    }

  private companion object {
    const val BUFFER = 64 * 1024
  }
}

/**
 * The edition that matches what the reader shows, as the site's `bookEdition` picks it: the
 * translation, with the Arabic when it is on the page (Reading in the original or with the Arabic
 * beside each paragraph, or the Arabic with each verse). The other translations a reader adds are not in it: a book holds one.
 */
val ReaderChoices.book: BookEdition
  get() = BookEdition(primary, if (mode == ReadingMode.Reading) original || Additional.Arabic in beside else Additional.Arabic in additional)
