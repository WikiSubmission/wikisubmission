package org.wikisubmission.android.features.search

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.app.LocalStore

/**
 * The searches made lately on this phone, the latest first, each once, eight at most, as the iOS
 * app kept them before its History: they stand under the idle field. Kept on the phone alone.
 */
class RecentSearches(private val store: LocalStore) {
  private val state = MutableStateFlow(read())
  val all: StateFlow<List<String>> = state

  fun add(query: String) {
    val q = query.trim()
    if (q.isEmpty()) return
    keep((listOf(q) + state.value.filter { !it.equals(q, ignoreCase = true) }).take(MOST))
  }

  fun remove(query: String) = keep(state.value.filter { it != query })

  fun clear() = keep(emptyList())

  /** None, as on a fresh install. */
  fun reset() {
    store.forget(KEY)
    state.value = emptyList()
  }

  private fun keep(list: List<String>) {
    if (list == state.value) return
    store.keep(KEY, JsonArray(list.map(::JsonPrimitive)))
    state.value = list
  }

  private fun read(): List<String> =
    (store.record(KEY) as? JsonArray).orEmpty().mapNotNull { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }

  companion object {
    const val KEY = "recent_searches"
    const val MOST = 8
  }
}
