package org.wikisubmission.android.features.history

import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.util.UUID
import kotlin.math.ceil
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.wikisubmission.android.app.AppActivity
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.backend.RestException
import org.wikisubmission.android.features.quran.Bookmark

/**
 * What a visit is of, as `reading_history.kind` names it: a bookmark's kinds, and the
 * introduction, whose reference is its own name.
 */
enum class HistoryKind(val wire: String) {
  Chapter("chapter"),
  Verse("verse"),
  Appendix("appendix"),
  Introduction("introduction"),
  Work("work");

  /**
   * Seconds on screen before a thing is a visit: only long enough to leave out a page passed
   * through. A verse's own sheet is opened on purpose, so it is sooner.
   */
  val threshold: Double get() = if (this == Verse) 2.0 else 3.0

  /** Whether a reference is one the table takes for this kind, its check's rule. */
  fun isValid(ref: String): Boolean =
    when (this) {
      Chapter -> Bookmark.isValid(Bookmark.Kind.Chapter, ref)
      Verse -> Bookmark.isValid(Bookmark.Kind.Verse, ref)
      Appendix -> Bookmark.isValid(Bookmark.Kind.Appendix, ref)
      Work -> Bookmark.isValid(Bookmark.Kind.Work, ref)
      Introduction -> ref == "introduction"
    }

  companion object {
    fun of(wire: String?): HistoryKind? = entries.firstOrNull { it.wire == wire }
  }
}

/** A time as the account or the phone wrote it, with its offset or as an instant. */
internal fun stamp(text: String?): Instant? =
  text?.let { runCatching { OffsetDateTime.parse(it).toInstant() }.getOrNull() ?: runCatching { Instant.parse(it) }.getOrNull() }

private fun JsonObject.text(name: String): String? = (this[name] as? JsonPrimitive)?.takeIf { it !is kotlinx.serialization.json.JsonNull }?.contentOrNull

/**
 * A look at one thing, as `reading_history` keeps it, with how long and how far, under the id
 * this phone made for it, so a send repeated or late is the same visit. As the iOS app's `Visit`.
 */
