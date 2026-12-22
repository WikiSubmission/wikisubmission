package org.wikisubmission.android.features.music

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import org.wikisubmission.android.app.LocalStore

/**
 * Where the account keeps its favorites: `set_music_favorite`, and the account's rows of
 * `music_favorites`. A write that fails throws.
 */
interface FavoriteAccount {
  suspend fun set(track: String, on: Boolean)

  suspend fun tracks(): List<String>
}

/**
 * The favorites, the latest kept first, as the iOS app's `Favorites`: kept on the phone and, signed
 * in, with the account. As with bookmarks, a change the account has not taken yet (made as a
 * guest, or with no connection) is pending, sent at the next sync, a sign-in or a launch, so nothing
 * made here is lost and nothing removed on the site comes back. Signing out clears them.
 */
class Favorites(private val store: LocalStore, private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)) {
  private val state = MutableStateFlow(read())
  val list: StateFlow<List<String>> = state

  @Volatile private var account: FavoriteAccount? = null
  private val writes = Mutex()
  private val revisions = mutableMapOf<String, Int>()

  fun has(track: String): Boolean = track in state.value

  @Synchronized
  fun set(track: String, on: Boolean) {
    write(if (on) listOf(track) + state.value.filterNot { it == track } else state.value.filterNot { it == track })
    val to = account
    // A guest can undo a local add, never a favorite on the account they sign in to.
    if (to == null && !on) {
      settle(Pending(track, true))
      return
    }
    val mark = Pending(track, on)
    pend(mark)
    if (to != null) send(to, mark)
  }

  @Synchronized
  fun attach(to: FavoriteAccount) {
    account = to
  }

  /** A sign-in: the phone's favorites, a guest's until now, go up, then the lists are made one. */
  suspend fun signedIn(to: FavoriteAccount): Int {
    synchronized(this) {
      // Older builds also queued guest removals. Only the favorites still here go up.
      if (account == null) store.keep(PENDING, json.encodeToJsonElement(state.value.map { Pending(it, true) }))
      attach(to)
    }
    return sync(to)
  }

  /**
   * The account's favorites and the phone's as one list: what is pending goes up first, then the
   * account's list stands, with an add it has not taken kept and a removal it has not taken left
   * out. The phone's order holds, and what the account has besides follows.
   */
  suspend fun sync(to: FavoriteAccount): Int {
    attach(to)
    for (mark in pending()) {
      val retry = synchronized(this) {
        if (account !== to) return state.value.size
        when {
          mark !in pending() -> null
          mark.on && !has(mark.track) -> {
            settle(mark)
            null
          }
          else -> send(to, mark, retry = true)
        }
      }
      retry?.join()
    }
    // A successful write can leave the pending list before the older read returns.
    val (before, waiting) = synchronized(this) { revisions.toMap() to pending().map { it.track }.toSet() }
    val rows = to.tracks()
    synchronized(this) {
      if (account !== to) return state.value.size
      val phone = state.value
      val changed = waiting + revisions.keys.filter { revisions[it] != before[it] }
      val kept = rows.toSet()
      write(phone.filter { it in changed || it in kept } + rows.filter { it !in changed && it !in phone })
      return state.value.size
    }
  }

  @Synchronized
  fun clear() {
    account = null
    revisions.clear()
    store.forget(PENDING)
    write(emptyList())
  }

  private fun write(list: List<String>) {
    store.keep(KEY, JsonArray(list.map(::JsonPrimitive)))
    state.value = list
  }

  @Serializable
  data class Pending(val track: String, val on: Boolean)

  fun pending(): List<Pending> =
    (store.record(PENDING) as? JsonArray)?.mapNotNull { runCatching { json.decodeFromJsonElement<Pending>(it) }.getOrNull() }.orEmpty()

  /** Marks a change as waiting; the opposite change waiting is dropped. */
  private fun pend(mark: Pending) =
    synchronized(this) { store.keep(PENDING, json.encodeToJsonElement(pending().filterNot { it.track == mark.track } + mark)) }

  private fun settle(mark: Pending) =
    synchronized(this) {
      val left = pending().filterNot { it == mark }
      if (left.isEmpty()) store.forget(PENDING) else store.keep(PENDING, json.encodeToJsonElement(left))
    }

  /** Each change after every earlier one, settled only while it is the track's newest. */
  private fun send(to: FavoriteAccount, mark: Pending, retry: Boolean = false): Job {
    val revision = synchronized(this) { (revisions[mark.track] ?: 0).let { if (retry) it else it + 1 }.also { revisions[mark.track] = it } }
    return scope.launch {
      writes.withLock {
        if (account !== to || synchronized(this@Favorites) { revisions[mark.track] != revision }) return@withLock
        val went = runCatching { to.set(mark.track, mark.on) }.isSuccess
        synchronized(this@Favorites) {
          if (went && account === to && revisions[mark.track] == revision) settle(mark)
        }
      }
    }
  }

  private fun read(): List<String> =
    (store.record(KEY) as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull }?.distinct().orEmpty()

  companion object {
    const val KEY = "favorite_tracks"
    const val PENDING = "favorites_pending"
    private val json = Json { ignoreUnknownKeys = true }
  }
}
