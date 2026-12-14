package org.wikisubmission.android.features.quran

import java.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.time.OffsetDateTime
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import org.wikisubmission.android.app.LocalStore

/**
 * A bookmark as the device keeps it: `{kind, ref, note, tags, created_at}`, a row of `bookmarks`
 * and the shape the site's guest copy and the iOS app keep (`docs/Features/bookmarks.md`). The
 * names are wire values.
 */
@Serializable
data class Bookmark(
  val kind: Kind,
  val ref: String,
  val note: String = "",
  val tags: List<String> = emptyList(),
  /** An ISO 8601 time. */
  @SerialName("created_at") val createdAt: String,
) {
  @Serializable
  enum class Kind(val wire: String) {
    /** `ref` is a verse key, "2:255". */
    @SerialName("verse") Verse("verse"),

    /** `ref` is a sura's number, "36". */
    @SerialName("chapter") Chapter("chapter"),

    /** `ref` is an appendix's number, "19". */
    @SerialName("appendix") Appendix("appendix"),

    /** `ref` is a Library work's slug. */
    @SerialName("work") Work("work"),
  }

  /** When it was kept, or null where the time does not read. */
  val at: Instant? get() = runCatching { Instant.parse(createdAt) }.getOrNull()

  /** What it is among the rest: its kind and what it keeps, which one bookmark alone holds. */
  val id: String get() = "${kind.wire}:$ref"

  /** The verse it keeps, where it keeps one. */
  val verse: VerseKey? get() = if (kind == Kind.Verse) VerseKey.parse(ref) else null

  companion object {
    /**
     * A row of the account's `bookmarks`, its time made the instant the phone keeps; null where
     * its kind is one this build does not know.
     */
    fun fromRow(row: JsonObject): Bookmark? {
      fun text(name: String) = (row[name] as? JsonPrimitive)?.takeIf { it.isString }?.content
      val kind = Kind.entries.firstOrNull { it.wire == text("kind") } ?: return null
      val ref = text("ref") ?: return null
      val at = text("created_at")?.let { runCatching { OffsetDateTime.parse(it.replace(' ', 'T')).toInstant().toString() }.getOrNull() } ?: return null
      val tags = (row["tags"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content }.orEmpty()
      return Bookmark(kind, ref, text("note").orEmpty(), tags, at)
    }

    /** The longest note, the most tags and the longest tag the table holds, as its checks have them. */
    const val NOTE_LIMIT = 2000
    const val TAG_LIMIT = 10
    const val TAG_LENGTH = 40

    /**
     * Tags as typed, made into ones the table holds, as `set_bookmark` tidies them (`tidyTags` on
     * the site, `tidy` on iOS): each single spaced and trimmed, the empty ones and a second
     * spelling (by case) dropped, in the order given, each cut to the longest a tag is, counted in
     * code points as the database counts, and the list to the most.
     */
    fun tidy(tags: List<String>): List<String> {
      val kept = mutableListOf<String>()
      for (raw in tags) {
        val spaced = raw.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")
        val cut = spaced.codePointCount(0, spaced.length).let { n -> if (n > TAG_LENGTH) spaced.substring(0, spaced.offsetByCodePoints(0, TAG_LENGTH)) else spaced }.trim()
        if (cut.isNotEmpty() && kept.none { it.equals(cut, ignoreCase = true) }) kept += cut
      }
      return kept.take(TAG_LIMIT)
    }

    /** A note as the table keeps it: trimmed and cut to the longest it holds. */
    fun tidyNote(note: String): String = note.trim().let { if (it.length > NOTE_LIMIT) it.take(NOTE_LIMIT).trim() else it }

    /** Every tag in use with how many bookmarks are filed under it, A to Z. */
    fun tags(of: List<Bookmark>): List<Pair<String, Int>> =
      of.flatMap { it.tags }.groupingBy { it }.eachCount().toList().sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.first })

    private val number = Regex("^[1-9][0-9]{0,2}$")
    private val slug = Regex("^[a-z0-9]+(-[a-z0-9]+)*$")

    private fun isSura(text: String) = number.matches(text) && text.toInt() <= 114

    /**
     * Whether a reference is one the table takes for its kind, the same rule as its check
     * (`isBookmarkRef` on the site, `isValid` on iOS): a verse "2:255" with its sura in range and
     * no leading zero, a sura or an appendix as a plain number, a work as a slug.
     */
    fun isValid(kind: Kind, ref: String): Boolean =
      when (kind) {
        Kind.Verse -> ref.split(":").let { it.size == 2 && isSura(it[0]) && number.matches(it[1]) }
        Kind.Chapter -> isSura(ref)
        Kind.Appendix -> number.matches(ref)
        Kind.Work -> ref.length <= 200 && slug.matches(ref)
      }
  }
}

