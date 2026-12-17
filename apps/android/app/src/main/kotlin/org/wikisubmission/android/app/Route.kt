package org.wikisubmission.android.app

import java.net.URI
import java.net.URLDecoder
import org.wikisubmission.android.features.daily.DailyCalendar
import org.wikisubmission.android.features.quran.NoteReference
import org.wikisubmission.android.features.quran.VerseKey

/**
 * A place in the app, named by its address on the site, so a tap, a shared link and a row name a
 * place the same way, as the iOS app's `Route` does. A path with no screen here is null and opens
 * on the site.
 */
sealed interface Route {
  /** The Quran's front. */
  data object Quran : Route

  /** A sura, landing on a verse where one is named. */
  data class Sura(val chapter: Int, val verse: Int? = null) : Route

  data object Bookmarks : Route

  /** History, on its searches where `searches`. */
  data class History(val searches: Boolean = false) : Route

  /** The introduction and every appendix, as the site's `quran/appendices`. */
  data object Appendices : Route

  /** The Daily reading, on a day where one is named (yyyy-mm-dd). */
  data class Daily(val day: String? = null) : Route

  /** A topic of the Library, a theme or a figure, by its slug: its page. */
  data class Topic(val slug: String) : Route

  /** Every subject, found by name; it has no address of its own. */
  data object Topics : Route

  /** The introduction (`appendix` null) or an appendix, landing on a block where one is named. */
  data class Document(val appendix: Int?, val block: Int? = null) : Route

  /** The Library, or a section of it, on a series where one is named. */
  data class Library(val section: String? = null, val series: String? = null) : Route

  /** A work of the Library, at a page of its PDF, a moment of its recording or a part of its text. */
  data class Work(val slug: String, val page: Int? = null, val at: Int? = null, val part: Int? = null) : Route

  /** Music's front. */
  /** Every community, physical and online. */
  data object Communities : Route

  /** A community, or a vicinity's places, which live at the same address. */
  data class Community(val id: String) : Route

  /**
   * The person's own permissions, where a notification of one leads (`/dashboard/member/access`);
   * the rest of the dashboard is the site's.
   */
  data object Access : Route

  data object Music : Route

  /** A track, played from every track with Now Playing open, as the site's track page. */
  data class Track(val slug: String) : Route

  data class Artist(val slug: String) : Route

  data class Genre(val slug: String) : Route

  data object Tracks : Route

  data object Favorites : Route

  /**
   * SubmissionAI's chat, `draft` standing in its field, never sent for the reader; or a kept
   * `conversation` carried on. A new chat may open in a `scope`, with the field focused
   * (`typing`), or about one Library `work` (its id and `workTitle`), one `verse` or one `sura`;
   * or on a search's overview as its first answer (`opening`), for a follow-up.
   */
  data class Chat(
    val draft: String? = null,
    val conversation: java.util.UUID? = null,
    val scope: String? = null,
    val typing: Boolean = false,
    val work: String? = null,
    val workTitle: String? = null,
    val verse: VerseKey? = null,
    val sura: Int? = null,
    val opening: org.wikisubmission.android.features.assistant.AssistantClient.Opening? = null,
  ) : Route

  /** The account's kept chats with SubmissionAI. */
  data object Chats : Route

  /** The Practices room at its front: the prayer times for the kept city. */
  data object Practices : Route

  /** The month of fasting, which asks for a city where none is kept. */
  data object Fasting : Route

  /** Search, run on a query: an old site's address (`oldSite`). */
  data class Search(val query: String) : Route

  /** Whether it is one of Music's, which opens in the Music room. */
  val inMusic: Boolean get() = this is Music || this is Track || this is Artist || this is Genre || this is Tracks || this is Favorites

