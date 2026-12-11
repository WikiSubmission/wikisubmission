package org.wikisubmission.android.offline

import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import java.io.BufferedReader
import java.io.File
import java.time.Instant
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

/**
 * The phone's copy of the content the packs carry (`docs/Features/offline.md`), as the iOS app's
 * `ContentDatabase`: one SQLite file in `no_backup`, since it is the server's and comes down again
 * at will, the packs' tables under their own names with no type declared on a column. A column
 * whose values are true or false, or a JSON array or object, is noted at import (`pack_columns`),
 * so a read gives back what the server sent. WAL lets a pack come in while the screens read, and
 * a swap is one transaction a read sees whole or not at all.
 */
class ContentStore(file: File) {
  private val db: SQLiteDatabase =
    file.parentFile?.mkdirs().let {
      SQLiteDatabase.openOrCreateDatabase(file, null).apply {
        enableWriteAheadLogging()
        execSQL("create table if not exists packs (id text primary key, version text not null, imported_at text not null)")
        execSQL("create table if not exists pack_columns (table_name text not null, column_name text not null, kind text not null, primary key (table_name, column_name))")
      }
    }

  /** Each table's columns that hold true or false, or JSON, read once a table is asked for. */
  private val kinds = mutableMapOf<String, Map<String, Kind>>()

  enum class Kind { Bool, Json }

  /** The version of each pack held. */
  fun versions(): Map<String, String> =
    db.rawQuery("select id, version from packs", null).use { cursor ->
      buildMap { while (cursor.moveToNext()) put(cursor.getString(0), cursor.getString(1)) }
    }

  /**
   * Rows as the server's JSON gives them, by column name: a true or false column as a Boolean, a
   * JSON column as its value. `table` names whose columns' kinds apply. Numbers are written into
   * `sql` by the caller, since a column with no type compares a bound text with no conversion.
   */
  fun rows(table: String, sql: String, arguments: List<String> = emptyList()): JsonArray {
    val known = kinds(table)
    return db.rawQuery(sql, arguments.toTypedArray()).use { cursor ->
      val names = cursor.columnNames
      JsonArray(
        buildList {
          while (cursor.moveToNext()) add(JsonObject(names.indices.associate { names[it] to cursor.json(it, known[names[it]]) }))
        },
      )
    }
  }

  /** Rows of plain values, for the search's own reads. */
  fun plain(sql: String): List<List<String?>> =
    db.rawQuery(sql, null).use { cursor ->
      buildList { while (cursor.moveToNext()) add((0 until cursor.columnCount).map { if (cursor.isNull(it)) null else cursor.getString(it) }) }
    }

  private fun kinds(table: String): Map<String, Kind> =
    synchronized(kinds) {
      kinds.getOrPut(table) {
        db.rawQuery("select column_name, kind from pack_columns where table_name = ?", arrayOf(table)).use { cursor ->
          buildMap { while (cursor.moveToNext()) Kind.entries.firstOrNull { it.name.lowercase() == cursor.getString(1) }?.let { put(cursor.getString(0), it) } }
        }
      }
    }

  private fun Cursor.json(index: Int, kind: Kind?): JsonElement =
    when (getType(index)) {
      Cursor.FIELD_TYPE_NULL -> JsonNull
      Cursor.FIELD_TYPE_INTEGER -> if (kind == Kind.Bool) JsonPrimitive(getLong(index) != 0L) else JsonPrimitive(getLong(index))
      Cursor.FIELD_TYPE_FLOAT -> JsonPrimitive(getDouble(index))
      else -> getString(index).let { if (kind == Kind.Json) runCatching { Json.parseToJsonElement(it) }.getOrDefault(JsonNull) else JsonPrimitive(it) }
    }

