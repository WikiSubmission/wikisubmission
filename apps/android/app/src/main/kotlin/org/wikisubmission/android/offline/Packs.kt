package org.wikisubmission.android.offline

import android.util.Log
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request

/**
 * Keeps the phone's copy of the packs current, as the iOS app's `Packs`. At launch, each time the
 * app comes to the front and when a connection returns, at most once in `INTERVAL` after a check
 * that took every pack it needed, it reads the manifest (`GET <site>/api/packs`) and fetches and
 * imports each pack whose version differs from the one held. A pack's version follows its tables,
 * so content changed on the server is a new version and comes down at the next check, and
 * `changed` has the screens showing it read again. Android takes the packs it has screens for:
 * the Quran and the Library. It never holds a screen: a read answers from what the store holds,
 * and from the network while a pack is not held.
 */
class Packs(
  private val store: ContentStore,
  private val site: String,
  /** Whether the connection is metered, where the Library's text waits for one that is not. */
  private val metered: () -> Boolean = { false },
  private val http: OkHttpClient = OkHttpClient(),
  private val now: () -> Long = System::currentTimeMillis,
) {
  /** What the phone holds of each pack this app takes, for Settings to say. */
  enum class State { Held, Fetching, Waiting, Missing }

  // Missing until `read` or a check says otherwise, so nothing reads the store on the main thread.
  private val states = MutableStateFlow(TAKEN.associateWith { State.Missing })
  val state: StateFlow<Map<String, State>> = states

  private val newer = MutableSharedFlow<String>(extraBufferCapacity = 4)

  /** A pack's id once a newer copy of it is held, so what shows it reads it again. */
  val changed: SharedFlow<String> = newer

  private val running = Mutex()
  @Volatile private var checked = 0L

  private fun held(): Set<String> = runCatching { store.versions().keys }.getOrDefault(emptySet())

  /** Whether the phone holds a version of `pack`; it may read the store, so off the main thread. */
  fun holds(pack: String): Boolean = state.value[pack] == State.Held || pack in held()

  /** What the store holds, for the packs no check has spoken for since launch. */
  suspend fun read() {
    val held = withContext(Dispatchers.IO) { held() }
    for (id in TAKEN) if (state.value[id] == State.Missing && id in held) set(id, State.Held)
  }

  /**
   * A check, unless one is running or the last complete one is recent; `now` asks whatever the
   * interval. `anyNetwork` takes the Library's text on a metered connection too, where the reader
   * asked for it (Settings' Download now), and waits for a check running to end rather than skip.
   */
  suspend fun refresh(now: Boolean = false, anyNetwork: Boolean = false) {
    if (!now && !anyNetwork && this.now() - checked < INTERVAL) return
    if (anyNetwork) running.lock() else if (!running.tryLock()) return
    try {
      read()
      if (sync(anyNetwork)) checked = this.now()
    } finally {
      running.unlock()
    }
  }

  @Serializable private data class Manifest(val format: Int, val packs: List<Entry>)

  @Serializable private data class Entry(val id: String, val version: String, val path: String)

  /**
   * One check: whether every pack this app takes is now current. The Library's text (about 17 MB)
   * is taken only off a metered connection, as on iOS; on one it waits, and the check is not
   * complete, so the next one, or a connection that is not metered, takes it.
   */
  private suspend fun sync(anyNetwork: Boolean = false): Boolean =
    withContext(Dispatchers.IO) {
      val manifest =
        runCatching {
          http.newCall(Request.Builder().url("${site.trimEnd('/')}/api/packs").header("Cache-Control", "no-cache").build()).execute().use { response ->
            if (response.code != 200) null else json.decodeFromString(Manifest.serializer(), response.body.string())
          }
        }.getOrNull()
      if (manifest == null || manifest.format != FORMAT) return@withContext false
      val held = runCatching { store.versions() }.getOrDefault(emptyMap())
      var complete = true
      for (id in TAKEN) {
        // A manifest without a pack this app takes is not a check that took every pack.
        val entry = manifest.packs.firstOrNull { it.id == id }
        if (entry == null) {
          complete = false
          continue
        }
        if (held[id] == entry.version) {
          set(id, State.Held)
          continue
        }
        if (id in FRUGAL && !anyNetwork && metered()) {
          set(id, State.Waiting)
          complete = false
          continue
        }
        set(id, State.Fetching)
        try {
          take(entry)
          set(id, State.Held)
          newer.tryEmit(id)
        } catch (failed: Exception) {
          Log.w("Packs", "pack $id not taken", failed)
          complete = false
          set(id, if (held[id] == null) State.Missing else State.Held)
        }
      }
      complete
    }

  private fun set(id: String, state: State) {
    states.value = states.value + (id to state)
  }

  /**
   * Fetches one pack and imports it as it is read. The path must stay on the site: a manifest that
   * names another host or scheme is refused. OkHttp undoes the gzip the site sends it.
   */
  private fun take(entry: Entry) {
    val origin = site.toHttpUrl()
    val url = origin.resolve(entry.path) ?: throw IOException("pack ${entry.id}: a path that is not one")
    if (url.scheme != origin.scheme || url.host != origin.host || url.port != origin.port) throw IOException("pack ${entry.id}: a path off the site")
    http.newCall(Request.Builder().url(url).build()).execute().use { response ->
      if (response.code != 200) throw IOException("pack ${entry.id}: the site answered ${response.code}")
      response.body.charStream().buffered(1 shl 16).use { store.importPack(it, entry.id, entry.version) }
    }
  }

  companion object {
    /** The manifest's and a pack's format this app reads (`PACK_FORMAT`); a newer one waits for an update. */
    const val FORMAT = 2

    /** The packs this app takes, in the contract's order. */
    val TAKEN = listOf("quran", "library", "communities", "community-reference", "library-text")

    /** The packs taken only off a metered connection unless asked for, as the iOS app's `frugal` session. */
    val FRUGAL = setOf("library-text")

    /** The tables each pack carries (`PACK_TABLES`), which a pack is held to whole. */
    val TABLES: Map<String, Set<String>> =
      mapOf(
        "quran" to
          setOf(
            "quran_chapters",
            "quran_verses",
            "quran_words",
            "quran_footnotes",
            "quran_subtitles",
            "quran_verse_notes",
            "quran_documents",
            "quran_document_blocks",
            "quran_reciters",
          ),
        "library" to
          setOf(
            "library_shelves",
            "library_catalog",
            "library_works",
            "library_resources",
            "library_topics",
            "library_work_topics",
            "library_counts",
            "library_topic_counts",
          ),
        "communities" to setOf("communities", "community_meetups", "locations", "community_locations", "online_communities"),
        "community-reference" to setOf("community_areas", "community_meetup_kinds"),
        "library-text" to setOf("library_text_parts"),
      )

    /** The least time between two complete checks, as the iOS app's. */
    const val INTERVAL = 2 * 60 * 1000L

    private val json = Json { ignoreUnknownKeys = true }
  }
}
