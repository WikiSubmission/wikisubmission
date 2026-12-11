package org.wikisubmission.android.features.onboarding

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import org.wikisubmission.android.app.LocalStore

/**
 * Whether the first launch's onboarding has been gone through, as the iOS app's `ws.onboarded`:
 * until it has, the gate stands over the rooms. Reset clears it, as the iOS app's `Preferences.reset`
 * does, so a reset app opens on the welcome as a fresh install does.
 */
class Onboarding(private val store: LocalStore) {
  private val state = MutableStateFlow((store.record(KEY) as? JsonPrimitive)?.booleanOrNull ?: false)
  val done: StateFlow<Boolean> = state

  fun finish() {
    state.value = true
    store.keep(KEY, JsonPrimitive(true))
  }

  /** As on a fresh install: the welcome stands again. */
  fun reset() {
    store.forget(KEY)
    state.value = false
  }

  private companion object {
    const val KEY = "onboarded"
  }
}
