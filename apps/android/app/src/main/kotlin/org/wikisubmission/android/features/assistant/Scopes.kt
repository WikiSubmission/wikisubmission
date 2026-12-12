package org.wikisubmission.android.features.assistant

import java.io.IOException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.wikisubmission.android.features.library.LibraryReads

/** What a question draws on: Everything, or one of the Library's sections (`docs/Features/search.md`). */
data class Scope(val id: String, val label: String, val note: String) {
  companion object {
    const val EVERYTHING = "everything"
  }
}

/**
 * The scopes a question may draw on, as the iOS app's `Scopes`: Everything, then the Library's
 * sections, the shelves without a parent, so a section added on the dashboard is a scope at once.
 * Read once a launch; Everything alone until then, and where the read fails.
 */
class Scopes(private val library: LibraryReads, everything: String) {
  private val state = MutableStateFlow(listOf(Scope(Scope.EVERYTHING, everything, "")))
  val all: StateFlow<List<Scope>> = state

  suspend fun load() {
    if (state.value.size > 1) return
    val sections =
      try {
        library.sections(listed = false)
      } catch (failed: IOException) {
        return
      }
    state.value = state.value.take(1) + sections.map { Scope(it.shelf.slug, it.shelf.title, it.shelf.description) }
  }

  fun label(id: String): String = state.value.firstOrNull { it.id == id }?.label ?: state.value.first().label
}
