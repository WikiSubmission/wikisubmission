package org.wikisubmission.android.features.onboarding

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import org.wikisubmission.android.app.LocalStore

/**
 * Whether the first launch's onboarding has been gone through, as the iOS app's `ws.onboarded`:
 * until it has, the gate stands over the rooms. Reset leaves it, as on iOS, so a reset app opens
 * on its rooms, not on the welcome again.
 */
class Onboarding(private val store: LocalStore) {
  private val state = MutableStateFlow((store.record(KEY) as? JsonPrimitive)?.booleanOrNull ?: false)
  val done: StateFlow<Boolean> = state

  fun finish() {
    state.value = true
    store.keep(KEY, JsonPrimitive(true))
  }

  private companion object {
    const val KEY = "onboarded"
  }
}
