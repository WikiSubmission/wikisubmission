package org.wikisubmission.android.features.quran

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.offline.reading

/** The introduction or an appendix (`quran_documents`), as the iOS app's `BookDocument`. */
data class BookDocument(val key: String, val appendixNumber: Int?, val title: String, val preview: String?) {
  companion object {
    const val COLUMNS = "key,appendix_number,title,preview"

    fun from(row: JsonObject) =
      BookDocument(
        key = row.text("key").orEmpty(),
        appendixNumber = (row["appendix_number"] as? JsonPrimitive)?.intOrNull,
        title = row.text("title").orEmpty(),
        preview = row.text("preview"),
      )

    /** The key a document is stored under: `appendix-19`, or `introduction`. */
    fun key(appendix: Int?): String = appendix?.let { "appendix-$it" } ?: "introduction"

    /** The appendix a key names, or null for the introduction. */
    fun appendixOf(key: String): Int? = key.removePrefix("appendix-").takeIf { key.startsWith("appendix-") }?.toIntOrNull()
  }
}

/**
 * A stretch of a document's text as stored (`packages/quran/src/documents.ts`, `Run`): words with
 * their emphasis, Arabic in its own face, a raised figure; a break; or the tab that sets what
 * follows to the trailing side.
 */
data class DocRun(
  val text: String = "",
  val bold: Boolean = false,
  val italic: Boolean = false,
  val underline: Boolean = false,
  val sup: Boolean = false,
  val arabic: Boolean = false,
  val br: Boolean = false,
  val tab: Boolean = false,
) {
  /** The run as a table's cell or caption takes it, as the site's `plainCell`: no emphasis. */
  val plain: DocRun get() = copy(bold = false, italic = false, underline = false)

  companion object {
    fun from(json: JsonElement?): DocRun {
      val o = json as? JsonObject ?: return DocRun()
      fun flag(name: String) = (o[name] as? JsonPrimitive)?.booleanOrNull ?: false
      return DocRun(o.text("t").orEmpty(), flag("b"), flag("i"), flag("u"), flag("sup"), flag("ar"), flag("br"), flag("tab"))
    }

    fun runs(json: JsonElement?): List<DocRun> = (json as? JsonArray)?.map(::from).orEmpty()

    /** A word space, between an item's text and a value that runs on after it. */
    val space = DocRun(" ")

    /** The main text and what the tab sets aside. */
    fun split(runs: List<DocRun>): Pair<List<DocRun>, List<DocRun>> {
      val at = runs.indexOfFirst { it.tab }
      return if (at < 0) runs to emptyList() else runs.subList(0, at) to runs.subList(at + 1, runs.size)
    }

    fun words(runs: List<DocRun>): Int = runs.sumOf { run -> run.text.split(Regex("\\s+")).count { it.isNotEmpty() } }
  }
}

/** One block of a document (`Block` in `documents.ts`), read from `quran_document_blocks`. */
data class DocBlock(val position: Int, val kind: String, val content: JsonObject) {
  val runs: List<DocRun> get() = DocRun.runs(content["runs"])
  val level: Int get() = (content["level"] as? JsonPrimitive)?.intOrNull ?: 1

  fun flag(name: String): Boolean = (content[name] as? JsonPrimitive)?.booleanOrNull ?: false

  fun number(name: String): Double? = (content[name] as? JsonPrimitive)?.doubleOrNull

  fun text(name: String): String? = content.text(name)

  /** How it sits in the flow, as the site's `shapeOf` names it, for the room above it. */
  val shape: String
    get() =
      when (kind) {
        "paragraph" -> if (flag("caption")) "caption" else if (flag("signature")) "signature" else "paragraph"
        "heading" -> if (level == 1) "heading" else "subheading"
        else -> kind
      }

  /** The blocks a quote or a note holds. */
  val children: List<DocBlock>
    get() =
      (content["blocks"] as? JsonArray)?.mapIndexedNotNull { i, item ->
        val o = item as? JsonObject ?: return@mapIndexedNotNull null
        val kind = o.text("kind") ?: return@mapIndexedNotNull null
        DocBlock(position * 1000 + i, kind, o)
      }.orEmpty()

