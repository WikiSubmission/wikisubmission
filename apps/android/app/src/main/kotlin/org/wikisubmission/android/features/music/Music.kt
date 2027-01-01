package org.wikisubmission.android.features.music

import java.io.File
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.temporal.ChronoUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.features.player.PlayItem
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens

/** A genre a track is filed under. */
data class Genre(val id: String, val slug: String, val name: String) {
  fun siteUrl(site: String): String = "${site.trimEnd('/')}/music/$slug"
}

/** An artist, with a picture and a bio and a page of their own, as the iOS app's `Artist`. */
data class Artist(val id: String, val slug: String, val name: String, val bio: String, val picture: String?) {
  fun siteUrl(site: String): String = "${site.trimEnd('/')}/music/artist/$slug"
}

/** A part of a track's lyrics: what it is called, where a line in brackets names it, and its words. */
data class LyricsPart(val name: String?, val words: String)

/** A line that only names the part beneath it, "[Chorus]". */
private val PART_NAME = Regex("""\s*\[\s*([^\[\]]*[^\[\]\s])\s*\]\s*""")

/**
 * A published track, as the iOS app's `Track` and the site's `music-catalog.ts` read it: by one
 * artist or more in their order, filed under at most one genre, its recording and its cover in the
 * public `music` bucket.
 */
data class Track(
  val id: String,
  val slug: String,
  val title: String,
  val released: String?,
  val featured: Boolean,
  val audio: String?,
  val cover: String?,
  val duration: Double?,
  val lyrics: String,
  val genre: Genre?,
  /** Who it is by, in its order; the first leads. */
  val artists: List<Artist>,
  /** The addresses it had before it was renamed. */
  val formerSlugs: List<String> = emptyList(),
) {
  /** Whether an address names it, its own or one from before it was renamed. */
  fun answersTo(address: String): Boolean = slug == address || address in formerSlugs

  /** "Yusuf", "Yusuf & Sami", "Yusuf, Sami & Zain", as the site's `creditLine`. */
  val credit: String get() = creditLine(artists.map { it.name })

  /** Its cover, or its first artist's picture. */
  val artwork: String? get() = cover ?: artists.firstNotNullOfOrNull { it.picture }

  val hasLyrics: Boolean get() = lyrics.isNotBlank()

  /**
   * Its lyrics in the parts their bracketed lines name ("[Chorus]", which is not sung), as the
   * site's `lyricsParts` splits them. Words before the first name are a part without one.
   */
  val lyricsParts: List<LyricsPart>
    get() {
      val parts = mutableListOf<Pair<String?, MutableList<String>>>(null to mutableListOf())
      for (line in lyrics.lines()) {
        val name = PART_NAME.matchEntire(line)?.groupValues?.get(1)
        if (name != null) parts += name to mutableListOf() else parts.last().second += line
      }
      return parts
        .map { (name, lines) -> LyricsPart(name, lines.joinToString("\n").trim()) }
        .filter { it.name != null || it.words.isNotEmpty() }
    }

  val year: String? get() = released?.take(4)

  /** Released in the last week, as its row marks it: today counts, a day to come does not. */
  fun isNew(today: LocalDate = LocalDate.now(ZoneOffset.UTC)): Boolean {
    val day = released?.let { runCatching { LocalDate.parse(it.take(10)) }.getOrNull() } ?: return false
    val age = ChronoUnit.DAYS.between(day, today)
    return age in 0..7
  }

  fun siteUrl(site: String): String = "${site.trimEnd('/')}/music/track/$slug"

  /** The name its recording is saved under: the track's, as the site's `saveHref`. */
  val fileName: String
    get() {
      val name = title.replace(Regex("[\\\\/:*?\"<>|\\s]+"), " ").trim().ifEmpty { "Track" }
      val ending = audio?.substringAfterLast('/')?.substringAfterLast('.', "").orEmpty()
      return if (ending.isEmpty()) name else "$name.$ending"
    }

  /** The track as the player holds it; null where it has no recording. */
  val item: PlayItem? get() = audio?.let { PlayItem(id, title, credit, it, artwork = artwork) }

  companion object {
    fun creditLine(names: List<String>): String =
      if (names.size < 3) names.joinToString(" & ") else names.dropLast(1).joinToString(", ") + " & " + names.last()
  }
}

