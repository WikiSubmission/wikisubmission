package org.wikisubmission.android.features.quran

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.app.LocalStore

/**
 * The suras read lately, the latest first, each at the verse it was left on, as the iOS app's
 * `RecentReads` keeps them: one place a sura, eight at most. They head the list the reader's
 * title opens. Kept on the phone alone, as on iOS.
 */
class RecentReads(private val store: LocalStore) {
  private val state = MutableStateFlow(read())
  val all: StateFlow<List<VerseKey>> = state

  /** The sura of `place` to the head of the list, at that verse. */
  fun add(place: VerseKey) {
    val list = (listOf(place) + state.value.filter { it.chapter != place.chapter }).take(MOST)
    if (list == state.value) return
    store.keep(KEY, JsonArray(list.map { JsonPrimitive(it.toString()) }))
    state.value = list
  }

  /** None, as on a fresh install. */
  fun reset() {
    store.forget(KEY)
    state.value = emptyList()
  }

  private fun read(): List<VerseKey> =
    (store.record(KEY) as? JsonArray).orEmpty().mapNotNull { element ->
      runCatching { element.jsonPrimitive.contentOrNull }.getOrNull()?.let(VerseKey::parse)
    }

  companion object {
    const val KEY = "recent_reads"
    const val MOST = 8
  }
}
