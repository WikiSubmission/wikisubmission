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
  private val sending = Mutex()

  suspend fun opened(rest: Tables, signedIn: Boolean, paused: suspend () -> Boolean?) {
    count(LocalDate.now(ZoneOffset.UTC).toEpochDay().toInt(), paused) { gap ->
      rest.value("count_app_open", buildJsonObject {
        put("p_platform", "android")
        put("p_gap", gap)
        put("p_signed_in", signedIn)
      }).jsonPrimitive.int
    }
  }

  internal suspend fun count(day: Int, paused: suspend () -> Boolean?, send: suspend (Int) -> Int) {
    if (!sending.tryLock()) return
    try {
      val last = (store.record(KEY) as? JsonPrimitive)?.intOrNull ?: 0
      if (day <= last || paused() != false) return
      val gap = if (last > 0) minOf(day - last, 31) else 31
      val counted = runCatching { send(gap) }.getOrNull() ?: return
      store.keep(KEY, JsonPrimitive(maxOf(day, counted)))
    } finally {
      sending.unlock()
    }
  }

  private companion object {
    const val KEY = "app_activity_day"
  }
}