data class Visit(
  val id: String,
  val kind: HistoryKind,
  val ref: String,
  val startedAt: Instant,
  val lastAt: Instant,
  /** Active seconds: only time on screen, in front, with the reader (`VisitTracker`). */
  val seconds: Int,
  /** How far, 0 to 1, where the thing has a measure. */
  val progress: Double? = null,
  /** Where the reader got to, to resume there: a sura's verse number, a document's "block:12". */
  val reached: String? = null,
  /** Where it began, in the same terms: a sura's lowest verse seen, else the first place given. */
  val began: String? = null,
  val listened: Boolean = false,
) {
  /**
   * Whether the visit read its thing through: past `FINISHED`, and for a sura from its opening
   * too (its first twentieth, at least the first verse), so a range read near the end that
   * reaches the last verse is not taken for the whole sura.
   */
  fun isFinished(verses: Int?): Boolean {
    if ((progress ?: 0.0) < FINISHED) return false
    if (kind != HistoryKind.Chapter) return true
    val from = began?.toIntOrNull() ?: return false
    if (verses == null || verses <= 0) return false
    return from <= maxOf(1, ceil(verses * 0.05).toInt())
  }

  /** A point reached: how far only ever grows, and where it got to follows the furthest. */
  fun reach(next: Double?, place: String?): Visit {
    var out = this
    if (place != null) out = out.copy(began = earlier(out.began, place))
    if (next != null) {
      val clamped = next.coerceIn(0.0, 1.0)
      if (clamped >= (out.progress ?: 0.0)) out = out.copy(progress = clamped, reached = place ?: out.reached)
    } else if (out.progress == null && place != null) {
      out = out.copy(reached = place)
    }
    return out
  }

  /** The verses a sura's visit read, "2:12-40", or "2:12" for one; null where it says nothing. */
  val verseRange: String?
    get() {
      if (kind != HistoryKind.Chapter) return null
      val from = began?.toIntOrNull()
      val to = reached?.toIntOrNull()
      val first = from ?: to ?: return null
      val last = maxOf(from ?: 0, to ?: 0)
      return if (first == last) "$ref:$first" else "$ref:$first-$last"
    }

  /** The number in `reached` under a name ("block:12" is 12 under block). */
  fun place(name: String): Int? = reached?.takeIf { it.startsWith("$name:") }?.substringAfter(':')?.toIntOrNull()

  /** As the table's row and the phone's file keep it alike. */
  fun json(): JsonObject =
    buildJsonObject {
      put("id", id)
      put("kind", kind.wire)
      put("ref", ref)
      put("started_at", startedAt.toString())
      put("last_at", lastAt.toString())
      put("seconds", seconds)
      progress?.let { put("progress", it) }
      reached?.let { put("reached", it) }
      began?.let { put("began", it) }
      put("listened", listened)
    }

  companion object {
    /** Past this, a visit reads as finished. */
    const val FINISHED = 0.95

    fun fresh(kind: HistoryKind, ref: String, at: Instant): Visit = Visit(UUID.randomUUID().toString(), kind, ref, at, at, 0)

    /** Where a visit began, of two: the lower of two verse numbers, else the first given. */
    fun earlier(was: String?, next: String?): String? {
      val a = was?.toIntOrNull()
      val b = next?.toIntOrNull()
      if (a != null && b != null) return minOf(a, b).toString()
      return was ?: next
    }

    fun from(row: JsonElement): Visit? {
      val o = runCatching { row.jsonObject }.getOrNull() ?: return null
      val kind = HistoryKind.of(o.text("kind")) ?: return null
      val started = stamp(o.text("started_at")) ?: return null
      return Visit(
        id = o.text("id") ?: return null,
        kind = kind,
        ref = o.text("ref") ?: return null,
        startedAt = started,
        lastAt = stamp(o.text("last_at")) ?: started,
        seconds = o["seconds"]?.jsonPrimitive?.intOrNull ?: 0,
        progress = (o["progress"] as? JsonPrimitive)?.doubleOrNull,
        reached = o.text("reached"),
        began = o.text("began"),
        listened = (o["listened"] as? JsonPrimitive)?.booleanOrNull ?: false,
      )
    }
  }
}

/** A search the person ran, as `search_history` keeps it. */
data class SearchEntry(
  val id: String,
  val query: String,
  /** Where it ran: a section's slug, or none for everything. */
  val scope: String,
  val searchedAt: Instant,
  /** The result opened from it, the site's own path. */
  val opened: String? = null,
) {
  fun json(): JsonObject =
    buildJsonObject {
      put("id", id)
      put("query", query)
      put("scope", scope)
      put("searched_at", searchedAt.toString())
      opened?.let { put("opened", it) }
    }

  companion object {
    fun from(row: JsonElement): SearchEntry? {
      val o = runCatching { row.jsonObject }.getOrNull() ?: return null
      return SearchEntry(
        id = o.text("id") ?: return null,
        query = o.text("query") ?: return null,
        scope = o.text("scope").orEmpty(),
        searchedAt = stamp(o.text("searched_at")) ?: return null,
        opened = o.text("opened"),
      )
    }
  }
}

/** The pure rules history keeps by, apart from the store, so they are tested on their own. */
object HistoryRules {
  /** Coming back to the same thing within this long of its last moment is the same visit. */
  const val MERGE_SECONDS = 30L * 60
  /** The same words run again within this long are the same search. */
  const val SEARCH_SECONDS = 2L * 60
  /** What a guest's phone keeps, the latest first. */
  const val GUEST_VISITS = 1000
  const val GUEST_SEARCHES = 300
  /** The visits kept to carry on, signed in or not. */
  const val RECENT_VISITS = 30

  /** The visit a reading of `kind` and `ref` carries on: the latest of it, within the window. */
  fun continuing(visits: List<Visit>, kind: HistoryKind, ref: String, now: Instant): Visit? =
    visits.filter { it.kind == kind && it.ref == ref && ChronoUnit.SECONDS.between(it.lastAt, now) <= MERGE_SECONDS }.maxByOrNull { it.lastAt }