/**
 * Where the account keeps its bookmarks, as `Account` reaches them while someone is signed in:
 * `set_bookmark`, `remove_bookmark` and the account's rows of `bookmarks`, newest first. A write
 * that fails throws.
 */
interface BookmarkAccount {
  /**
   * Keeps it on the account with the time it was kept, its note and tags only where it has them;
   * `exact`, as an edit, its note and tags as they are, none included.
   */
  suspend fun keep(bookmark: Bookmark, exact: Boolean = false)

  suspend fun remove(kind: Bookmark.Kind, ref: String)

  /** A page of the account's rows, newest first. */
  suspend fun page(from: Int, size: Int): List<Bookmark>
}

/**
 * The bookmarks a reader keeps, the latest first, as the iOS app's `Bookmarks`: kept on the
 * phone, and while signed in (`account`) the account's, each change sent at once and in order. A
 * change the account has not taken (sent with no connection, or cut short) is pending, kept on the
 * phone and sent at the next `sync`, at a launch or a sign-in, so nothing made here is lost and
 * nothing removed on the site comes back. At a sign-in the phone's own go up first, each with the
 * time it was kept (`signedIn`), as the site's guest copy does; signing out clears the phone's,
 * since they were the account's (`clear`).
 */
class Bookmarks(
  private val store: LocalStore,
  private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default),
  private val now: () -> Instant = Instant::now,
) {
  private val state = MutableStateFlow(read())
  val list: StateFlow<List<Bookmark>> = state

  /** The account the changes go to, or null while no one is signed in. */
  @Volatile private var account: BookmarkAccount? = null

  /** One write at a time, so one bookmark's add and a quick removal land in the order they were made. */
  private val writes = Mutex()

  /** Each bookmark's latest change of each kind, so an older write landing settles nothing newer. */
  private val revisions = mutableMapOf<Pending, Int>()

  fun isKept(kind: Bookmark.Kind, ref: String): Boolean = state.value.any { it.kind == kind && it.ref == ref }

  /** Keeps it, or lets it go where it is kept. True when it is kept after. */
  fun toggle(kind: Bookmark.Kind, ref: String): Boolean {
    if (isKept(kind, ref)) {
      remove(kind, ref)
      return false
    }
    if (!Bookmark.isValid(kind, ref)) return false
    val bookmark = Bookmark(kind, ref, createdAt = now().toString())
    write(listOf(bookmark) + state.value)
    account?.let { to ->
      pend(Change.Add, kind, ref)
      send(to, Change.Add, kind, ref) { to.keep(bookmark) }
    }
    return true
  }

  fun remove(kind: Bookmark.Kind, ref: String) {
    write(state.value.filterNot { it.kind == kind && it.ref == ref })
    account?.let { to ->
      pend(Change.Remove, kind, ref)
      send(to, Change.Remove, kind, ref) { to.remove(kind, ref) }
    }
  }

  /**
   * Changes one's note and tags, tidied as the table keeps them. Signed in it goes through at
   * once, and is pending until the account takes it; a guest's add is pending already and
   * carries them up.
   */
  fun edit(kind: Bookmark.Kind, ref: String, note: String, tags: List<String>) {
    val current = state.value.firstOrNull { it.kind == kind && it.ref == ref } ?: return
    val edited = current.copy(note = Bookmark.tidyNote(note), tags = Bookmark.tidy(tags))
    if (edited == current) return
    write(state.value.map { if (it.kind == kind && it.ref == ref) edited else it })
    account?.let { to ->
      pend(Change.Edit, kind, ref)
      send(to, Change.Edit, kind, ref) { to.keep(edited, exact = true) }
    }
  }

  /** Changes from here on go to this account, before the first sync has run. */
  fun attach(to: BookmarkAccount) {
    account = to
  }

  /**
   * A sign-in: the phone's bookmarks, a guest's until now, are marked to go up, then the lists
   * are made one (`sync`).
   */
  suspend fun signedIn(to: BookmarkAccount): Int {
    attach(to)
    for (bookmark in state.value) pend(Change.Add, bookmark.kind, bookmark.ref)
    return sync(to)
  }

  /**
   * The account's bookmarks and the phone's as one list, as the iOS app's `sync`: what is pending
   * goes up first, then the account's list stands, with a removal it has not taken left out and an
   * add it has not taken kept for the next time. Returns how many there are. A read that fails
   * leaves the phone's list as it was, and throws.
   */
  suspend fun sync(to: BookmarkAccount): Int {
    attach(to)
    for (change in pending()) {
      if (account !== to) return state.value.size
      val key = change.kind to change.ref
      when (change.change) {
        Change.Add -> {
          val bookmark = state.value.firstOrNull { it.kind == change.kind && it.ref == change.ref }
          if (bookmark == null) settle(change) else send(to, Change.Add, change.kind, change.ref, retry = true) { to.keep(bookmark) }.join()
        }
        Change.Edit -> {
          val bookmark = state.value.firstOrNull { it.kind == change.kind && it.ref == change.ref }
          if (bookmark == null) settle(change) else send(to, Change.Edit, change.kind, change.ref, retry = true) { to.keep(bookmark, exact = true) }.join()
        }
        Change.Remove -> send(to, Change.Remove, key.first, key.second, retry = true) { to.remove(key.first, key.second) }.join()
      }
    }
    synchronized(this) { settledWhileReading = mutableSetOf() }
    val rows = mutableListOf<Bookmark>()
    val crossed: Set<Pending>
    try {
      while (true) {
        val page = to.page(rows.size, PAGE)
        rows += page
        if (page.size < PAGE) break
      }
    } finally {
      crossed = synchronized(this) { settledWhileReading.orEmpty().also { settledWhileReading = null } }
    }
    if (account !== to) return state.value.size
    // A change the account took while its list was read counts as still pending: the read may have
    // begun before it landed.
    val still = pending() + crossed
    val removed = still.filter { it.change == Change.Remove }.map { it.kind to it.ref }.toSet()
    val added = still.filter { it.change == Change.Add }.map { it.kind to it.ref }.toSet()
    val edited = still.filter { it.change == Change.Edit }.map { it.kind to it.ref }.toSet()
    val merged = rows.filter { Bookmark.isValid(it.kind, it.ref) && it.at != null && (it.kind to it.ref) !in removed }.toMutableList()
    // Read again: one kept while the account was read is on the phone, and stays only while its
    // add is pending, so a removal on the site stands; one edited here that the account has not
    // taken stands over its row, as on iOS.
    for (bookmark in state.value) {
      val at = merged.indexOfFirst { it.kind == bookmark.kind && it.ref == bookmark.ref }
      if (at >= 0) {
        if ((bookmark.kind to bookmark.ref) in edited) merged[at] = bookmark
      } else if ((bookmark.kind to bookmark.ref) in added) {
        merged += bookmark
      }
    }
    val seen = mutableSetOf<Pair<Bookmark.Kind, String>>()
    write(merged.filter { seen.add(it.kind to it.ref) }.sortedByDescending { it.at })
    return state.value.size
  }

  /** Signed out: the phone's bookmarks go, with what was pending; they were the account's. */
  fun clear() {
    account = null
    store.forget(PENDING)
    write(emptyList())
  }

  private fun write(list: List<Bookmark>) {
    store.keep(KEY, json.encodeToJsonElement(list))
    state.value = list
  }

  // What the account has not taken yet.

  @Serializable
  enum class Change {
    @SerialName("add") Add,
    @SerialName("remove") Remove,

    /** A note or tags changed, sent as they are, none included. */
    @SerialName("edit") Edit,
  }

  @Serializable
  data class Pending(val change: Change, val kind: Bookmark.Kind, val ref: String)

  fun pending(): List<Pending> =
    (store.record(PENDING) as? JsonArray)?.mapNotNull { runCatching { json.decodeFromJsonElement<Pending>(it) }.getOrNull() }.orEmpty()

  /**
   * Marks a change as waiting for the account; the opposite change waiting is dropped, and a
   * removal drops an edit too, as the iOS app's `pend`.
   */
  private fun pend(change: Change, kind: Bookmark.Kind, ref: String) =
    synchronized(this) {
      val undone = if (change == Change.Remove) setOf(Change.Add, Change.Edit, Change.Remove) else setOf(Change.Remove, change)
      val kept = pending().filterNot { it.kind == kind && it.ref == ref && it.change in undone } + Pending(change, kind, ref)
      store.keep(PENDING, json.encodeToJsonElement(kept))
    }

  private fun settle(change: Pending) =
    synchronized(this) {
      val left = pending().filterNot { it == change }
      if (left.isEmpty()) store.forget(PENDING) else store.keep(PENDING, json.encodeToJsonElement(left))
      settledWhileReading?.add(change)
    }

  /** The changes the account took while its list was being read, null while none is. */
  private var settledWhileReading: MutableSet<Pending>? = null

  /**
   * Sends a change after every earlier one, and settles it when it went through, the account is
   * still the one it went to, and it is still the bookmark's latest. A sync's `retry` makes no new
   * revision of a change already waiting.
   */
  private fun send(to: BookmarkAccount, change: Change, kind: Bookmark.Kind, ref: String, retry: Boolean = false, request: suspend () -> Unit): Job {
    val key = Pending(change, kind, ref)
    val revision = synchronized(this) { (revisions[key] ?: 0).let { if (retry) it else it + 1 }.also { revisions[key] = it } }
    return scope.launch {
      writes.withLock {
        if (account !== to) return@withLock
        val went = runCatching { request() }.isSuccess
        if (went && account === to && synchronized(this@Bookmarks) { revisions[key] == revision }) settle(Pending(change, kind, ref))
      }
    }
  }

  /**
   * The kept list. A record that does not read, holds a reference the table would refuse, or is a
   * second copy of one is dropped as it is read, so what goes up is what the table takes.
   */
  private fun read(): List<Bookmark> {
    val kept = store.record(KEY) as? JsonArray ?: return emptyList()
    val seen = mutableSetOf<Pair<Bookmark.Kind, String>>()
    return kept
      .mapNotNull { runCatching { json.decodeFromJsonElement<Bookmark>(it) }.getOrNull() }
      .filter { Bookmark.isValid(it.kind, it.ref) && it.at != null && seen.add(it.kind to it.ref) }
      .sortedByDescending { it.at }
  }

  companion object {
    /** The record's key in the local store, as the iOS app's file names it. */
    const val KEY = "bookmarks"

    /** The changes the account has not taken, apart from the list, as the iOS app keeps them apart. */
    const val PENDING = "bookmarks_pending"

    /** Rows a read asks for at once, as the iOS app reads them. */
    const val PAGE = 1000

    private val json = Json {
      ignoreUnknownKeys = true
      encodeDefaults = true
      // A note kept as null, as the iOS app keeps one never written, reads as none.
      coerceInputValues = true
    }
  }
}
