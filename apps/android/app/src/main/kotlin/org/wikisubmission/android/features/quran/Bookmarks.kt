package org.wikisubmission.android.features.quran

import java.time.Instant
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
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
  enum class Kind {
    /** `ref` is a verse key, "2:255". */
    @SerialName("verse") Verse,

    /** `ref` is a sura's number, "36". */
    @SerialName("chapter") Chapter,

    /** `ref` is an appendix's number, "19". */
    @SerialName("appendix") Appendix,

    /** `ref` is a Library work's slug. */
    @SerialName("work") Work,
  }

  /** When it was kept, or null where the time does not read. */
  val at: Instant? get() = runCatching { Instant.parse(createdAt) }.getOrNull()

  /** The verse it keeps, where it keeps one. */
  val verse: VerseKey? get() = if (kind == Kind.Verse) VerseKey.parse(ref) else null

  companion object {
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
 * The bookmarks a reader keeps, the latest first. A guest's stay on the device; an account's will
 * go through `set_bookmark` and `remove_bookmark` once the app signs in, each keeping the time it
 * was kept.
 */
class Bookmarks(private val store: LocalStore, private val now: () -> Instant = Instant::now) {
  private val state = MutableStateFlow(read())
  val list: StateFlow<List<Bookmark>> = state

  fun isKept(kind: Bookmark.Kind, ref: String): Boolean = state.value.any { it.kind == kind && it.ref == ref }

  /** Keeps it, or lets it go where it is kept. True when it is kept after. */
  fun toggle(kind: Bookmark.Kind, ref: String): Boolean {
    if (isKept(kind, ref)) {
      remove(kind, ref)
      return false
    }
    if (!Bookmark.isValid(kind, ref)) return false
    write(listOf(Bookmark(kind, ref, createdAt = now().toString())) + state.value)
    return true
  }

  fun remove(kind: Bookmark.Kind, ref: String) {
    write(state.value.filterNot { it.kind == kind && it.ref == ref })
  }

  private fun write(list: List<Bookmark>) {
    store.keep(KEY, json.encodeToJsonElement(list))
    state.value = list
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
    private val json = Json {
      ignoreUnknownKeys = true
      encodeDefaults = true
      // A note kept as null, as the iOS app keeps one never written, reads as none.
      coerceInputValues = true
    }
  }
}
