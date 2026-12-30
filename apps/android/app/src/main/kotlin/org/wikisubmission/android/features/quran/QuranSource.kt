package org.wikisubmission.android.features.quran

import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.offline.reading
import kotlinx.serialization.json.jsonArray

/**
 * Where the Quran is read from. The screens ask this and nothing behind it, so the phone's copy
 * of the offline pack (`docs/Features/offline.md`) takes the network's place here when it is
 * built, with no screen changed.
 */
interface QuranSource {
  /** Every sura, in the book's order. */
  suspend fun chapters(): List<Chapter>

  /** The voices published, in the order the site lists them. */
  suspend fun reciters(): List<Reciter>

  /**
   * A sura's verses, subtitles and footnotes in one translation, its verses also in those of
   * `also`, with their Arabic and transliteration.
   */
  suspend fun sura(chapter: Int, translation: Translation, also: List<Translation> = emptyList()): SuraText

  /** A run of one sura's verses, `first` to `last`, as a passage a search names. */
  suspend fun passage(chapter: Int, first: Int, last: Int, translation: Translation): List<Verse>

  /**
   * The word search of one set (`verses`, `subtitles` or `footnotes`) over the whole book, as
   * `search_quran` makes it: every word present, the closest first, `rows` at most.
   */
  suspend fun search(words: List<String>, phrase: String, translation: Translation, segment: String, rows: Int): JsonArray

  /** The word search of the introduction and the appendices (`search_quran_documents`). */
  suspend fun searchDocuments(words: List<String>, phrase: String, rows: Int): JsonArray

  /** Single verses from anywhere in the book by key, as the site's `verseTexts` reads them. */
  suspend fun texts(keys: Collection<VerseKey>, translation: Translation): Map<VerseKey, String>

  /** One verse with its subtitle and footnotes, held as a sura's reads hold them. */
  suspend fun verse(key: VerseKey, translation: Translation, also: List<Translation> = emptyList()): SuraText

  /** A verse's words, in its order. */
  suspend fun words(key: VerseKey): List<Word>

  /** A sura's words, by verse, each verse's in its order. */
  suspend fun words(chapter: Int): Map<Int, List<Word>>

  /** What SubmissionAI found on each verse that has a note, by key. */
  suspend fun notes(keys: Collection<VerseKey>): Map<VerseKey, VerseNote>

  /** Each sura a published recitation has any verse of, with the verses it has, in order (`quran_recorded`). */
  suspend fun recorded(reciter: String): List<Recorded> = emptyList()

  /** The current build of a book edition (its file's hash), or null where none is built. */
  suspend fun editionBuild(key: String): String? = null

  /** A root's senses and forms; null when no word has it. No pack carries the roots. */
  suspend fun root(root: String): RootStudy? = null

  /** The numbered verses using a root in book order, a page from `skip`, `form` narrowing to one of its forms. */
  suspend fun rootVerses(root: String, form: String?, translation: Translation, skip: Int): List<RootVerse> = emptyList()
}

/** The Quran's reads where a view deep in a page needs one, as a word's root does. */
val LocalQuran = androidx.compose.runtime.staticCompositionLocalOf<QuranSource?> { null }

/**
 * The Quran from the tables, the reads the site and the iOS app make: through PostgREST, or the
 * phone's copy of the `quran` pack where it is held (`PackedTables`), which answers the same reads.
 */
class TableQuran(private val rest: Tables, private val kept: org.wikisubmission.android.offline.Kept? = null) : QuranSource {
  override suspend fun chapters(): List<Chapter> =
    rest.rows("quran_chapters", "select" to Chapter.columns, "order" to "chapter_number")
      .map { Chapter.from(it.jsonObject) }

  override suspend fun reciters(): List<Reciter> =
    rest.rows("quran_reciters", "select" to Reciter.COLUMNS, "published" to "eq.true", "order" to "position,name")
      .map { Reciter.from(it.jsonObject) }

  override suspend fun sura(chapter: Int, translation: Translation, also: List<Translation>): SuraText = coroutineScope {
    val column = translation.column
    val texts = verseColumns(translation, also)
    val of = "chapter_number" to "eq.$chapter"
    val order = "order" to "verse_number"
    val verses = async { rest.rows("quran_verses", "select" to texts, of, order) }
    val subtitles = async { rest.rows("quran_subtitles", "select" to "verse_number,$column", of, order) }
    val footnotes = async { rest.rows("quran_footnotes", "select" to "verse_number,$column", of, order) }
    SuraText.assemble(verses.await(), subtitles.await(), footnotes.await(), translation, also)
  }

  override suspend fun verse(key: VerseKey, translation: Translation, also: List<Translation>): SuraText = coroutineScope {
    val column = translation.column
    val texts = verseColumns(translation, also)
    val of = arrayOf("chapter_number" to "eq.${key.chapter}", "verse_number" to "eq.${key.verse}")
    val verses = async { rest.rows("quran_verses", "select" to texts, *of) }
    val subtitles = async { rest.rows("quran_subtitles", "select" to "verse_number,$column", *of) }
    val footnotes = async { rest.rows("quran_footnotes", "select" to "verse_number,$column", *of) }
    SuraText.assemble(verses.await(), subtitles.await(), footnotes.await(), translation, also)
  }

  /** The columns a verse is read in: its place, the Arabic and its sound, and each translation. */
  private fun verseColumns(translation: Translation, also: List<Translation>): String =
    (listOf("chapter_number", "verse_number", "arabic", "transliterated") + (listOf(translation) + also).distinct().map { it.column })
      .joinToString(",")