  /** The search the words carry on: the latest with the same words, by case, within the window. */
  fun continuing(searches: List<SearchEntry>, query: String, now: Instant): SearchEntry? =
    searches.filter { it.query.equals(query, ignoreCase = true) && ChronoUnit.SECONDS.between(it.searchedAt, now) <= SEARCH_SECONDS }.maxByOrNull { it.searchedAt }

  /** The visit in its place by id, the latest first, no more than `cap`. */
  fun upsert(visit: Visit, list: List<Visit>, cap: Int): List<Visit> =
    (list.filter { it.id != visit.id } + visit).sortedByDescending { it.lastAt }.take(cap)

  fun upsert(search: SearchEntry, list: List<SearchEntry>, cap: Int): List<SearchEntry> =
    (list.filter { it.id != search.id } + search).sortedByDescending { it.searchedAt }.take(cap)
}

/**
 * How long ago a thing in history was, as a row's trailing end says it (the site's `ago`): just
 * now within the minute, minutes within the hour, hours within the day, yesterday, then the day.
 */
sealed interface Ago {
  data object JustNow : Ago
  data class Minutes(val count: Int) : Ago
  data class Hours(val count: Int) : Ago
  data object Yesterday : Ago
  data class Day(val date: LocalDate, val withYear: Boolean) : Ago

  companion object {
    fun since(at: Instant, now: Instant, zone: ZoneId): Ago {
      val seconds = maxOf(0L, ChronoUnit.SECONDS.between(at, now))
      val day = at.atZone(zone).toLocalDate()
      val today = now.atZone(zone).toLocalDate()
      return when {
        seconds < 60 -> JustNow
        seconds < 3600 -> Minutes((seconds / 60).toInt())
        day == today -> Hours((seconds / 3600).toInt())
        day == today.minusDays(1) -> Yesterday
        else -> Day(day, day.year != today.year)
      }
    }
  }
}

/**
 * Where the account keeps history, as `Account` reaches it while someone is signed in: the
 * history functions and the account's rows, each call as the account it was made for.
 */
interface HistoryAccount {
  val user: String

  /** A history function run for what it does; throws where it could not be. */
  suspend fun call(function: String, arguments: JsonObject)

  /** The account's latest visits, searches and pause; null where they cannot be read. */
  suspend fun visits(): List<Visit>?

  suspend fun searches(): List<SearchEntry>?

  suspend fun paused(): Boolean?
}

/**
 * History, as the iOS app's `History` keeps it (docs/Features/history.md): the visits and searches
 * the person has made, the account's where there is one and the phone's for a guest. A guest's
 * are kept in a file of their own (`store`), written as a visit grows; signed in, each goes
 * straight to the account, and one the account could not take yet waits in that file and goes
 * with the next send. Signing in sends a guest's up, each keeping its id and time, and clears
 * them; signing out clears the phone's, the account's being the account's.
 */
