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

  fun set(track: String, on: Boolean) {
    write(if (on) listOf(track) + state.value.filterNot { it == track } else state.value.filterNot { it == track })
    pend(Pending(track, on))
    account?.let { send(it, Pending(track, on)) }
  }

  fun attach(to: FavoriteAccount) {
    account = to
  }

  /** A sign-in: the phone's favorites, a guest's until now, go up, then the lists are made one. */
  suspend fun signedIn(to: FavoriteAccount): Int {
    attach(to)
    for (track in state.value) pend(Pending(track, true))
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
      if (account !== to) return state.value.size
      if (mark.on && !has(mark.track)) settle(mark) else send(to, mark, retry = true).join()
    }
    val rows = to.tracks()
    if (account !== to) return state.value.size
    val kept = rows.toMutableSet()
    for (mark in pending()) if (mark.on) kept += mark.track else kept -= mark.track
    val phone = state.value
    write(phone.filter { it in kept } + rows.filter { it in kept && it !in phone })
    return state.value.size
  }

  fun clear() {
    account = null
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
        if (account !== to) return@withLock
        val went = runCatching { to.set(mark.track, mark.on) }.isSuccess
        if (went && account === to && synchronized(this@Favorites) { revisions[mark.track] == revision }) settle(mark)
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
