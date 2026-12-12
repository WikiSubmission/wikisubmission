package org.wikisubmission.android.features.notices

import java.time.Instant
import java.time.OffsetDateTime
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.backend.Rest

/** A notice's place: listed, a card at the head of Settings, or also raised once in a sheet. */
@Serializable
enum class NoticePriority {
  @SerialName("low") Low,
  @SerialName("normal") Normal,
  @SerialName("high") High,
}

/** A notice as `notices_for` answers it, as the site and the iPhone app read it. */
@Serializable
data class Notice(
  val id: String,
  val title: String,
  /** A little Markdown: links, bold, italic, paragraphs and lists. */
  val body: String,
  val priority: NoticePriority,
  @SerialName("action_label") val actionLabel: String? = null,
  @SerialName("action_href") val actionHref: String? = null,
  val dismissible: Boolean = true,
  /** When it began to show, as Postgres writes it. */
  @SerialName("starts_at") val startsAt: String,
) {
  val started: Instant? get() = runCatching { OffsetDateTime.parse(startsAt).toInstant() }.getOrNull()

  /** The call to action, when it has both its words and its link. */
  val action: Pair<String, String>? get() = if (actionLabel != null && actionHref != null) actionLabel to actionHref else null
}

/**
 * The notices this reader sees in the app, as the iPhone app's `NoticesStore`: read from
 * `notices_for` with the app's platform and version, which the server applies to each notice's
 * audience; read on launch, when who is signed in changes, and each minute while the app is in
 * front. Which ones the person has seen, closed and had raised in a sheet stay on the phone, by id:
 * an edit keeps a notice seen and closed, and never raises it again.
 */
class NoticesStore(
  private val store: LocalStore,
  private val rest: Rest,
  private val signed: suspend () -> Rest?,
  private val version: String,
) {
  /** What is read and what the person has done with it, as one state the screens follow. */
  data class Held(
    val notices: List<Notice> = emptyList(),
    val seen: Set<String> = emptySet(),
    val closed: Set<String> = emptySet(),
    val raised: Set<String> = emptySet(),
  ) {
    /** Whether a notice stands as a card at the head of Settings: normal or high, and not closed. */
    fun isCard(notice: Notice) = notice.priority != NoticePriority.Low && notice.id !in closed

    /** The cards at the head of Settings, highest priority first. */
    val cards: List<Notice> get() = notices.filter(::isCard)

    /** The count on Notices: what is not yet seen, apart from the cards already in front. */
    val unseen: Int get() = notices.count { it.id !in seen && !isCard(it) }

    /** Whether any notice is not yet seen: the dot on the bar's bell. */
    val hasUnseen: Boolean get() = notices.any { it.id !in seen }

    /**
     * The next notice of high priority to rise in a sheet over the app: not yet seen, not closed,
     * and never raised on this phone. Each rises once; its card and the dot stay.
     */
    val toRaise: Notice? get() = notices.firstOrNull { it.priority == NoticePriority.High && it.id !in seen && it.id !in closed && it.id !in raised }
  }

  private val held = MutableStateFlow(Held(seen = read(SEEN), closed = read(CLOSED), raised = read(RAISED)))
  val state: StateFlow<Held> = held

  /** Reads the notices once; a failed read keeps what was read last. */
  suspend fun load() {
    val arguments = buildJsonObject {
      put("p_platform", "android")
      put("p_app_version", version)
    }
    val read =
      runCatching {
        val rows = (signed() ?: rest).rpc("notices_for", arguments) as JsonArray
        rows.map { json.decodeFromJsonElement<Notice>(it) }
      }.getOrNull() ?: return
    // Only what still shows is kept, so the lists stay as short as what is live.
    val ids = read.map { it.id }.toSet()
    held.update { Held(read, it.seen intersect ids, it.closed intersect ids, it.raised intersect ids) }
    save()
  }

  /** Reads the notices now and again each minute while the calling job lasts. */
  suspend fun follow() {
    while (kotlin.coroutines.coroutineContext.isActive) {
      load()
      delay(REFRESH)
    }
  }

  /** Every notice shown counts as seen, as Notices opens. */
  fun markSeen() = change { it.copy(seen = it.seen + it.notices.map(Notice::id)) }

  /** The cards count as seen once Settings shows them, which clears the bell's dot. */
  fun markCardsSeen() = change { it.copy(seen = it.seen + it.cards.map(Notice::id)) }

  /** Closes a card: it leaves the head of Settings and stays under Notices, seen. */
  fun close(notice: Notice) = change { it.copy(closed = it.closed + notice.id, seen = it.seen + notice.id) }

  /** A notice has risen in its sheet, so it never rises again. */
  fun markRaised(notice: Notice) = change { it.copy(raised = it.raised + notice.id) }

  /** Back to a fresh install's: nothing seen, closed or raised. */
  fun reset() {
    held.value = Held(held.value.notices)
    save()
  }

  private fun change(step: (Held) -> Held) {
    val before = held.value
    val after = step(before)
    if (after == before) return
    held.value = after
    save()
  }

  private fun save() {
    val now = held.value
    store.keep(SEEN, json.encodeToJsonElement(now.seen.toList()))
    store.keep(CLOSED, json.encodeToJsonElement(now.closed.toList()))
    store.keep(RAISED, json.encodeToJsonElement(now.raised.toList()))
  }

  private fun read(key: String): Set<String> =
    (store.record(key) as? JsonArray).orEmpty().mapNotNull { it.jsonPrimitive.contentOrNull }.toSet()

  companion object {
    /** How often the app reads its notices again while it is in front. */
    const val REFRESH = 60_000L

    private const val SEEN = "notices.seen"
    private const val CLOSED = "notices.closed"
    private const val RAISED = "notices.raised"

    internal val json = Json { ignoreUnknownKeys = true }

    /**
     * How long a notice has shown, short, as a notification says it: now, 5m ago, 2h ago, 3d ago,
     * then the day.
     */
    fun ago(started: Instant, now: Instant, words: Ago): String {
      val seconds = (now.epochSecond - started.epochSecond).coerceAtLeast(0)
      return when {
        seconds < 60 -> words.now
        seconds < 3600 -> words.minutes(seconds / 60)
        seconds < 86_400 -> words.hours(seconds / 3600)
        seconds < 604_800 -> words.days(seconds / 86_400)
        else -> words.day(started)
      }
    }
  }

  /** The words `ago` is said in, from the app's strings. */
  class Ago(val now: String, val minutes: (Long) -> String, val hours: (Long) -> String, val days: (Long) -> String, val day: (Instant) -> String)
}

