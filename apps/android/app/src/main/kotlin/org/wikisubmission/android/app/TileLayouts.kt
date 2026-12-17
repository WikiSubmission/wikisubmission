package org.wikisubmission.android.app

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive

/** How a screen shows its set, as the iOS app's `TileLayout` and the site's views: tiles, or rows. */
enum class TileLayout(val id: String) {
  Grid("grid"),
  List("list"),
}

/**
 * How one screen shows its set, kept on the phone under `key` as the iOS app keeps it: every topic
 * (`topics_view`), the places on Communities (`communities_view`). Tiles until rows are chosen.
 */
class TileLayouts(private val store: LocalStore, private val key: String) {
  private val state = MutableStateFlow(read())
  val layout: StateFlow<TileLayout> = state

  fun set(layout: TileLayout) {
    store.keep(key, JsonPrimitive(layout.id))
    state.value = layout
  }

  /** Tiles, as on a fresh install. */
  fun reset() {
    store.forget(key)
    state.value = TileLayout.Grid
  }

  private fun read(): TileLayout {
    val id = runCatching { store.record(key)?.jsonPrimitive?.contentOrNull }.getOrNull()
    return TileLayout.entries.firstOrNull { it.id == id } ?: TileLayout.Grid
  }
}
