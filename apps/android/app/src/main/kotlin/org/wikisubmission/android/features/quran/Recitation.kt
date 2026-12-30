package org.wikisubmission.android.features.quran

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.serialization.json.intOrNull
import android.content.Context
import androidx.compose.runtime.staticCompositionLocalOf
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.features.player.PlayItem
import org.wikisubmission.android.features.player.Player

/**
 * A voice the Quran is recited in, as the iOS app's `Reciter` (`quran_reciters`): its name, the
 * shorter one shown where there is one, the language it recites in ("arabic" or a translation's
 * column), whether it is still being recorded, some verses with no file yet, their picture where the
 * dashboard gave one, and whether theirs is the voice heard until a reader chooses another.
 */
data class Reciter(
  val id: String,
  val name: String,
  val shortName: String?,
  val language: String,
  val inProgress: Boolean,
  val picturePath: String? = null,
  val isDefault: Boolean = false,
) {
  val picture: String? get() = picturePath?.let { "${AppConfig.supabaseUrl.trimEnd('/')}/storage/v1/object/public/quran-reciters/$it" }

  val shown: String get() = shortName?.takeIf { it.isNotEmpty() } ?: name

  /** The language's name ("Arabic", "English"), as the player names it. */
  fun languageLabel(arabic: String): String =
    if (language == "arabic") arabic else Translation.of(language)?.label ?: language.replaceFirstChar { it.uppercase() }

  companion object {
    const val COLUMNS = "id,name,short_name,language,in_progress,picture_path,is_default"

    fun from(row: JsonObject): Reciter {
      fun text(name: String) = row[name]?.jsonPrimitive?.contentOrNull
      return Reciter(
        id = text("id").orEmpty(),
        name = text("name").orEmpty(),
        shortName = text("short_name"),
        language = text("language").orEmpty(),
        inProgress = row["in_progress"]?.jsonPrimitive?.booleanOrNull == true,
        // SQLite answers a quoted column that an older pack lacks with its own name, never a path.
        picturePath = text("picture_path")?.takeIf { '/' in it },
        isDefault = row["is_default"]?.jsonPrimitive?.booleanOrNull == true,
      )
    }
  }
}

/**
 * What a recitation has recorded of one sura, as the iOS app's `Recitation.Recorded`: the verses
 * with a file, the Basmalah as verse 0.
 */
data class Recorded(val chapter: Int, val verses: List<Int>) {
  /** The numbered verses among them, which a count of the sura's verses is set against. */
  val numbered: Int get() = verses.count { it > 0 }

  companion object {
    fun from(row: JsonObject): Recorded? {
      val chapter = row["chapter_number"]?.jsonPrimitive?.intOrNull ?: return null
      val verses = (row["verses"] as? kotlinx.serialization.json.JsonArray)?.mapNotNull { it.jsonPrimitive.intOrNull }.orEmpty()
      return Recorded(chapter, verses)
    }
  }
}

/**
 * Whose own sheet is up (`ReciterSheet`), and the sura the reader had open where the list of
 * voices was the reader's own, which a voice played from the sheet starts at while nothing is
 * recited.
 */
data class Described(val reciter: Reciter, val sura: Int? = null)

/**
 * A sura recited verse by verse, as the iOS app's `Recitation` and the site's reader recite it:
 * the Basmalah, verse 0, first where the sura opens with one, then every verse; at its end the
 * next sura, or the same again when the reader has it repeat, and after the last sura nothing.
 */
class Recitation(private val context: Context, val player: Player, private val catalog: Catalog, private val settings: ReaderSettings) {
  /** The sura being recited, which the next is counted from. */
  private var sura = 1

  /** The voices published, none until read; recitation is offered only once there are some. */
  val reciters get() = catalog.reciters

  fun reciter(id: String): Reciter? = catalog.reciter(id)

  /**
   * Whose own sheet is up (`ReciterSheet`), set by the info button beside a voice and raised at
   * the app's root, over whatever holds the list of voices; null while none is.
   */
  val described = MutableStateFlow<Described?>(null)

  suspend fun loadReciters() = catalog.loadReciters()

