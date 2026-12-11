package org.wikisubmission.android.offline

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.intOrNull

/**
 * Reads a pack as it is sent (`packLines` in `_shared/contract/packs.ts`) and holds it to the
 * contract before a row of it is kept, as the iOS app's `PackReader`: the header first, of this
 * app's format and naming the pack and the version the manifest named; each table one the pack
 * carries, once, its columns each named once; each row exactly as wide as its columns; then the
 * end, whose count for each table is the rows read and whose tables are every one the pack
 * carries, and nothing after it. A line longer than `MAX_LINE` or a pack longer than `MAX_BYTES`
 * is refused. It touches no database, so the checks are tested on their own.
 */
class PackReader(private val id: String, private val version: String) {
  sealed interface Event {
    data class Table(val name: String, val columns: List<String>) : Event

    data class Row(val cells: JsonArray) : Event
  }

  class Refused(message: String) : Exception(message)

  private val expected = Packs.TABLES[id] ?: throw Refused("pack $id: not a pack this app takes")
  private var header = false
  private var ended = false
  private val seen = mutableSetOf<String>()
  private var table: String? = null
  private var width = 0
  private val counts = mutableMapOf<String, Int>()
  private var read = 0L

  /** One line, without its newline. */
  fun line(text: String, take: (Event) -> Unit) {
    read += text.length + 1
    if (read > MAX_BYTES) throw fail("longer than $MAX_BYTES bytes")
    if (text.length > MAX_LINE) throw fail("a line longer than $MAX_LINE bytes")
    if (text.isBlank()) return
    if (ended) throw fail("a line after its end")
    val parsed: JsonElement = runCatching { Json.parseToJsonElement(text) }.getOrElse { throw fail("a line that is not JSON") }
    if (parsed is JsonArray) {
      val at = table
      if (!header || at == null) throw fail("a row before its table")
      if (parsed.size != width) throw fail("a row of $at ${parsed.size} wide, not $width")
      counts[at] = (counts[at] ?: 0) + 1
      take(Event.Row(parsed))
      return
    }
    val obj = parsed as? JsonObject ?: throw fail("a line that is neither a row nor a heading")
    if (!header) {
      if (obj.int("format") != Packs.FORMAT || obj.text("id") != id) throw fail("a header this app does not read")
      if (obj.text("version") != version) throw fail("not the version the manifest named")
      header = true
      return
    }
    if ((obj["end"] as? JsonPrimitive)?.booleanOrNull == true) {
      val sent = obj["tables"] as? JsonObject ?: throw fail("an end without its counts")
      if (sent.keys != expected || seen != expected) throw fail("not every table it carries")
      for (name in expected) {
        val said = (sent[name] as? JsonPrimitive)?.intOrNull
        if (said != (counts[name] ?: 0)) throw fail("$name sent ${counts[name] ?: 0} rows of $said")
      }
      ended = true
      return
    }
    val name = obj.text("table") ?: throw fail("a table line without its name or columns")
    val named = (obj["columns"] as? JsonArray)?.map { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content ?: throw fail("a column that is not a name") }
      ?: throw fail("a table line without its name or columns")
    if (name !in expected) throw fail("a table it does not carry, $name")
    if (!seen.add(name)) throw fail("$name twice")
    if (named.toSet().size != named.size) throw fail("a column of $name named twice")
    table = name
    width = named.size
    take(Event.Table(name, named))
  }

  /** The pack read through: it must have begun and ended. */
  fun finish() {
    if (!header) throw fail("empty")
    if (!ended) throw fail("it stops before its end")
  }

  private fun fail(what: String) = Refused("pack $id: $what")

  private fun JsonObject.text(name: String) = (this[name] as? JsonPrimitive)?.takeIf { it.isString }?.content

  private fun JsonObject.int(name: String) = (this[name] as? JsonPrimitive)?.takeIf { !it.isString }?.intOrNull

  companion object {
    /** The longest line read: a row of the Library's text runs to tens of kilobytes. */
    const val MAX_LINE = 8 shl 20

    /** The most a pack is read to, undone from its gzip: the Quran is under 100 MB. */
    const val MAX_BYTES = 200L shl 20
  }
}