/**
 * A tone for what has no picture of its own (an artist, a track, a genre), read from its id so it
 * is the same everywhere: the site's `geometryFor` pick, FNV-1a over the id's UTF-16 units and the
 * tone from bits 8 and up, as the iOS app's `ChapterTile.tone(seed:)`.
 */
fun seedTone(seed: String): Tone {
  var hash = 2_166_136_261u
  for (unit in seed) {
    hash = hash xor unit.code.toUInt()
    hash *= 16_777_619u
  }
  return SEEDED[((hash shr 8) % SEEDED.size.toUInt()).toInt()]
}

/** The site's `GEOMETRY_TONES`, in its order. */
private val SEEDED: List<Tone> = WSTokens.Color.run { listOf(tileIndigo, tileTeal, tileSage, tileAmber, tileRose, tilePlum) }

/**
 * The catalog, read once a launch and again each time Music's front comes onto the screen
 * (`engaged`), and shared, as the iOS app's `Music`: every published track the newest first, the
 * genres with a track, and the artists of the tracks in the contributors' order. The last copy
 * read is kept in a file (`kept`), so the lists open with no connection; a track still needs the
 * network to play.
 */
class MusicCatalog(
  private val tables: Tables,
  private val storage: String,
  private val kept: File,
  private val naming: ((String) -> Tables)? = null,
) {
  /** Unlisted tracks a link has opened: on no list, and found here by the player. */
  private val linked = java.util.concurrent.ConcurrentHashMap<String, Track>()
  private val state = MutableStateFlow<Load<List<Track>>>(Load.Waiting)
  val tracks: StateFlow<Load<List<Track>>> = state
  private val genreState = MutableStateFlow<List<Genre>>(emptyList())
  val genres: StateFlow<List<Genre>> = genreState
  private val artistState = MutableStateFlow<List<Artist>>(emptyList())
  val artists: StateFlow<List<Artist>> = artistState
  private val reading = Mutex()

  suspend fun load(again: Boolean = false) =
    reading.withLock {
      if (state.value is Load.Ready && !again) return@withLock
      if (state.value !is Load.Ready) readKept()?.let(::take)
      val read = Load.of {
        val tracks = tables.rows(
          "music_tracks",
          "select" to COLUMNS,
          "published" to "eq.true",
          "order" to "released.desc.nullslast,created_at.desc",
        )
        val genres = runCatching { tables.rows("music_genres", "select" to "id,slug,name", "order" to "position,name") }.getOrDefault(JsonArray(emptyList()))
        val artists = runCatching { tables.rows("music_artists", "select" to "id,slug,name,bio,image_path", "order" to "position,name") }.getOrDefault(JsonArray(emptyList()))
        JsonObject(mapOf("tracks" to tracks, "genres" to genres, "artists" to artists))
      }
      when (read) {
        is Load.Ready -> {
          take(read.value)
          withContext(Dispatchers.IO) { runCatching { kept.parentFile?.mkdirs(); kept.writeText(read.value.toString()) } }
        }
        is Load.Failed -> if (state.value !is Load.Ready) state.value = read
        Load.Waiting -> Unit
      }
    }

  /**
   * The catalog read again as the reader turns to Music, once the launch's own read has landed,
   * as the iOS app's `Music.engaged`: a track published since shows without a restart. A read
   * that fails leaves the lists as they stand.
   */
  suspend fun engaged() {
    if (state.value is Load.Ready && !reading.isLocked) load(again = true)
  }

  private suspend fun readKept(): JsonObject? =
    withContext(Dispatchers.IO) { runCatching { Json.parseToJsonElement(kept.readText()) as? JsonObject }.getOrNull() }

  /** The rows as the lists hold them: the genres and artists in the contributors' order, each only where a track has it. */
  private fun take(read: JsonObject) {
    val rows = (read["tracks"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonObject)?.let(::track) }
    val filed = rows.mapNotNull { it.genre?.id }.toSet()
    genreState.value = (read["genres"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonObject)?.let(::genre) }.filter { it.id in filed }
    val credited = rows.flatMap { t -> t.artists.map { it.slug } }.toSet()
    artistState.value = (read["artists"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonObject)?.let(::artist) }.filter { it.slug in credited }
    state.value = Load.Ready(rows)
  }

  fun track(id: String): Track? = (state.value as? Load.Ready)?.value?.firstOrNull { it.id == id } ?: linked[id]

  /** The unlisted track an address names, which the database gives only to a request naming it. */
  suspend fun unlisted(slug: String): Track? {
    if (!slug.matches(Regex("[a-z0-9-]+"))) return null
    val named = naming?.invoke(slug) ?: return null
    val rows = runCatching { named.rows("music_tracks", "select" to COLUMNS, "or" to "(slug.eq.$slug,former_slugs.cs.{$slug})", "limit" to "1") }.getOrNull()
    val track = (rows?.firstOrNull() as? JsonObject)?.let(::track) ?: return null
    linked[track.id] = track
    return track
  }

  fun artist(slug: String): Artist? = artists.value.firstOrNull { it.slug == slug }

  fun genre(slug: String): Genre? = genres.value.firstOrNull { it.slug == slug }

  /** The artists of a list of tracks, each once, in the contributors' order. */
  fun artists(list: List<Track>): List<Artist> {
    val slugs = list.flatMap { t -> t.artists.map { it.slug } }.toSet()
    return artists.value.filter { it.slug in slugs }
  }

  /** The genres of a list of tracks, in the contributors' order, each with how many it holds. */
  fun genres(list: List<Track>): List<Genre> {
    val held = list.mapNotNullTo(HashSet()) { it.genre?.id }
    return genres.value.filter { it.id in held }
  }

  private fun public(path: String?): String? = path?.let { "${storage.trimEnd('/')}/storage/v1/object/public/music/$it" }

  private fun genre(o: JsonObject): Genre? {
    val id = o.text("id") ?: return null
    return Genre(id, o.text("slug").orEmpty(), o.text("name").orEmpty())
  }

  private fun artist(o: JsonObject): Artist? {
    val id = o.text("id") ?: return null
    return Artist(id, o.text("slug").orEmpty(), o.text("name").orEmpty(), o.text("bio").orEmpty(), public(o.text("image_path")))
  }

  private fun track(o: JsonObject): Track? {
    val id = o.text("id") ?: return null
    val credits = (o["credits"] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }
      .sortedBy { it["position"]?.takeIf { p -> p !is JsonNull }?.jsonPrimitive?.intOrNull ?: 0 }
      .mapNotNull { (it["artist"] as? JsonObject)?.let(::artist) }
    return Track(
      id = id,
      slug = o.text("slug").orEmpty(),
      title = o.text("title").orEmpty(),
      released = o.text("released"),
      featured = o.value("featured")?.booleanOrNull ?: false,
      audio = public(o.text("audio_path")),
      cover = public(o.text("cover_path")),
      duration = o.value("duration")?.doubleOrNull,
      lyrics = o.text("lyrics").orEmpty(),
      genre = (o["genre"] as? JsonObject)?.let(::genre),
      artists = credits,
      formerSlugs = (o["former_slugs"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull },
    )
  }

  companion object {
    private const val COLUMNS =
      "id,slug,former_slugs,title,released,featured,audio_path,cover_path,duration,lyrics,genre:music_genres(id,slug,name),credits:music_track_artists(position,artist:music_artists(id,slug,name,bio,image_path))"
  }
}

private fun JsonObject.value(name: String) = this[name]?.takeIf { it !is JsonNull }?.jsonPrimitive

private fun JsonObject.text(name: String): String? = value(name)?.contentOrNull

private fun JsonArray?.orEmpty(): List<JsonElement> = this ?: emptyList()
