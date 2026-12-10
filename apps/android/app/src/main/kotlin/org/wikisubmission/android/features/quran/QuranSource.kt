package org.wikisubmission.android.features.quran

import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.backend.Tables

/**
 * Where the Quran is read from. The screens ask this and nothing behind it, so the phone's copy
 * of the offline pack (`docs/Features/offline.md`) takes the network's place here when it is
 * built, with no screen changed.
 */
interface QuranSource {
  /** Every sura, in the book's order. */
  suspend fun chapters(): List<Chapter>

  /** A sura's verses, subtitles and footnotes in one translation. */
  suspend fun sura(chapter: Int, translation: Translation): SuraText

  /** Single verses from anywhere in the book by key, as the site's `verseTexts` reads them. */
  suspend fun texts(keys: Collection<VerseKey>, translation: Translation): Map<VerseKey, String>
}

/** The Quran from the tables, the reads the site and the iOS app make. */
class NetworkQuran(private val rest: Tables) : QuranSource {
  override suspend fun chapters(): List<Chapter> =
    rest.rows("quran_chapters", "select" to Chapter.columns, "order" to "chapter_number")
      .map { Chapter.from(it.jsonObject) }

  override suspend fun sura(chapter: Int, translation: Translation): SuraText = coroutineScope {
    val column = translation.column
    val of = "chapter_number" to "eq.$chapter"
    val order = "order" to "verse_number"
    val verses = async { rest.rows("quran_verses", "select" to "chapter_number,verse_number,arabic,$column", of, order) }
    val subtitles = async { rest.rows("quran_subtitles", "select" to "verse_number,$column", of, order) }
    val footnotes = async { rest.rows("quran_footnotes", "select" to "verse_number,$column", of, order) }
    SuraText.assemble(verses.await(), subtitles.await(), footnotes.await(), translation)
  }

  override suspend fun texts(keys: Collection<VerseKey>, translation: Translation): Map<VerseKey, String> {
    val texts = mutableMapOf<VerseKey, String>()
    // An address holds only so many keys, so a long list is asked in parts.
    for (part in keys.distinct().chunked(100)) {
      val among = part.joinToString(",", "in.(", ")") { "\"$it\"" }
      for (row in rest.rows("quran_verses", "select" to "verse_id,${translation.column}", "verse_id" to among)) {
        val key = row.jsonObject["verse_id"]?.jsonPrimitive?.contentOrNull?.let(VerseKey::parse) ?: continue
        texts[key] = row.jsonObject[translation.column]?.jsonPrimitive?.contentOrNull.orEmpty()
      }
    }
    return texts
  }
}

/** The suras' names, read once and shared by every row and the reader, as the iOS app's `Catalog`. */
class Catalog(private val source: QuranSource) {
  private val state = MutableStateFlow<Load<List<Chapter>>>(Load.Waiting)
  val chapters: StateFlow<Load<List<Chapter>>> = state

  /** Reads the suras unless they are in hand; a failed read is tried again. */
  suspend fun load() {
    if (state.value is Load.Ready) return
    state.value = Load.Waiting
    state.value = Load.of { source.chapters() }
  }

  fun chapter(number: Int): Chapter? = (state.value as? Load.Ready)?.value?.firstOrNull { it.number == number }
}
