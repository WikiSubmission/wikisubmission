package org.wikisubmission.android.offline

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import org.wikisubmission.android.backend.Tables

/**
 * The tables as the screens read them, answered from the phone's copy of a pack where it is
 * held and from the network where it is not (a first launch before the sync) or the read fails, as
 * the iOS app's `ContentDatabase.read` answers. The reads are PostgREST's own (`select`, a
 * column's `eq.`, `in.(...)`, `and=(...)`, `or=(...)`, `ilike`, `is`, `not`, `order` with its
 * nulls, `limit`, `offset`) made into SQL, so a screen and its decoding are the same either way.
 * `quran_chapter_words`, the Quran's word search, a work's topics and the Library's counts are
 * worked out here as the server works them out (`LocalSearch`). The Library's packs hold what
 * anyone may see, so a member signed in (`signedIn`) asks the network first and the store only
 * when it fails, as on iOS.
 */
class PackedTables(
  private val store: ContentStore,
  private val packs: Packs,
  private val network: Tables,
  private val signedIn: () -> Boolean = { false },
) : Tables {
  private val search = LocalSearch(store)

  override suspend fun rows(table: String, vararg query: Pair<String, String>): JsonArray {
    val pack = if (table == "rpc/quran_chapter_words") "quran" else PACK_OF[table] ?: return network.rows(table, *query)
    return answer(pack, { network.rows(table, *query) }) {
      when {
        table == "rpc/quran_chapter_words" -> words(query.toMap())
        table == "library_work_topics" && query.any { it.first == "select" && it.second.startsWith("library_topics(") } -> topics(query.toList())
        else -> select(table, query.toList())
      }
    }
  }

  /** A function's one value is never packed: the network answers it. */
  override suspend fun value(function: String, arguments: JsonObject): JsonElement = network.value(function, arguments)

  override suspend fun call(function: String, arguments: JsonObject): JsonArray {
    if (function == "library_counts") {
      // The pack holds the counts with nothing searched, the one way the screens ask.
      val searched = (arguments["p_query"] as? JsonPrimitive)?.contentOrNull.orEmpty().isNotEmpty()
      if (searched) return network.call(function, arguments)
      return answer("library", { network.call(function, arguments) }) { store.rows("library_counts", "select shelf_id, total from library_counts") }
    }
    if (function == "library_topic_counts") {
      // Every column the pack holds, so a pack from before `passages` still reads.
      return answer("library", { network.call(function, arguments) }) { store.rows("library_topic_counts", "select * from library_topic_counts") }
    }
    return local("quran") {
      fun text(name: String) = (arguments[name] as? JsonPrimitive)?.contentOrNull.orEmpty()
      val words = (arguments["p_words"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.orEmpty()
      val rows = (arguments["p_max_rows"] as? JsonPrimitive)?.intOrNull ?: 50
      when (function) {
        "search_quran" -> search.segment(SEGMENTS[text("p_segment")] ?: return@local null, text("p_translation"), words, text("p_phrase"), rows)
        "search_quran_documents" -> search.documents(words, rows)
        else -> null
      }
    } ?: network.call(function, arguments)
  }

  /**
   * The store's answer and the network's in the order the pack asks: the store first, or for a
   * member signed in reading the Library, the network first and the store where it fails.
   */
  private suspend fun answer(pack: String, remote: suspend () -> JsonArray, read: () -> JsonArray?): JsonArray {
    if (pack == "quran" || !signedIn()) return local(pack, read) ?: remote()
    return try {
      remote()
    } catch (failed: CancellationException) {
      throw failed
    } catch (failed: Exception) {
      local(pack, read) ?: throw failed
    }
  }

  /** The store's answer where `pack` is held, else null so the network answers. */
  private suspend fun local(pack: String, read: () -> JsonArray?): JsonArray? {
    return withContext(Dispatchers.IO) { if (packs.holds(pack)) runCatching(read).getOrNull() else null }
  }

  /** A work's topics as PostgREST embeds them, `{"library_topics": {slug, title}}`, from the two tables. */
  private fun topics(query: List<Pair<String, String>>): JsonArray? {
    val work = query.firstOrNull { it.first == "work_id" }?.second?.removePrefix("eq.") ?: return null
    val rows =
      store.rows(
        "library_topics",
        "select t.slug as slug, t.title as title from library_work_topics w join library_topics t on t.id = w.topic_id where w.work_id = ? order by t.title",
        listOf(work),
      )
    return JsonArray(rows.map { JsonObject(mapOf("library_topics" to it)) })
  }

  /** A PostgREST read of one table, from the store. A part  does not know sends it to the network. */
  private fun select(table: String, query: List<Pair<String, String>>): JsonArray? {
    val (sql, arguments) = statement(table, query) ?: return null
    return store.rows(table, sql, arguments)
  }

  /**
   * A sura's words, one row a verse, as `quran_chapter_words` gathers them: a root without its
   * dash or blank, and its first two senses, at most 80 letters, as the glance. The count of each
   * root's words over the book is left out, as on iOS, since nothing on Android reads it.
   */
  private fun words(arguments: Map<String, String>): JsonArray? {
    val chapter = arguments["p_chapter"]?.toIntOrNull() ?: return null
    val verse = arguments["p_only_verse"]?.toIntOrNull()
    val rows =
      store.plain(
        "select verse_number, arabic, transliterated, english, root_word, meanings from quran_words where chapter_number = $chapter" +
          (if (verse != null) " and verse_number = $verse" else "") + " order by verse_number, word_index",
      )
    if (rows.isEmpty()) return null
    return JsonArray(
      rows.groupBy { it[0]?.toIntOrNull() ?: -1 }.map { (number, list) ->
        fun of(values: List<String?>) = JsonArray(values.map { it?.let(::JsonPrimitive) ?: JsonNull })
        JsonObject(
          mapOf(
            "verse_number" to JsonPrimitive(number),
            "arabic" to of(list.map { it[1] }),
            "transliterated" to of(list.map { it[2] }),
            "glosses" to of(list.map { it[3] }),
            "roots" to of(list.map { row -> row[4]?.trim()?.takeIf { it.isNotEmpty() && it != "-" } }),
            "root_gists" to of(list.map { row -> row[5].orEmpty().split(';').take(2).joinToString(";").trim().take(80).ifEmpty { null } }),
          ),
        )
      },
    )
  }

  companion object {
    /** A PostgREST read of one table as SQL and its bound values; null for a part this does not know. */
    fun statement(table: String, query: List<Pair<String, String>>): Pair<String, List<String>>? {
      val arguments = mutableListOf<String>()
      fun literal(value: String): String =
        when {
          value == "true" -> "1"
          value == "false" -> "0"
          NUMBER.matches(value) -> value
          else -> {
            arguments += value
            "?"
          }
        }
      var columns = "*"
      val filters = mutableListOf<String>()
      var order = ""
      var limit: Int? = null
      var offset: Int? = null
      for ((name, value) in query) {
        when (name) {
          "select" -> {
            if (!value.split(',').all { NAME.matches(it) }) return null
            columns = value.split(',').joinToString(", ", transform = ContentStore::quoted)
          }
          "order" -> {
            val parts = value.split(',').map { it.split('.') }
            if (!parts.all { NAME.matches(it[0]) }) return null
            order =
              " order by " +
                parts.joinToString(", ") { bits ->
                  val column = ContentStore.quoted(bits[0])
                  // SQLite puts nulls first going up and last going down; asked, they go where asked.
                  val nulls = when { "nullslast" in bits -> "$column is null, "; "nullsfirst" in bits -> "$column is not null, "; else -> "" }
                  nulls + column + if ("desc" in bits) " desc" else ""
                }
          }
          "limit" -> limit = value.toIntOrNull() ?: return null
          "offset" -> offset = value.toIntOrNull() ?: return null
          "and" -> filters += group(value, " and ", ::literal) ?: return null
          "or" -> filters += group(value, " or ", ::literal) ?: return null
          else -> {
            val (op, operand) = value.split('.', limit = 2).takeIf { it.size == 2 } ?: return null
            filters += condition(name, op, operand, ::literal) ?: return null
          }
        }
      }
      // SQLite takes the limit before the offset, and an offset only after a limit.
      val paging = if (limit == null && offset == null) "" else " limit ${limit ?: -1}" + (offset?.let { " offset $it" } ?: "")
      val where = if (filters.isEmpty()) "" else " where " + filters.joinToString(" and ")
      return "select $columns from ${ContentStore.quoted(table)}$where$order$paging" to arguments
    }

    /** A parenthesized list of conditions joined by `joint`, each a column's or a nested `or(...)`/`and(...)`. */
    private fun group(value: String, joint: String, literal: (String) -> String): String? {
      val parts = topLevel(value.removePrefix("(").removeSuffix(")"))
      val conditions =
        parts.map { part ->
          when {
            part.startsWith("or(") -> group(part.removePrefix("or"), " or ", literal)
            part.startsWith("and(") -> group(part.removePrefix("and"), " and ", literal)
            else -> part.split('.', limit = 3).takeIf { it.size == 3 }?.let { (column, op, operand) -> condition(column, op, operand, literal) }
          } ?: return null
        }
      return "(" + conditions.joinToString(joint) + ")"
    }

    /** `value` split at its commas outside parentheses. */
    private fun topLevel(value: String): List<String> {
      val parts = mutableListOf<String>()
      var depth = 0
      var start = 0
      value.forEachIndexed { index, char ->
        when (char) {
          '(' -> depth++
          ')' -> depth--
          ',' -> if (depth == 0) {
            parts += value.substring(start, index)
            start = index + 1
          }
        }
      }
      parts += value.substring(start)
      return parts
    }

    private fun condition(column: String, op: String, operand: String, literal: (String) -> String): String? {
      val quoted = column(column) ?: return null
      return when (op) {
        "eq" -> "$quoted = ${literal(operand)}"
        "gte" -> "$quoted >= ${literal(operand)}"
        "lte" -> "$quoted <= ${literal(operand)}"
        "gt" -> "$quoted > ${literal(operand)}"
        "lt" -> "$quoted < ${literal(operand)}"
        "in" -> {
          val items = operand.removePrefix("(").removeSuffix(")").split(',').map { it.trim().removeSurrounding("\"") }
          "$quoted in (${items.joinToString(", ") { literal(it) }})"
        }
        // PostgREST's `*` is SQL's `%`; SQLite's `like` ignores case as `ilike` does, for the letters it folds.
        "ilike" -> "$quoted like ${literal(operand.replace('*', '%'))}"
        "is" ->
          when (operand) {
            "null" -> "$quoted is null"
            "true" -> "$quoted = 1"
            "false" -> "$quoted = 0"
            else -> null
          }
        "not" -> operand.split('.', limit = 2).takeIf { it.size == 2 }?.let { (inner, rest) -> condition(column, inner, rest, literal) }?.let { "not ($it)" }
        else -> null
      }
    }

    /** A column for SQL: its name quoted, or a JSON column's key (`meta->outline`) read from its text. */
    private fun column(name: String): String? {
      if (NAME.matches(name)) return ContentStore.quoted(name)
      val (column, key) = name.split("->>", "->", limit = 2).takeIf { it.size == 2 } ?: return null
      if (!NAME.matches(column) || !NAME.matches(key)) return null
      return "json_extract(${ContentStore.quoted(column)}, '$.$key')"
    }

    /** The pack each table comes in. */
    private val PACK_OF: Map<String, String> = Packs.TABLES.flatMap { (pack, tables) -> tables.map { it to pack } }.toMap()
    private val NAME = Regex("^[a-z_][a-z0-9_]*$")
    private val NUMBER = Regex("^-?[0-9]+$")

    /** The search's sets, as `search_quran` names them, and the table each reads. */
    private val SEGMENTS = mapOf("verses" to "quran_verses", "subtitles" to "quran_subtitles", "footnotes" to "quran_footnotes")
  }
}