/**
 * What's New (`docs/Features/whats-new.md`): what a version of the app brought, written on the
 * dashboard as an edition of a few features, as the iPhone app's `WhatsNewStore`. The five newest
 * this build may see stand in Notices, the bell's dot on them until the newest is seen, and every
 * one is kept under All updates at their foot. Read from `whats_new_for` for the Android app and
 * kept on the phone, so Notices holds them offline. Which version was last seen stays on the
 * phone: an edition edited after it was seen is not new again.
 */
class WhatsNewStore(
  private val store: LocalStore,
  private val rest: Rest,
  private val signed: suspend () -> Rest?,
  /** This build's version name. */
  val build: String,
  /** Whether the person has been through the welcome, read once as the store is made. */
  onboarded: Boolean,
) {
  @Serializable
  data class Feature(
    val id: String,
    val title: String,
    val body: String,
    /** The iPhone app's symbol by name; Android draws the sparkle where there is no picture. */
    val symbol: String = "",
    @SerialName("image_url") val imageUrl: String? = null,
    /** A page on the site, opened as the app's own screen where it has one. */
    val href: String? = null,
  )

  @Serializable
  data class Edition(
    val id: String,
    val version: String,
    /** A line under the edition's features; empty for none. */
    val title: String = "",
    /** Null for a draft, which the server gives a developer alone. */
    @SerialName("published_at") val publishedAt: String? = null,
    val features: List<Feature> = emptyList(),
  ) {
    val isDraft: Boolean get() = publishedAt == null
  }

  data class Held(val editions: List<Edition>, val seen: String?)

  private val held =
    MutableStateFlow(
      Held(
        (store.record(EDITIONS) as? JsonArray)?.let { runCatching { NoticesStore.json.decodeFromJsonElement<List<Edition>>(it) }.getOrNull() }.orEmpty(),
        (store.record(SEEN) as? JsonPrimitive)?.contentOrNull,
      ),
    )
  val state: StateFlow<Held> = held

  init {
    // A new install has nothing new to be told: the build it came with counts as seen, so the
    // first dot is for the first update after it.
    if (held.value.seen == null && !onboarded) {
      store.keep(SEEN, JsonPrimitive(build))
      held.update { it.copy(seen = build) }
    }
  }

  /** The edition not yet seen, which puts the dot on the bell. */
  fun pending(now: Held = held.value): Edition? = WhatsNew.next(now.editions, build, now.seen)

  /** The newest edition this build may see, seen or not, which Notices counts seen as it opens. */
  fun newest(now: Held = held.value): Edition? = WhatsNew.next(now.editions, build, null)

  /** The editions Notices holds: the newest this build may see, newest first. */
  fun recent(now: Held = held.value): List<Edition> = WhatsNew.recent(now.editions, build, SHOWN_IN_NOTICES)

  /** Reads the editions once; a failed read keeps what was read last. */
  suspend fun load() {
    val arguments = buildJsonObject {
      put("p_platform", "android")
      put("p_app_version", build)
    }
    val read =
      runCatching {
        NoticesStore.json.decodeFromJsonElement<List<Edition>>((signed() ?: rest).rpc("whats_new_for", arguments))
      }.getOrNull() ?: return
    val editions = read.filter { !WhatsNew.isNewer(it.version, build) }
    held.update { it.copy(editions = editions) }
    // The drafts are a developer's and are read fresh; only what is published is kept.
    store.keep(EDITIONS, NoticesStore.json.encodeToJsonElement(editions.filter { !it.isDraft }))
  }

  /** An edition was shown, in Notices or under All updates: nothing at or under its version is new. */
  fun markSeen(edition: Edition) {
    if (edition.isDraft || !WhatsNew.isNewer(edition.version, held.value.seen)) return
    store.keep(SEEN, JsonPrimitive(edition.version))
    held.update { it.copy(seen = edition.version) }
  }

  /** All updates showed them all: the newest published one counts as seen. */
  fun markAllSeen() {
    held.value.editions.firstOrNull { !it.isDraft }?.let(::markSeen)
  }

  companion object {
    /** How many editions Notices holds before the way to every one. */
    const val SHOWN_IN_NOTICES = 5

    private const val EDITIONS = "whats_new.editions"
    private const val SEEN = "whats_new.seen"
  }
}

