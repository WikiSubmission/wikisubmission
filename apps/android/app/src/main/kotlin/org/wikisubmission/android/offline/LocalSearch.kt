package org.wikisubmission.android.offline

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * The Quran's word search over the phone's copy of the `quran` pack, as `search_quran` and
 * `search_quran_documents` make it on the server and the iOS app's `LocalSearch` makes it on the
 * phone: the text folded as `search_fold` folds it (lowercase, curly quotes straight, the dotted
 * and dotless i as i), every word must appear, a word in quotes as a whole word (one opening with
 * a quote begins a word of the text, one closing with a quote ends one), a verse scores 100 for
 * holding the whole phrase and 10 for each whole-word match of a word longer than a letter, and
 * the verses come the best first, then in the book's order. The documents come in reading order.
 * Its answers are the functions' rows, so the screens read them as they read the server's. A
 * table's folded text is kept after the first search, until the pack changes.
 */
class LocalSearch(private val store: ContentStore) {
  private class Line(val chapter: Int, val verse: Int, val body: String, val folded: String)

  private class Block(val document: String, val appendix: Int?, val title: String, val position: Int, val page: String?, val body: String, val folded: String)

  private var version: String? = null
  private val lines = mutableMapOf<String, List<Line>>()
  private var blocks: List<Block>? = null

  /** One set (`quran_verses`, `quran_subtitles`, `quran_footnotes`) in one language. */
  @Synchronized
  fun segment(table: String, column: String, words: List<String>, phrase: String, rows: Int): JsonArray {
    val wanted = wanted(words)
    if (wanted.isEmpty()) return JsonArray(emptyList())
    val whole = fold(phrase).replace("\"", "")
    val found =
      held(table, column).mapNotNull { line ->
        if (!wanted.all { matches(it, line.folded) }) return@mapNotNull null
        var score = if (whole.isNotEmpty() && line.folded.contains(whole)) 100 else 0
        for (word in wanted) if (word.core.length > 1) score += 10 * occurrences(word.core, line.folded, heads = true, tails = true)
        line to score
      }.sortedWith(compareByDescending<Pair<Line, Int>> { it.second }.thenBy { it.first.chapter }.thenBy { it.first.verse })
    return JsonArray(
      found.take(rows.coerceIn(1, 500)).map { (line, score) ->
        JsonObject(
          mapOf(
            "chapter_number" to JsonPrimitive(line.chapter),
            "verse_number" to JsonPrimitive(line.verse),
            "body" to JsonPrimitive(line.body),
            "score" to JsonPrimitive(score),
            "total" to JsonPrimitive(found.size),
          ),
        )
      },
    )
  }

  /** The introduction and the appendices, block by block, in reading order. */
  @Synchronized
  fun documents(words: List<String>, rows: Int): JsonArray {
    val wanted = wanted(words)
    if (wanted.isEmpty()) return JsonArray(emptyList())
    val matched = heldBlocks().filter { block -> wanted.all { matches(it, block.folded) } }
    return JsonArray(
      matched.take(rows.coerceIn(1, 500)).map { block ->
        JsonObject(
          mapOf(
            "document" to JsonPrimitive(block.document),
            "appendix_number" to (block.appendix?.let(::JsonPrimitive) ?: JsonNull),
            "title" to JsonPrimitive(block.title),
            "block" to JsonPrimitive(block.position),
            "page" to (block.page?.let(::JsonPrimitive) ?: JsonNull),
            "body" to JsonPrimitive(block.body),
            "score" to JsonPrimitive(0),
            "total" to JsonPrimitive(matched.size),
          ),
        )
      },
    )
  }

  private fun current() {
    val now = store.versions()["quran"]
    if (now != version) {
      version = now
      lines.clear()
      blocks = null
    }
  }

  private fun held(table: String, column: String): List<Line> {
    current()
    return lines.getOrPut("$table.$column") {
      store.plain("select chapter_number, verse_number, ${ContentStore.quoted(column)} from ${ContentStore.quoted(table)} order by chapter_number, verse_number")
        .mapNotNull { row ->
          val body = row[2]?.takeIf { it.isNotEmpty() } ?: return@mapNotNull null
          Line(row[0]?.toIntOrNull() ?: return@mapNotNull null, row[1]?.toIntOrNull() ?: return@mapNotNull null, body, fold(body))
        }
    }
  }

  private fun heldBlocks(): List<Block> {
    current()
    return blocks
      ?: store.plain(
        "select b.document, d.appendix_number, d.title, b.position, b.page, b.plain from quran_document_blocks b join quran_documents d on d.key = b.document where b.plain <> '' order by d.position, b.position",
      ).mapNotNull { row ->
        val body = row[5] ?: return@mapNotNull null
        Block(row[0] ?: return@mapNotNull null, row[1]?.toIntOrNull(), row[2].orEmpty(), row[3]?.toIntOrNull() ?: return@mapNotNull null, row[4], body, fold(body))
      }.also { blocks = it }
  }

  /** A word as it is looked for: folded and without its quotes, its core without the punctuation around it, and whether a quote opened it or closed it. */
  data class Wanted(val word: String, val core: String, val heads: Boolean, val tails: Boolean)

  companion object {
    /** Twelve words at most, as the server takes. */
    fun wanted(words: List<String>): List<Wanted> =
      words.take(12).mapNotNull { raw ->
        val folded = fold(raw)
        val word = folded.trim('"').takeIf { it.isNotEmpty() } ?: return@mapNotNull null
        Wanted(word, word.trim { !it.isLetterOrDigit() }, folded.startsWith('"'), folded.length > 1 && folded.endsWith('"'))
      }

    /** Whether a wanted word stands in the folded text: anywhere, or with a whole word's edge on each side a quote asked for. */
    fun matches(w: Wanted, text: String): Boolean {
      if (!w.heads && !w.tails) return text.contains(w.word)
      if (w.core.isEmpty()) return false
      return occurrences(w.core, text, w.heads, w.tails) > 0
    }

    fun fold(text: String): String =
      text.replace('‘', '\'').replace('’', '\'').replace('“', '"').replace('”', '"').replace('İ', 'i').replace('ı', 'i').lowercase()

    /** How often `core` stands in `text` beginning a word (`heads`) and ending one (`tails`), as Postgres's `\m` and `\M` mark a word. */
    fun occurrences(core: String, text: String, heads: Boolean, tails: Boolean): Int {
      fun inWord(c: Char) = c.isLetterOrDigit() || c == '_'
      var count = 0
      var at = text.indexOf(core)
      while (at >= 0) {
        val end = at + core.length
        val begins = !heads || at == 0 || !inWord(text[at - 1])
        val ends = !tails || end == text.length || !inWord(text[end])
        if (begins && ends) count++
        at = text.indexOf(core, at + 1)
      }
      return count
    }
  }
}