  override suspend fun passage(chapter: Int, first: Int, last: Int, translation: Translation): List<Verse> =
    SuraText.assemble(
        rest.rows(
          "quran_verses",
          "select" to verseColumns(translation, emptyList()),
          "chapter_number" to "eq.$chapter",
          "and" to "(verse_number.gte.$first,verse_number.lte.$last)",
          "order" to "verse_number",
        ),
        JsonArray(emptyList()),
        JsonArray(emptyList()),
        translation,
      )
      .numbered

  override suspend fun search(words: List<String>, phrase: String, translation: Translation, segment: String, rows: Int): JsonArray =
    rest.call(
      "search_quran",
      buildJsonObject {
        put("p_words", JsonArray(words.map(::JsonPrimitive)))
        put("p_phrase", phrase)
        put("p_translation", translation.column)
        put("p_segment", segment)
        put("p_max_rows", rows)
      },
    )

  override suspend fun searchDocuments(words: List<String>, phrase: String, rows: Int): JsonArray =
    rest.call(
      "search_quran_documents",
      buildJsonObject {
        put("p_words", JsonArray(words.map(::JsonPrimitive)))
        put("p_phrase", phrase)
        put("p_max_rows", rows)
      },
    )

  override suspend fun words(chapter: Int): Map<Int, List<Word>> =
    Word.byVerse(rest.rows("rpc/quran_chapter_words", "p_chapter" to "$chapter"))

  override suspend fun words(key: VerseKey): List<Word> =
    Word.from(rest.rows("rpc/quran_chapter_words", "p_chapter" to "${key.chapter}", "p_only_verse" to "${key.verse}"))

  override suspend fun editionBuild(key: String): String? =
    rest.rows("quran_editions", "select" to "file_hash", "key" to "eq.$key", "limit" to "1")
      .firstOrNull()?.jsonObject?.get("file_hash")?.jsonPrimitive?.contentOrNull

  override suspend fun recorded(reciter: String): List<Recorded> =
    rest.rows("rpc/quran_recorded", "p_reciter" to reciter).mapNotNull { Recorded.from(it.jsonObject) }

  // No pack carries the roots: a root studied before is kept and opens with no connection
  // (`Kept`), its verses as far as they were read, as on iOS.
  override suspend fun root(root: String): RootStudy? =
    RootStudy.of(root, kept.reading("root-$root") { rest.rows("rpc/quran_root", "p_root" to root) }.jsonArray.map { it.jsonObject })

  override suspend fun rootVerses(root: String, form: String?, translation: Translation, skip: Int): List<RootVerse> {
    val query =
      listOfNotNull(
        "p_root" to root,
        form?.let { "p_form" to it },
        "p_translation" to translation.column,
        "p_skip" to "$skip",
        "p_max_rows" to "$ROOT_PAGE",
      )
    return kept.reading("root-verses-$root-${form.orEmpty()}-${translation.column}-$skip") { rest.rows("rpc/quran_root_verses", *query.toTypedArray()) }
      .jsonArray.mapNotNull { RootVerse.from(it.jsonObject) }
  }

  override suspend fun notes(keys: Collection<VerseKey>): Map<VerseKey, VerseNote> {
    if (keys.isEmpty()) return emptyMap()
    val among = keys.distinct().joinToString(",", "in.(", ")") { "\"$it\"" }
    return VerseNote.from(rest.rows("quran_verse_notes", "select" to "verse_id,gist,related,topics", "verse_id" to among))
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
class Catalog(private val source: QuranSource, val reads: DocumentReads? = null, private val onReciters: (List<Reciter>) -> Unit = {}) {
  private val documentsState = MutableStateFlow<Load<List<BookDocument>>>(Load.Waiting)
  /** The introduction and every appendix, in the book's order, as the iOS app's `catalog.documents`. */
  val documents: StateFlow<Load<List<BookDocument>>> = documentsState

  /** Reads the documents unless they are in hand; a failed read is tried again. */
  suspend fun loadDocuments() {
    val reads = reads ?: return
    if (documentsState.value is Load.Ready) return
    documentsState.value = Load.Waiting
    documentsState.value = Load.of { reads.documents() }
  }

  fun document(key: String): BookDocument? = (documentsState.value as? Load.Ready)?.value?.firstOrNull { it.key == key }

  private val state = MutableStateFlow<Load<List<Chapter>>>(Load.Waiting)
  val chapters: StateFlow<Load<List<Chapter>>> = state

  /** Reads the suras unless they are in hand; a failed read is tried again. */
  suspend fun load() {
    if (state.value is Load.Ready) return
    state.value = Load.Waiting
    state.value = Load.of { source.chapters() }
  }

  /** The names and voices read again, after a newer copy of the Quran came. */
  suspend fun refresh() {
    runCatching { source.chapters() }.onSuccess { state.value = Load.Ready(it) }
    runCatching { source.reciters() }.onSuccess(::hold)
  }

  fun chapter(number: Int): Chapter? = (state.value as? Load.Ready)?.value?.firstOrNull { it.number == number }

  private val voices = MutableStateFlow<List<Reciter>>(emptyList())
  /** The voices published, none until read; recitation is offered only once there are some. */
  val reciters: StateFlow<List<Reciter>> = voices

  /** Reads the voices unless they are in hand; a failed read leaves none, tried again next time. */
  suspend fun loadReciters() {
    if (voices.value.isNotEmpty()) return
    hold(runCatching { source.reciters() }.getOrDefault(emptyList()))
  }

  private fun hold(read: List<Reciter>) {
    voices.value = read
    onReciters(read)
  }

  fun reciter(id: String): Reciter? = voices.value.firstOrNull { it.id == id }
}
