package org.wikisubmission.android.features.search

import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import org.wikisubmission.android.features.quran.Chapter
import org.wikisubmission.android.features.quran.Marks
import org.wikisubmission.android.features.quran.QuranSource
import org.wikisubmission.android.features.quran.Translation
import org.wikisubmission.android.features.quran.VerseKey

/** One match of a word search, as `search_quran` returns it, its marks and a footnote's key gone. */
data class Hit(val key: VerseKey, val body: String, val score: Int, val total: Int)

/** One match in the introduction or an appendix, as `search_quran_documents` returns it. */
data class DocumentHit(val appendix: Int?, val title: String, val block: Int, val body: String, val total: Int)

/** The sets a word search finds, as the site's filter row names them. */
enum class Segment { Best, Verses, Subtitles, Footnotes, Documents }

/** What a word search found: each set, its full count, and the suras the query names. */
data class SearchResults(
  val words: List<String>,
  val suras: List<Chapter> = emptyList(),
  val verses: List<Hit> = emptyList(),
  val subtitles: List<Hit> = emptyList(),
  val footnotes: List<Hit> = emptyList(),
  val documents: List<DocumentHit> = emptyList(),
) {
  fun count(segment: Segment): Int =
    when (segment) {
      Segment.Best -> suras.size
      Segment.Verses -> verses.firstOrNull()?.total ?: 0
      Segment.Subtitles -> subtitles.firstOrNull()?.total ?: 0
      Segment.Footnotes -> footnotes.firstOrNull()?.total ?: 0
      Segment.Documents -> documents.firstOrNull()?.total ?: 0
    }

  /** The sets that found something, in the row's order. */
  val found: List<Segment> get() = Segment.entries.filter { count(it) > 0 }

  val isEmpty: Boolean get() = found.isEmpty()

  companion object {
    /** How many of each set a search asks for, as the iOS app's does. */
    const val ROWS = 100

    /**
     * Every set at once, in the translation read, over the whole Quran, as the iOS app's
     * `SearchService.search` makes it over the network.
     */
    suspend fun search(quran: QuranSource, query: String, translation: Translation, chapters: List<Chapter>): SearchResults =
      coroutineScope {
        val words = SearchQuery.words(query)
        // The results mark the words without their quotes, which the search reads.
        val shown = SearchQuery.shown(words)
        if (words.isEmpty()) return@coroutineScope SearchResults(shown)
        val phrase = words.joinToString(" ")
        val suras = Suggestion.named(phrase, chapters)
        val verses = async { hits(quran.search(words, phrase, translation, "verses", ROWS)) }
        val subtitles = async { hits(quran.search(words, phrase, translation, "subtitles", ROWS)) }
        val footnotes = async { hits(quran.search(words, phrase, translation, "footnotes", ROWS)) }
        val documents = async { documents(quran.searchDocuments(words, phrase, ROWS)) }
        SearchResults(shown, suras, verses.await(), subtitles.await(), footnotes.await(), documents.await())
      }

    fun hits(rows: JsonArray): List<Hit> =
      rows.mapNotNull { element ->
        val row = element.jsonObject
        val chapter = row.int("chapter_number") ?: return@mapNotNull null
        val verse = row.int("verse_number") ?: return@mapNotNull null
        Hit(VerseKey(chapter, verse), Marks.note(row.text("body")), row.int("score") ?: 0, row.total())
      }

    fun documents(rows: JsonArray): List<DocumentHit> =
      rows.mapNotNull { element ->
        val row = element.jsonObject
        DocumentHit(row.int("appendix_number"), row.text("title"), row.int("block") ?: return@mapNotNull null, row.text("body"), row.total())
      }

    private fun JsonObject.int(name: String): Int? = this[name]?.jsonPrimitive?.intOrNull

    private fun JsonObject.text(name: String): String = this[name]?.jsonPrimitive?.contentOrNull.orEmpty()

    private fun JsonObject.total(): Int = this["total"]?.jsonPrimitive?.longOrNull?.toInt() ?: 0
  }
}