/** The rules of which edition is new, apart from the store so they are tested alone. */
object WhatsNew {
  /** A version's three numbers, from its leading digits ("4.5" is 4.5.0); null where it has none. */
  fun parts(version: String?): List<Int>? {
    val numbers =
      version?.trim()?.takeWhile { it.isDigit() || it == '.' }?.split('.')?.take(3)?.mapNotNull { it.toIntOrNull() }.orEmpty()
    if (numbers.isEmpty()) return null
    return numbers + List(3 - numbers.size) { 0 }
  }

  /** Whether a version stands above another; anything stands above none. */
  fun isNewer(version: String, than: String?): Boolean {
    val a = parts(version) ?: return false
    val b = parts(than) ?: return true
    return compare(a, b) > 0
  }

  /**
   * The one edition that is new: the newest published one with a feature, at or under the build's
   * version and above the version last shown (any, where `seen` is null).
   */
  fun next(editions: List<WhatsNewStore.Edition>, build: String, seen: String?): WhatsNewStore.Edition? =
    open(editions, build, seen).maxWithOrNull { a, b -> compare(parts(a.version)!!, parts(b.version)!!) }

  /** The `count` newest editions a build may see, seen or not, newest first. */
  fun recent(editions: List<WhatsNewStore.Edition>, build: String, count: Int): List<WhatsNewStore.Edition> =
    open(editions, build, null).sortedWith { a, b -> compare(parts(b.version)!!, parts(a.version)!!) }.take(count)

  private fun open(editions: List<WhatsNewStore.Edition>, build: String, seen: String?): List<WhatsNewStore.Edition> {
    val built = parts(build) ?: return emptyList()
    return editions.filter { edition ->
      val version = parts(edition.version)
      !edition.isDraft && edition.features.isNotEmpty() && version != null && compare(version, built) <= 0 && isNewer(edition.version, seen)
    }
  }

  private fun compare(a: List<Int>, b: List<Int>): Int {
    for (i in 0 until 3) if (a[i] != b[i]) return a[i].compareTo(b[i])
    return 0
  }
}