class History(
  private val store: LocalStore,
  private val scope: CoroutineScope,
  /** The searches Search kept on the phone before history, taken in once. */
  recents: () -> List<String> = { emptyList() },
  /** Forgets the suras read lately on the phone, which go with History's reading when it is cleared. */
  private val onForgetReading: () -> Unit = {},
  // Last, so a test hands the clock as a trailing lambda.
  private val now: () -> Instant = Instant::now,
) {
  private val visitState = MutableStateFlow<List<Visit>>(emptyList())
  private val searchState = MutableStateFlow<List<SearchEntry>>(emptyList())
  private val pausedState = MutableStateFlow(false)

  /** What History and Recent show, the latest first. */
  val visits: StateFlow<List<Visit>> = visitState
  val searches: StateFlow<List<SearchEntry>> = searchState

  /** Whether history is paused: the account's setting, or the phone's for a guest. */
  val paused: StateFlow<Boolean> = pausedState

  /**
   * The account's latest chats with SubmissionAI, which Recent holds with the rest; none for a
   * guest, whose chats are kept nowhere to read back. A pause leaves them, as they are the
   * account's conversations.
   */
  private val chatState = MutableStateFlow<List<org.wikisubmission.android.features.assistant.Conversations.Row>>(emptyList())
  val chats: StateFlow<List<org.wikisubmission.android.features.assistant.Conversations.Row>> = chatState

  /** A change the account refused or could not take, said until the next. */
  val failed = MutableStateFlow(false)

  /** What a forgetting or a pause asks of the reading open now: to start over (`VisitTracker`). */
  var onRestart: () -> Unit = {}
  var onActivity: (AppActivity.Kind) -> Unit = {}

  /** What the phone keeps: a guest's history, or what the account has not taken yet. */
  private var logVisits: List<Visit> = emptyList()
  private var logSearches: List<SearchEntry> = emptyList()
  private var recent: List<Visit> = emptyList()
  private var logPaused = false
  private var tookRecents = false
  private var owner: String? = null

  private var account: HistoryAccount? = null
  /** The search the results now on screen came from. */
  private var current: String? = null
  private val writes = Mutex()
  private var changes = 0

  val isGuest: Boolean get() = account == null

  init {
    read()
    if (!tookRecents) {
      // The searches Search kept before history, as a guest's, a second apart from now.
      val at = now()
      recents().forEachIndexed { i, q ->
        logSearches = HistoryRules.upsert(SearchEntry(UUID.randomUUID().toString(), q, "", at.minusSeconds(i.toLong())), logSearches, HistoryRules.GUEST_SEARCHES)
      }
      tookRecents = true
      save()
    }
    visitState.value = if (owner == null) logVisits else emptyList()
    searchState.value = if (owner == null) logSearches else emptyList()
    pausedState.value = if (owner == null) logPaused else true
  }

  // The account

  /** Signed in, or a kept session at launch: what the phone holds goes up, then the account's comes down. */
  suspend fun signedIn(to: HistoryAccount) {
    if (account?.user == to.user) return
    if (owner != null && owner != to.user) clearLog()
    owner = to.user
    visitState.value = logVisits
    searchState.value = logSearches
    pausedState.value = logPaused
    save()
    account = to
    refresh()
  }

  /** Signed out, or the app reset: the phone's history goes, as the account's bookmarks do. */
  fun signedOut() {
    account = null
    current = null
    failed.value = false
    clearLog()
    save()
    visitState.value = emptyList()
    searchState.value = emptyList()
    pausedState.value = false
    chatState.value = emptyList()
  }

  /** A chat deleted from Recent leaves the row at once; a read brings it back where the deletion failed. */
  fun dropChat(id: java.util.UUID) {
    chatState.value = chatState.value.filter { it.id != id }
  }

  /** The account's latest chats read again, kept as they were where the read fails. */
  suspend fun refreshChats(read: suspend () -> List<org.wikisubmission.android.features.assistant.Conversations.Row>) {
    val to = account
    if (to == null) {
      chatState.value = emptyList()
      return
    }
    val got = runCatching { read() }.getOrNull() ?: return
    if (account === to) chatState.value = got
  }

  /** The account's history read again, what the phone still holds for it over it; a guest's from the phone. */
  suspend fun refresh() {
    val to = account
    if (to == null) {
      visitState.value = logVisits
      searchState.value = logSearches
      pausedState.value = logPaused
      return
    }
    writes.withLock { flush(to) }
    if (account !== to) return
    val revision = changes
    val v = scope.async { to.visits() }
    val s = scope.async { to.searches() }
    val p = scope.async { to.paused() }
    val read = Triple(v.await(), s.await(), p.await())
    if (account !== to || changes != revision) return
    read.first?.let { list -> visitState.value = logVisits.fold(list) { all, visit -> HistoryRules.upsert(visit, all, Int.MAX_VALUE) } }
    read.second?.let { list -> searchState.value = logSearches.fold(list) { all, search -> HistoryRules.upsert(search, all, Int.MAX_VALUE) } }
    read.third?.let { pausedState.value = it }
  }

  // Keeping

  /** The visit the tracker carries on for a reading of `kind` and `ref`, if one is recent. */
  fun continuing(kind: HistoryKind, ref: String): Visit? = HistoryRules.continuing(recent + visitState.value, kind, ref, now())

  /** Keeps a visit as it stands now: on the phone for a guest, at the account when signed in. */
  fun record(visit: Visit) {
    if (pausedState.value || !visit.kind.isValid(visit.ref)) return
    onActivity(AppActivity.Kind.READING)
    recent = HistoryRules.upsert(visit, recent, HistoryRules.RECENT_VISITS)
    visitState.value = HistoryRules.upsert(visit, visitState.value, if (account == null) HistoryRules.GUEST_VISITS else Int.MAX_VALUE)
    logVisits = HistoryRules.upsert(visit, logVisits, HistoryRules.GUEST_VISITS)
    save()
    account?.let { to -> enqueue(to) { send(visit, to) } }
  }

  /** Keeps a search of two characters or more; the same words within two minutes are the same search. */
  fun recordSearch(text: String, scope: String = "") {
    val query = text.trim()
    if (pausedState.value || query.length < 2) return
    onActivity(AppActivity.Kind.SEARCH)
    HistoryRules.continuing(searchState.value, query, now())?.let {
      current = it.id
      return
    }
    val kept = if (Regex("[a-z-]{1,40}").matches(scope) && scope != "everything") scope else ""
    val search = SearchEntry(UUID.randomUUID().toString(), query.take(200), kept, now())
    current = search.id
    keep(search)
  }

  private fun keep(search: SearchEntry) {
    searchState.value = HistoryRules.upsert(search, searchState.value, if (account == null) HistoryRules.GUEST_SEARCHES else Int.MAX_VALUE)
    logSearches = HistoryRules.upsert(search, logSearches, HistoryRules.GUEST_SEARCHES)
    save()
    account?.let { to -> enqueue(to) { send(search, to) } }
  }

  // Forgetting and pausing

  enum class Part(val wire: String) { Reading("reading"), Searches("searches"), All("all") }

  /** Changes the account first; a refused or offline change leaves what is shown as it was. */
  private fun change(function: String, arguments: JsonObject, apply: () -> Unit) {
    val to = account
    if (to == null) {
      changes++
      apply()
      return
    }
    enqueue(to) {
      try {
        to.call(function, arguments)
        if (account === to) {
          changes++
          apply()
        }
      } catch (refused: Exception) {
        if (account === to) failed.value = true
      }
    }
  }

  fun forget(visit: Visit) =
    change("forget_history_entry", buildJsonObject { put("p_what", "reading"); put("p_id", visit.id) }) {
      visitState.value = visitState.value.filter { it.id != visit.id }
      logVisits = logVisits.filter { it.id != visit.id }
      recent = recent.filter { it.id != visit.id }
      onRestart()
      save()
    }

  fun forget(search: SearchEntry) =
    change("forget_history_entry", buildJsonObject { put("p_what", "searches"); put("p_id", search.id) }) {
      searchState.value = searchState.value.filter { it.id != search.id }
      logSearches = logSearches.filter { it.id != search.id }
      if (current == search.id) current = null
      save()
    }

  fun forget(part: Part, since: Instant? = null) =
    change(
      "forget_history",
      buildJsonObject {
        put("p_what", part.wire)
        since?.let { put("p_since", it.toString()) }
      },
    ) {
      val gone = { at: Instant -> since == null || !at.isBefore(since) }
      if (part != Part.Searches) {
        visitState.value = visitState.value.filterNot { gone(it.lastAt) }
        logVisits = logVisits.filterNot { gone(it.lastAt) }
        recent = recent.filterNot { gone(it.lastAt) }
        onRestart()
        // The suras read lately go with the reading: they are the latest of it.
        onForgetReading()
      }
      if (part != Part.Reading) {
        searchState.value = searchState.value.filterNot { gone(it.searchedAt) }
        logSearches = logSearches.filterNot { gone(it.searchedAt) }
        current = null
      }
      save()
    }

  fun setPaused(on: Boolean) =
    change("set_preference", buildJsonObject { put("p_key", "history.paused"); put("p_value", on) }) {
      pausedState.value = on
      logPaused = on
      if (on) onRestart()
      save()
    }

  /** Each write after the last, in order, while the account it was made for is still the one. */
  private fun enqueue(to: HistoryAccount, work: suspend () -> Unit) {
    scope.launch { writes.withLock { if (account === to) work() } }
  }

  // Sending

  /** What the phone holds for the account: a guest's history at sign-in, or what an earlier send could not. */
  private suspend fun flush(to: HistoryAccount) {
    for (visit in logVisits) send(visit, to)
    for (search in logSearches) send(search, to)
  }

  private suspend fun send(visit: Visit, to: HistoryAccount) {
    if (account !== to || pausedState.value || visitState.value.none { it.id == visit.id }) return
    val arguments =
      buildJsonObject {
        put("p_id", visit.id)
        put("p_kind", visit.kind.wire)
        put("p_ref", visit.ref)
        put("p_started_at", visit.startedAt.toString())
        put("p_last_at", visit.lastAt.toString())
        put("p_seconds", visit.seconds)
        put("p_listened", visit.listened)
        put("p_client", CLIENT)
        visit.progress?.let { put("p_progress", it) }
        visit.reached?.let { put("p_reached", it.take(40)) }
        visit.began?.let { put("p_began", it.take(40)) }
      }
    val sent = deliver(to, "record_reading", arguments)
    if (account !== to) return
    // Only the copy sent leaves: a later one of the same visit, grown since, waits its turn.
    logVisits = if (sent) logVisits.filter { it != visit } else HistoryRules.upsert(visit, logVisits, HistoryRules.GUEST_VISITS)
    save()
  }

  private suspend fun send(search: SearchEntry, to: HistoryAccount) {
    if (account !== to || pausedState.value || searchState.value.none { it.id == search.id }) return
    val arguments =
      buildJsonObject {
        put("p_id", search.id)
        put("p_query", search.query)
        put("p_scope", search.scope)
        put("p_searched_at", search.searchedAt.toString())
        put("p_client", CLIENT)
        search.opened?.let { put("p_opened", it) }
      }
    val sent = deliver(to, "record_search", arguments)
    if (account !== to) return
    logSearches = if (sent) logSearches.filter { it != search } else HistoryRules.upsert(search, logSearches, HistoryRules.GUEST_SEARCHES)
    save()
  }

  /**
   * Whether the account answered: taken, or refused outright for malformed data, either way
   * nothing to send again. False only where it could not be reached, so the next send tries again.
   */
  private suspend fun deliver(to: HistoryAccount, function: String, arguments: JsonObject): Boolean =
    try {
      to.call(function, arguments)
      true
    } catch (refused: RestException) {
      FINAL.any { refused.message.orEmpty().contains("\"code\":\"$it\"") }
    } catch (other: Exception) {
      false
    }

  // The file

  private fun clearLog() {
    logVisits = emptyList()
    logSearches = emptyList()
    recent = emptyList()
    logPaused = false
    owner = null
    tookRecents = true
  }

  private fun read() {
    val o = runCatching { store.record(KEY)?.jsonObject }.getOrNull() ?: return
    logVisits = (o["visits"] as? JsonArray).orEmpty().mapNotNull(Visit::from)
    logSearches = (o["searches"] as? JsonArray).orEmpty().mapNotNull(SearchEntry::from)
    recent = (o["recent"] as? JsonArray).orEmpty().mapNotNull(Visit::from)
    logPaused = (o["paused"] as? JsonPrimitive)?.booleanOrNull ?: false
    tookRecents = (o["took_recents"] as? JsonPrimitive)?.booleanOrNull ?: false
    owner = o.text("owner")
  }

  private fun save() {
    store.keep(
      KEY,
      buildJsonObject {
        put("visits", JsonArray(logVisits.map(Visit::json)))
        put("searches", JsonArray(logSearches.map(SearchEntry::json)))
        put("recent", JsonArray(recent.map(Visit::json)))
        put("paused", logPaused)
        put("took_recents", tookRecents)
        owner?.let { put("owner", it) }
      },
    )
  }

  companion object {
    const val KEY = "history"

    /** What this app says it is in `client`. */
    const val CLIENT = "android"

    /** Only malformed data is final; authentication and server failures keep the entry. */
    private val FINAL = listOf("22023", "23514", "22P02")
  }
}