  /** A new voice restarts the verse being recited in it, as the site's and the iOS app's do. */
  fun restart() {
    val key = player.now.value.current?.verse ?: return
    play(key.chapter, maxOf(1, key.verse))
  }

  /**
   * Takes a voice from its own sheet and recites in it, as the iOS app's list of voices does.
   * One in progress plays the verses it has from a sura on (the first recorded where null). A
   * whole one takes up the verse being recited, from its start where the voice is new and from
   * where it stood paused where it is the same; with nothing recited it starts `sura`, the
   * reader's own, or the book. Answers the sura the reader should open, null where it stays.
   */
  fun take(voice: Reciter, suras: List<Recorded>?, from: Int? = null, sura: Int? = null): Int? {
    val same = settings.choices.value.reciter == voice.id
    if (!same) settings.update { it.reciting(voice) }
    if (!suras.isNullOrEmpty()) {
      playRecorded(suras, from)
      return from ?: suras.first().chapter
    }
    val now = player.now.value
    if (now.current?.verse == null) {
      play(sura ?: 1)
      return if (sura == null) 1 else null
    }
    if (!same) restart() else if (!now.playing) player.toggle()
    return null
  }

  /** Plays sura `chapter` from `verse` in the reciter chosen; verse 1 starts at the Basmalah where there is one. */
  fun play(chapter: Int, from: Int = 1) {
    val items = items(chapter)
    val opens = catalog.chapter(chapter)?.opensWithBasmalah == true
    val start = if (from == 1 && opens) 0 else items.indexOfFirst { it.id == "$chapter:$from" }.coerceAtLeast(0)
    sura = chapter
    player.play(items, start, then = ::following)
  }

  /**
   * Plays only the verses recorded, from sura `chapter` (the first recorded where null) on through
   * every recorded sura after it, so a recitation in progress is heard without its gaps, as the
   * iOS app's `playRecorded`.
   */
  fun playRecorded(suras: List<Recorded>, from: Int? = null) {
    val start = from?.let { c -> suras.indexOfFirst { it.chapter == c } }?.takeIf { it >= 0 } ?: 0
    val first = suras.getOrNull(start) ?: return
    val rest = ArrayDeque(suras.drop(start + 1))
    sura = first.chapter
    player.play(items(first.chapter, first.verses), 0) {
      val next = rest.removeFirstOrNull() ?: return@play null
      sura = next.chapter
      items(next.chapter, next.verses)
    }
  }

  /** What follows a sura's end: the one after it, or the same again while it repeats. */
  private fun following(): List<PlayItem>? {
    val next = if (settings.choices.value.repeats) sura else sura + 1
    if (next > LAST_SURA) return null
    sura = next
    return items(next)
  }

  /** A sura's verses as the player's items, each named and filed as the iOS app's are, or only those named in `only`. */
  fun items(chapter: Int, only: List<Int>? = null): List<PlayItem> {
    val named = catalog.chapter(chapter) ?: return emptyList()
    val id = settings.choices.value.reciter
    val reciter = catalog.reciter(id)
    val first = if (named.opensWithBasmalah) 0 else 1
    val base = AppConfig.supabaseUrl.trimEnd('/')
    val verses = (first..named.verseCount).let { all -> only?.filter { it in all } ?: all.toList() }
    return verses.map { verse ->
      val key = VerseKey(chapter, verse)
      PlayItem(
        id = key.toString(),
        title = context.getString(R.string.verse_named, key.toString()),
        subtitle = reciter?.shown.orEmpty(),
        uri = "$base/storage/v1/object/public/quran-audio/$id/$chapter-$verse.mp3",
        album = context.getString(R.string.sura_number, chapter),
        // The sura's cover is every one of its verses' artwork, as an album's is its tracks'.
        artwork = "asset:///cover-sura-$chapter-1200x1600.webp",
        skipsWhenMissing = reciter?.inProgress == true,
      )
    }
  }

  private companion object {
    const val LAST_SURA = 114
  }
}

/** The recitation and its player, which the reader, a verse's sheet and the frame's mini player share. */
val LocalRecitation = staticCompositionLocalOf<Recitation> { error("No recitation provided") }

/** Who recites until the dashboard's default has been read once. */
const val DEFAULT_RECITER = "english-callum"
