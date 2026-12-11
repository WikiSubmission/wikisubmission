package org.wikisubmission.android.app

import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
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
   * so a write cut short leaves the last whole file.
   */
  @Synchronized
  fun keep(key: String, value: JsonElement) {
    contents = JsonObject(contents + (key to value) + ("version" to JsonPrimitive(VERSION)))
    file.parentFile?.mkdirs()
    val beside = File(file.path + ".new")
    beside.writeText(contents.toString())
    Files.move(beside.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
  }

  /** Lets records go, as a reset does: the file is written without them. */
  @Synchronized
  fun forget(vararg keys: String) {
    contents = JsonObject(contents - keys.toSet())
    file.parentFile?.mkdirs()
    val beside = File(file.path + ".new")
    beside.writeText(contents.toString())
    Files.move(beside.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
  }

  /** The file as it stands; none yet, or one that does not read, is an empty store. */
  private fun read(): JsonObject =
    try {
      if (file.exists()) Json.parseToJsonElement(file.readText()).jsonObject else JsonObject(emptyMap())
    } catch (unreadable: Exception) {
      JsonObject(emptyMap())
    }

  companion object {
    const val VERSION = 1
  }
}
