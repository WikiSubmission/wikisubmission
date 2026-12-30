package org.wikisubmission.android.backend

import java.io.IOException
import kotlinx.coroutines.CancellationException

/** A read on its way, in hand, or failed, as the iOS app's `LoadState`. */
sealed interface Load<out T> {
  data object Waiting : Load<Nothing>

  data class Ready<T>(val value: T) : Load<T>

  /**
   * `connection` when the network was the reason and not the backend's answer. `words` says a
   * failure that has its own, as the iOS app's `failed` carries them: a verse that is not there.
   */
  data class Failed(val connection: Boolean, val words: String? = null) : Load<Nothing>

  companion object {
    /** The read's outcome; a cancelled read stays cancelled. */
    suspend fun <T> of(read: suspend () -> T): Load<T> =
      try {
        Ready(read())
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (refused: RestException) {
        Failed(connection = false)
      } catch (failed: IOException) {
        Failed(connection = true)
      } catch (failed: Exception) {
        Failed(connection = false)
      }
  }
}