  /** A list's items or a table's rows and notes, each as runs. */
  fun objects(name: String): List<JsonObject> = (content[name] as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()

  fun rows(): List<List<List<DocRun>>> = (content["rows"] as? JsonArray)?.map { row -> (row as? JsonArray)?.map { cell -> DocRun.runs(cell).map { it.plain } }.orEmpty() }.orEmpty()

  fun notes(): List<List<DocRun>> = (content["notes"] as? JsonArray)?.map { DocRun.runs(it) }.orEmpty()

  /** Its words and its children's, for the time a document takes to read. */
  fun words(): Int = DocRun.words(runs) + children.sumOf { it.words() }

  companion object {
    fun from(row: JsonObject): DocBlock? {
      val position = (row["position"] as? JsonPrimitive)?.intOrNull ?: return null
      val kind = row.text("kind") ?: return null
      val content = row["content"] as? JsonObject ?: return null
      return DocBlock(position, kind, content)
    }
  }
}

/**
 * The documents' reads, as the site's `getDocument` makes them, a thousand blocks a page: from
 * the phone's copy of the `quran` pack where it is held, else the network (`PackedTables`).
 */
class DocumentReads(private val rest: Tables, private val kept: org.wikisubmission.android.offline.Kept? = null) {
  suspend fun documents(): List<BookDocument> =
    rest.rows("quran_documents", "select" to BookDocument.COLUMNS, "order" to "position")
      .map { BookDocument.from(it.jsonObject) }
      // A document with no opening words stored (the introduction) opens on its first paragraph,
      // as the site's `documents()` fills it; one that cannot be read keeps its card without words.
      .map { d ->
        if (!d.preview.isNullOrBlank()) d
        else d.copy(
          preview = runCatching { blocks(d.key) }.getOrNull().orEmpty()
            .asSequence().filter { it.kind == "paragraph" }
            .map { b -> b.runs.joinToString("") { it.text }.trim() }
            .firstOrNull { it.isNotEmpty() },
        )
      }

  suspend fun blocks(key: String): List<DocBlock> {
    val result = mutableListOf<DocBlock>()
    var from = 0
    while (true) {
      val rows =
        rest.rows(
          "quran_document_blocks",
          "select" to "position,kind,content",
          "document" to "eq.$key",
          "order" to "position",
          "limit" to "$PAGE",
          "offset" to "$from",
        )
      result += rows.mapNotNull { (it as? JsonObject)?.let(DocBlock::from) }
      if (rows.size < PAGE) break
      from += PAGE
    }
    return result
  }

  /** The printed original's PDF (`source_pdf`), which Open the PDF hands to the browser. */
  suspend fun pdf(key: String): String? =
    rest.rows("quran_documents", "select" to "source_pdf", "key" to "eq.$key", "limit" to "1")
      .firstOrNull()?.jsonObject?.text("source_pdf")?.takeIf { it.startsWith("http") }

  /**
   * The overview written ahead of a document (`quran_overviews`), which its menu's Overview opens
   * the chat on, as the iOS app's `QuranAPI.overview("document", key)`; null where there is none.
   * No pack carries it: one read before is kept and stands in with no connection (`Kept`),
   * though the chat it opens still needs one.
   */
  suspend fun overview(key: String): org.wikisubmission.android.features.search.Overview? {
    val rows =
      kept.reading("overview-document-$key") {
        rest.rows("quran_overviews", "select" to "text,sources", "kind" to "eq.document", "name" to "eq.$key", "limit" to "1")
      }
    val row = (rows as? JsonArray)?.firstOrNull()?.jsonObject ?: return null
    val text = row.text("text")?.takeIf { it.isNotEmpty() } ?: return null
    val sources = (row["sources"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonObject)?.let(org.wikisubmission.android.features.assistant.AssistantClient.Source::of) }
    return org.wikisubmission.android.features.search.Overview(text, sources, seal = null)
  }

  private companion object {
    const val PAGE = 1000
  }
}

private fun JsonObject.text(name: String): String? = (this[name] as? JsonPrimitive)?.contentOrNull