  /**
   * Imports a pack as it is sent, as `PackReader` reads and checks it: each table goes into a new
   * copy (`<table>__new`) and replaces the old one, the columns' kinds and the version noted, all
   * in one transaction, so a read sees the pack before or after and never half of it. A pack the
   * reader refuses, or one that stops short of its end, is rolled back and the version held stays.
   */
  fun importPack(lines: BufferedReader, id: String, version: String) {
    val reader = PackReader(id, version)
    val tables = mutableListOf<Pair<String, List<String>>>()
    val noted = mutableMapOf<String, MutableMap<String, Kind>>()
    var insert: android.database.sqlite.SQLiteStatement? = null
    var table: String? = null
    db.beginTransaction()
    try {
      while (true) {
        val text = lines.readLine() ?: break
        reader.line(text) { event ->
          when (event) {
            is PackReader.Event.Table -> {
              insert?.close()
              table = event.name
              tables += event.name to event.columns
              val fresh = quoted(event.name + "__new")
              db.execSQL("drop table if exists $fresh")
              // A table with no rows is sent with no columns; it stands empty, so a read of it fails and asks the network.
              db.execSQL("create table $fresh (${if (event.columns.isEmpty()) quoted("_empty") else event.columns.joinToString(", ", transform = ::quoted)})")
              insert = if (event.columns.isEmpty()) null else db.compileStatement("insert into $fresh values (${event.columns.joinToString(", ") { "?" }})")
            }
            is PackReader.Event.Row -> {
              val statement = insert ?: return@line
              val columns = tables.last().second
              statement.clearBindings()
              event.cells.forEachIndexed { index, cell ->
                val at = index + 1
                when {
                  cell is JsonNull -> statement.bindNull(at)
                  cell is JsonPrimitive && cell.isString -> statement.bindString(at, cell.content)
                  cell is JsonPrimitive && cell.booleanOrNull != null -> {
                    statement.bindLong(at, if (cell.booleanOrNull == true) 1 else 0)
                    noted.getOrPut(table!!) { mutableMapOf() }[columns[index]] = Kind.Bool
                  }
                  cell is JsonPrimitive -> cell.content.let { number -> number.toLongOrNull()?.let { statement.bindLong(at, it) } ?: statement.bindDouble(at, number.toDouble()) }
                  else -> {
                    statement.bindString(at, cell.toString())
                    noted.getOrPut(table!!) { mutableMapOf() }[columns[index]] = Kind.Json
                  }
                }
              }
              statement.executeInsert()
            }
          }
        }
      }
      reader.finish()
      insert?.close()
      for ((name, columns) in tables) {
        db.execSQL("drop table if exists ${quoted(name)}")
        db.execSQL("alter table ${quoted(name + "__new")} rename to ${quoted(name)}")
        for (index in INDEXES[name].orEmpty()) {
          if (columns.containsAll(index)) db.execSQL("create index ${quoted("${name}__${index.joinToString("_")}")} on ${quoted(name)} (${index.joinToString(", ", transform = ::quoted)})")
        }
        db.execSQL("delete from pack_columns where table_name = ?", arrayOf(name))
      }
      for ((name, columns) in noted) {
        for ((column, kind) in columns) db.execSQL("insert into pack_columns (table_name, column_name, kind) values (?, ?, ?)", arrayOf(name, column, kind.name.lowercase()))
      }
      db.execSQL("insert or replace into packs (id, version, imported_at) values (?, ?, ?)", arrayOf(id, version, Instant.now().toString()))
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
      synchronized(kinds) { kinds.clear() }
    }
  }

  companion object {
    /** A name quoted for SQL. */
    fun quoted(name: String) = "\"${name.replace("\"", "\"\"")}\""

    /** Indexes for the reads the screens make, made after a pack's tables are swapped in, as on iOS. */
    private val INDEXES =
      mapOf(
        "quran_verses" to listOf(listOf("chapter_number", "verse_number"), listOf("verse_id")),
        "quran_words" to listOf(listOf("chapter_number", "verse_number")),
        "quran_footnotes" to listOf(listOf("chapter_number", "verse_number")),
        "quran_subtitles" to listOf(listOf("chapter_number", "verse_number")),
        "quran_verse_notes" to listOf(listOf("verse_id")),
        "quran_document_blocks" to listOf(listOf("document", "position")),
        "library_catalog" to listOf(listOf("shelf_id"), listOf("slug")),
        "library_resources" to listOf(listOf("work_id")),
        "library_work_topics" to listOf(listOf("work_id")),
        "library_text_parts" to listOf(listOf("work_id", "position")),
      )

    fun at(context: Context) = ContentStore(File(context.noBackupFilesDir, "content.sqlite"))
  }
}
