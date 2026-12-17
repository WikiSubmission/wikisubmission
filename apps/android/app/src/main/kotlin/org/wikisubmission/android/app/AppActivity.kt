package org.wikisubmission.android.app

import java.time.LocalDate
import java.time.ZoneOffset
import kotlinx.coroutines.sync.Mutex
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.wikisubmission.android.backend.Tables

/** The last counted UTC day stays on this phone. Even signed in, use the public client. */
class AppActivity(private val store: LocalStore) {
  enum class Kind(val wire: String) {
    OPEN("open"), READING("reading"), SEARCH("search"), LISTENING("listening");

    val key get() = if (this == OPEN) "app_activity_day" else "app_activity_day_$wire"
  }

  private val sending = Kind.entries.associateWith { Mutex() }

  suspend fun report(rest: Tables, kind: Kind, signedIn: Boolean, paused: suspend () -> Boolean?) {
    count(LocalDate.now(ZoneOffset.UTC).toEpochDay().toInt(), paused, kind) { gap ->
      val function = if (kind == Kind.OPEN) "count_app_open" else "count_app_action"
      rest.value(function, buildJsonObject {
        put("p_platform", "android")
        if (kind == Kind.OPEN) put("p_gap", gap) else put("p_activity", kind.wire)
        put("p_signed_in", signedIn)
      }).jsonPrimitive.int
    }
  }

  internal suspend fun count(day: Int, paused: suspend () -> Boolean?, kind: Kind = Kind.OPEN, send: suspend (Int) -> Int) {
    val lock = sending.getValue(kind)
    if (!lock.tryLock()) return
    try {
      val last = (store.record(kind.key) as? JsonPrimitive)?.intOrNull ?: 0
      if (day <= last || paused() != false) return
      val gap = if (last > 0) minOf(day - last, 31) else 31
      val counted = runCatching { send(gap) }.getOrNull() ?: return
      store.keep(kind.key, JsonPrimitive(maxOf(day, counted)))
    } finally {
      lock.unlock()
    }
  }
}
