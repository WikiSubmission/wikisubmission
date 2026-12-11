package org.wikisubmission.android.features.quran

import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * A word of a verse, as the words function gives it: where it stands (from 1), the Arabic, its
 * sound and its meaning, and its root with the root's first senses as a glance, where it has one.
 */
data class Word(
  val arabic: String,
  val transliterated: String,
  val gloss: String?,
  val index: Int = 0,
  val root: String? = null,
  val gist: String? = null,
) {
  companion object {
    /**
     * A verse's words from `quran_chapter_words`, which answers a row per verse of parallel arrays
     * in the verse's order, as the iOS app's `WordRow` reads them.
     */
    fun from(rows: JsonArray): List<Word> = rows.firstOrNull()?.jsonObject?.let(::ofVerse).orEmpty()

    /** A sura's words from the same function, by verse. */
    fun byVerse(rows: JsonArray): Map<Int, List<Word>> =
      rows.mapNotNull { element ->
        val row = element.jsonObject
        val verse = row["verse_number"]?.jsonPrimitive?.contentOrNull?.toIntOrNull() ?: return@mapNotNull null
        verse to ofVerse(row)
      }.toMap()

    private fun ofVerse(row: kotlinx.serialization.json.JsonObject): List<Word> =
      parallel(row.strings("arabic"), row.strings("transliterated"), row.strings("glosses"), row.strings("roots"), row.strings("root_gists"))

    /**
     * Words from parallel arrays in the verse's order, each kept at its place: a root's verses send
     * them as a sura's words do. A root's dash or blank is none.
     */
    fun parallel(arabic: List<String?>, sounds: List<String?>, glosses: List<String?>, roots: List<String?>, gists: List<String?>): List<Word> =
      arabic.mapIndexedNotNull { index, word ->
        word?.takeIf { it.isNotBlank() }?.let {
          Word(
            it,
            sounds.getOrNull(index).orEmpty(),
            glosses.getOrNull(index)?.takeIf(String::isNotBlank),
            index = index + 1,
            root = roots.getOrNull(index)?.trim()?.takeIf { root -> root.isNotEmpty() && root != "-" },
            gist = gists.getOrNull(index)?.trim()?.takeIf(String::isNotEmpty),
          )
        }
      }
  }
}

/**
 * What SubmissionAI found on a verse (`quran_verse_notes`): its gist, the verses that bear on it
 * and its topics.
 */
data class VerseNote(val key: VerseKey, val gist: String?, val related: List<VerseKey>, val topics: List<String>) {
  companion object {
    fun from(rows: JsonArray): Map<VerseKey, VerseNote> =
      rows.mapNotNull { element ->
        val row = element.jsonObject
        val key = row["verse_id"]?.jsonPrimitive?.contentOrNull?.let(VerseKey::parse) ?: return@mapNotNull null
        VerseNote(
          key,
          gist = row["gist"]?.jsonPrimitive?.contentOrNull?.takeIf(String::isNotBlank),
          related = row.strings("related").mapNotNull { it?.let(VerseKey::parse) },
          topics = row.strings("topics").filterNotNull().filter(String::isNotBlank),
        )
      }.associateBy { it.key }
  }
}

/** The verse's sheet past the verse itself: its words, its note, and the related verses' words and gists. */
data class VerseStudy(
  val words: List<Word>,
  val note: VerseNote?,
  val relatedTexts: Map<VerseKey, String>,
  val gists: Map<VerseKey, String>,
) {
  companion object {
    val empty = VerseStudy(emptyList(), null, emptyMap(), emptyMap())

    /**
     * Read as the iOS app's sheet reads it: the words and the note at once, then the related
     * verses' own words and notes. A part that fails is left out rather than failing the rest;
     * the verse already stands above it.
     */
    suspend fun read(quran: QuranSource, key: VerseKey, translation: Translation): VerseStudy = coroutineScope {
      val words = async { runCatching { quran.words(key) }.getOrDefault(emptyList()) }
      val note = runCatching { quran.notes(listOf(key))[key] }.getOrNull()
      val related = note?.related.orEmpty()
      val texts = async { runCatching { quran.texts(related, translation) }.getOrDefault(emptyMap()) }
      // A gist is written in English, so another translation's sheet leaves it out, as iOS does.
      val gists =
        if (translation != Translation.English || related.isEmpty()) emptyMap()
        else runCatching { quran.notes(related) }.getOrDefault(emptyMap()).mapNotNull { (k, n) -> n.gist?.let { k to it } }.toMap()
      VerseStudy(words.await(), note, texts.await().mapValues { Marks.plain(it.value) }, gists)
    }
  }
}

/** A Postgres array as PostgREST answers it, its nulls kept in place so parallel arrays line up. */
internal fun kotlinx.serialization.json.JsonObject.strings(column: String): List<String?> {
  val value: JsonElement = this[column] ?: return emptyList()
  if (value is JsonNull) return emptyList()
  return value.jsonArray.map { (it as? JsonNull)?.let { null } ?: it.jsonPrimitive.contentOrNull }
}