  companion object {
    /** The site's hosts: the bare domain, `www.`, and `web.`, its first host. */
    val hosts = setOf("wikisubmission.org", "www.wikisubmission.org", "web.wikisubmission.org")

    /**
     * The route a path on the site names, with its query and fragment, or null where this build
     * has no screen for it. Every public page in `packages/site/src/app-links.json` is tested
     * against this. A trailing slash does not count.
     */
    fun of(path: String): Route? {
      val fragment = path.substringAfter('#', "").ifEmpty { null }
      val query = path.substringBefore('#').substringAfter('?', "")
      // Read decoded, as a path's own characters: the old site's `/quran/2%205` is `2 5`.
      val parts = path.substringBefore('#').substringBefore('?').split('/').filter { it.isNotEmpty() }.map { decode(it.replace("+", "%2B")) }
      val values = query.split('&').filter { it.isNotEmpty() }.map {
        decode(it.substringBefore('=')) to decode(it.substringAfter('=', ""))
      }
      fun value(name: String) = values.firstOrNull { it.first == name }?.second
      // A file the site serves (a sitemap, a download) is never a screen.
      if (parts.lastOrNull()?.contains('.') == true) return null
      if (parts.firstOrNull() == "music") return music(parts)
      if (parts.firstOrNull() == "library") {
        return when {
          parts.size >= 3 && parts[1] == "work" ->
            Work(parts[2], value("page")?.toIntOrNull(), value("t")?.toIntOrNull(), (value("part") ?: value("at"))?.toIntOrNull())
          // A work's file and its captions are downloads, not sections.
          parts.size >= 2 && parts[1] in setOf("file", "captions") -> null
          else -> Library(parts.getOrNull(1), parts.getOrNull(2))
        }
      }
      if (parts.firstOrNull() == "practices") {
        // A place looked up on the site (`?q=Cairo`) has no screen here: the app would show the
        // person's own city instead, so it opens on the site.
        if (!value("q").isNullOrEmpty()) return null
        // The old site's `/practices/ramadan` is the fasting month.
        return if (parts.getOrNull(1) in setOf("fasting", "ramadan")) Fasting else Practices
      }
      if (parts.firstOrNull() == "dashboard") return if (parts == listOf("dashboard", "member", "access")) Access else null
      if (parts.firstOrNull() == "communities") {
        // A region's page and the groups online open the list, which holds them, as the iOS app's router has it.
        return if (parts.size >= 2 && parts[1] !in setOf("online", "areas")) Community(parts[1]) else Communities
      }
      // The site's own address for a topic; `/quran/topics/x` is where it was, which links keep.
      if (parts.firstOrNull() == "topics") return parts.getOrNull(1)?.let(::Topic)
      if (parts.firstOrNull() != "quran") return null

      // The site's sheets over the reader: the chat, with the question it was asked to hold, and
      // a verse's own, which lands on the verse.
      val open = values.filter { it.first == "open" }.map { it.second }
      if ("chat" in open) return Chat(value("ask")?.ifBlank { null })
      open.firstNotNullOfOrNull(::verseSheet)?.let { return it }
      // The old site's search, `/quran?q=`.
      if (parts.size < 2) return oldSite(value("q")) ?: Quran

      val sura = parts[1].toIntOrNull()
      return when {
        parts[1] == "chapters" -> Quran
        parts[1] == "bookmarks" -> Bookmarks
        parts[1] == "history" && parts.size == 2 -> History(value("view") == "searches")
        parts[1] == "daily" && parts.size == 2 -> Daily(value("day")?.takeIf(DailyCalendar::isDay))
        parts[1] == "daily" && parts.size == 3 -> parts[2].takeIf(DailyCalendar::isDay)?.let { Daily(it) }
        // The site's `?block=` lands on a passage a search found.
        parts[1] == "introduction" && parts.size == 2 -> Document(null, value("block")?.toIntOrNull())
        parts[1] == "appendices" && parts.size == 2 -> Appendices
        // A topic's page; the list of topics has no address the app claims.
        parts[1] == "topics" && parts.size == 3 -> Topic(parts[2])
        parts[1] == "appendices" && parts.size == 3 ->
          parts[2].toIntOrNull()?.takeIf { it in 1..NoteReference.APPENDIX_COUNT }?.let { Document(it, value("block")?.toIntOrNull()) }
        sura != null && sura in 1..114 -> {
          // The old site's `/quran/2/255`, the site's `?verse=`, then a fragment.
          val verse = parts.getOrNull(2)?.toIntOrNull() ?: value("verse")?.toIntOrNull() ?: fragment?.toIntOrNull()
          Sura(sura, verse?.takeIf { it in 1..VerseKey.count(sura) })
        }
        // The app claims every `/quran/` path of one to three characters for a sura; the old
        // site's query in one lands where it pointed, and any other opens the Quran's front,
        // since the browser would hand it straight back.
        parts[1].length <= 3 -> oldSite(parts[1]) ?: Quran
        else -> null
      }
    }

    /** The route a link names: one of the site's own, on a host that is the site's. */
    fun of(link: URI, siteHost: String?): Route? {
      val host = link.host?.lowercase() ?: return null
      if (host !in hosts && host != siteHost?.lowercase()) return null
      val path = buildString {
        append(link.rawPath.orEmpty())
        link.rawQuery?.let { append('?').append(it) }
        link.rawFragment?.let { append('#').append(it) }
      }
      return if (path.isEmpty() || path == "/") null else of(path)
    }

    /** Music's pages as the site names them; any other is a genre's, as the iOS app's router reads them. */
    private fun music(parts: List<String>): Route =
      when {
        parts.size == 1 -> Music
        parts[1] == "artist" -> parts.getOrNull(2)?.let(::Artist) ?: Music
        parts[1] == "track" -> parts.getOrNull(2)?.let(::Track) ?: Music
        parts[1] == "favorites" -> Favorites
        parts[1] == "tracks" -> Tracks
        else -> Genre(parts[1])
      }

    /**
     * The old reader's query, as the iOS app's `OldSiteLinks.swift` reads it: a verse (or the
     * first of a range) in its sura, anything else a search; null for nothing or a bare number.
     * When the old addresses no longer matter, this and its calls go together.
     */
    fun oldSite(raw: String?): Route? {
      val text = raw?.trim().orEmpty()
      if (text.isEmpty() || text.all(Char::isDigit)) return null
      Regex("""(\d{1,3})[\s:](\d{1,3})(?:-\d{1,3})?""").matchEntire(text)?.let { m ->
        val chapter = m.groupValues[1].toInt()
        if (chapter in 1..114) {
          val verse = m.groupValues[2].toInt().takeIf { it in 1..VerseKey.count(chapter) }
          return Sura(chapter, verse)
        }
      }
      return Search(text)
    }

    /** A verse's sheet as the site names it in `open`: `verse:2:255`. */
    private fun verseSheet(value: String): Sura? {
      val parts = value.split(':')
      if (parts.size != 3 || parts[0] != "verse") return null
      val chapter = parts[1].toIntOrNull()?.takeIf { it in 1..114 } ?: return null
      val verse = parts[2].toIntOrNull()?.takeIf { it in 1..VerseKey.count(chapter) } ?: return null
      return Sura(chapter, verse)
    }

    private fun decode(text: String): String = runCatching { URLDecoder.decode(text, "UTF-8") }.getOrDefault(text)
  }
}
