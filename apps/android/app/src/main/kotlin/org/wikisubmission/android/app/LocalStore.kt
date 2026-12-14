package org.wikisubmission.android.app

import android.util.Log
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject

/**
 * What the device keeps, each record in the shape the backend keeps for an account, so signing in
 * carries it across unchanged: versioned JSON in one file, as the iOS app's `local.json`. A record
 * is a key in it, read and written whole by the feature that owns it; a key this build does not
 * know is kept as it stands.
 */
class LocalStore(private val file: File) {
  private var contents: JsonObject = read()

  /** A record as kept, or null where there is none. */
  @Synchronized
  fun record(key: String): JsonElement? = contents[key]

  /**
   * Keeps a record. The file is small and written before this returns, so what a reader kept is
   * on the device whatever ends the app next; it is written beside itself and moved into place,
   * so a write cut short leaves the last whole file. False when the file could not be written (no
   * space, a refused move): the record still holds for this launch, and the next write that
   * succeeds carries it.
   */
  @Synchronized
  fun keep(key: String, value: JsonElement): Boolean = write(JsonObject(contents + (key to value)))

  /** Lets records go, as a reset does: the file is written without them. False as for `keep`. */
  @Synchronized
  fun forget(vararg keys: String): Boolean = write(JsonObject(contents - keys.toSet()))

  /**
   * The new contents, in memory and then on disk. The version kept is the newest that wrote the
   * file, so a build older than the file's does not mark it as its own.
   */
  private fun write(next: JsonObject): Boolean {
    val version = maxOf(VERSION, (next["version"] as? JsonPrimitive)?.intOrNull ?: 0)
    contents = JsonObject(next + ("version" to JsonPrimitive(version)))
    return try {
      file.parentFile?.mkdirs()
      val beside = File(file.path + ".new")
      beside.writeText(contents.toString())
      Files.move(beside.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
      true
    } catch (failed: Exception) {
      Log.w("LocalStore", "${file.name} was not written: ${failed.message}")
      false
    }
  }

  /**
   * The file as it stands; none yet is an empty store. One that is there but does not read (cut
   * short, damaged, not JSON) is moved aside as `<name>.unreadable` rather than read as empty,
   * since the next write would replace it and lose whatever could still be recovered from it.
   */
  private fun read(): JsonObject {
    if (!file.exists()) return JsonObject(emptyMap())
    return try {
      Json.parseToJsonElement(file.readText()).jsonObject
    } catch (unreadable: Exception) {
      val aside = File(file.path + ".unreadable")
      runCatching { Files.move(file.toPath(), aside.toPath(), StandardCopyOption.REPLACE_EXISTING) }
        .onFailure { Log.w("LocalStore", "${file.name} did not read and could not be set aside: ${it.message}") }
      Log.w("LocalStore", "${file.name} did not read; kept as ${aside.name}")
      JsonObject(emptyMap())
    }
  }

  companion object {
    const val VERSION = 1
  }
}
