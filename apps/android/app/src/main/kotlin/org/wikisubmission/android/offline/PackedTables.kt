package org.wikisubmission.android.offline

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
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
 * column's `eq.`, `in.(...)`, `and=(...)`, `order`, `limit`, `offset`) made into SQL, so a screen
 * and its decoding are the same either way. `quran_chapter_words` and the Quran's word search are
 * worked out here as the server's functions work them out (`LocalSearch`).
 */
class PackedTables(
  private val store: ContentStore,
  private val packs: Packs,
  private val network: Tables,
) : Tables {
  private val search = LocalSearch(store)

  override suspend fun rows(table: String, vararg query: Pair<String, String>): JsonArray =
    local {
      when {
        table == "rpc/quran_chapter_words" -> words(query.toMap())
        table in QURAN -> select(table, query.toList())
        else -> null
      }
    } ?: network.rows(table, *query)

  override suspend fun call(function: String, arguments: JsonObject): JsonArray =
    local {
      fun text(name: String) = (arguments[name] as? JsonPrimitive)?.contentOrNull.orEmpty()
      val words = (arguments["p_words"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.orEmpty()
      val rows = (arguments["p_max_rows"] as? JsonPrimitive)?.intOrNull ?: 50
      when (function) {
        "search_quran" -> search.segment(SEGMENTS[text("p_segment")] ?: return@local null, text("p_translation"), words, text("p_phrase"), rows)
        "search_quran_documents" -> search.documents(words, rows)
        else -> null
      }
    } ?: network.call(function, arguments)

  /** The store's answer where the `quran` pack is held, else null so the network answers. */
  private suspend fun local(read: () -> JsonArray?): JsonArray? {
    return withContext(Dispatchers.IO) { if (packs.holds("quran")) runCatching(read).getOrNull() else null }
  }

  /** A PostgREST read of one table as SQL. A part this does not know sends it to the network. */
  private fun select(table: String, query: List<Pair<String, String>>): JsonArray? {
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
    var limit = ""
    for ((name, value) in query) {
      when (name) {
        "select" -> {
          if (!value.split(',').all { NAME.matches(it) }) return null
          columns = value.split(',').joinToString(", ", transform = ContentStore::quoted)
        }
        "order" -> {
          val parts = value.split(',').map { it.split('.') }
          if (!parts.all { NAME.matches(it[0]) }) return null
          order = " order by " + parts.joinToString(", ") { bits -> ContentStore.quoted(bits[0]) + if (bits.getOrNull(1) == "desc") " desc" else "" }
        }
        "limit" -> limit += " limit ${value.toIntOrNull() ?: return null}"
        "offset" -> limit += " offset ${value.toIntOrNull() ?: return null}"
        "and" -> {
          for (part in value.removePrefix("(").removeSuffix(")").split(',')) {
            val (column, op, operand) = part.split('.', limit = 3).takeIf { it.size == 3 } ?: return null
            filters += condition(column, op, operand, ::literal) ?: return null
          }
        }
        else -> {
          val (op, operand) = value.split('.', limit = 2).takeIf { it.size == 2 } ?: return null
          filters += condition(name, op, operand, ::literal) ?: return null
        }
      }
    }
    if (limit.contains("offset") && !limit.contains("limit")) limit = " limit -1$limit"
    val where = if (filters.isEmpty()) "" else " where " + filters.joinToString(" and ")
    return store.rows(table, "select $columns from ${ContentStore.quoted(table)}$where$order$limit", arguments)
  }

  private fun condition(column: String, op: String, operand: String, literal: (String) -> String): String? {
    if (!NAME.matches(column)) return null
    val quoted = ContentStore.quoted(column)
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
      else -> null
    }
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
    private val QURAN = Packs.TABLES.getValue("quran")
    private val NAME = Regex("^[a-z_][a-z0-9_]*$")
    private val NUMBER = Regex("^-?[0-9]+$")

    /** The search's sets, as `search_quran` names them, and the table each reads. */
    private val SEGMENTS = mapOf("verses" to "quran_verses", "subtitles" to "quran_subtitles", "footnotes" to "quran_footnotes")
  }
}

