package org.wikisubmission.android.features.library

import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.MutableStateFlow
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.android.offline.reading

/**
 * `library_shelves`: a section (no parent) or a series within one, each sorting its works its own
 * way (`sort`), shown on the Library and the pages that lead to it (`visible`), on the Library's
 * own pages alone (`reduced`), or nowhere (`hidden`), as the iOS app's `LibraryShelf`.
 */
data class LibraryShelf(
  val id: String,
  val parentId: String?,
  val slug: String,
  val title: String,
  val description: String,
  val position: Int,
  val sort: String,
  val visibility: String,
  /**
   * What the shelf's cards say under a title (`library_shelves.card_line`, set on the shelf's sheet
   * on the dashboard): `auto`, `author`, `date`, `publisher`, `kind` or `none`. A series on `auto`
   * takes its section's (`LibrarySection.cardLine`).
   */
  val cardLine: String = "auto",
) {
  /** Whether the Library's own pages show it. */
  val listed: Boolean get() = visibility != "hidden"

  /** Whether the pages that lead to the Library, Explore among them, show it too. */
  val onFront: Boolean get() = visibility == "visible"

  companion object {
    fun from(row: JsonObject): LibraryShelf? {
      val id = row.text("id") ?: return null
      // A row from before `visibility` has whether it was listed.
      val visibility = row.text("visibility")?.takeIf { it in setOf("visible", "reduced", "hidden") }
        ?: if (row.flag("listed") == false) "hidden" else "visible"
      return LibraryShelf(
        id, row.text("parent_id"), row.text("slug").orEmpty(), row.text("title").orEmpty(), row.text("description").orEmpty(),
        row.int("position") ?: 0, row.text("sort") ?: "title", visibility,
        // A row from before the shelves carried the choice leaves it to the card.
        row.text("card_line") ?: "auto",
      )
    }
  }
}

/** A section with its series beneath it, as the site's `libraryShelves`. */
data class LibrarySection(val shelf: LibraryShelf, val series: List<LibraryShelf>) {
  /** The shelves works sit on: the series, or the section itself where it has none. */
  val leaves: List<LibraryShelf> get() = series.ifEmpty { listOf(shelf) }

  /** The choice that applies to a shelf's cards: its own, or on `auto` its section's, as the site's catalog resolves it. */
  fun cardLine(leaf: LibraryShelf): String = if (leaf.cardLine == "auto") shelf.cardLine else leaf.cardLine

  val tone: Tone get() = tone(shelf.slug)

  companion object {
    /** A section's tone, as the site gives each (`librarySectionTone`). */
    fun tone(slug: String): Tone =
      when (slug) {
        "scripture" -> WSTokens.Color.tileRose
        "books" -> WSTokens.Color.tileIndigo
        "archives" -> WSTokens.Color.tileTeal
        "community" -> WSTokens.Color.tileAmber
        else -> {
          val order = listOf(WSTokens.Color.tileIndigo, WSTokens.Color.tileTeal, WSTokens.Color.tileSage, WSTokens.Color.tileAmber, WSTokens.Color.tileRose, WSTokens.Color.tilePlum)
          var h = 0u
          for (unit in slug) h = h * 31u + unit.code.toUInt()
          order[(h % order.size.toUInt()).toInt()]
        }
      }
  }
}

/** A row of the `library_catalog` view: a work as a list or a card shows it. */
data class Work(
  val id: String,
  val slug: String,
  val title: String,
  val format: String?,
  val description: String?,
  val author: String?,
  val publisher: String?,
  val publishedOn: String?,
  val shelfId: String?,
  val shelfSlug: String?,
  val shelfTitle: String?,
  val sectionSlug: String?,
  val sectionTitle: String?,
  val aiAllowed: Boolean?,
) {
  /** Who made it, else who published it; null where neither is known, which a screen words. */
  val credited: String? get() = author?.ifEmpty { null } ?: publisher?.ifEmpty { null }

  /** The year alone. */
  val year: String? get() = publishedOn?.take(4)

  /**
   * An issue's title as its masthead over its issue ("Submitters Perspective" over "March 1990"):
   * the name before the first comma, the issue after it; a title with no comma is the issue alone.
   */
  val issueParts: Pair<String, String>
    get() {
      val at = title.indexOf(", ")
      return if (at < 0) "" to title else title.substring(0, at) to title.substring(at + 2)
    }

  /**
   * A card's words, the same two on every look: one line and the title (the site's `workWords`).
   * The shelf chooses the line on the dashboard (`choice`, `LibraryShelf.cardLine`): who made the
   * work, its date, its publisher, its kind, or `none`, the title alone. On `auto`, and where the
   * record lacks what the shelf chose, the line is who made the work; where that only repeats the
   * shelf's name (a blog's posts, each credited to the blog), the next most useful thing the
   * record holds: its date, its publisher, its shelf, and last its `kind`, as the screen names it.
   * On `auto` an issue of a newsletter is its issue as the title and its masthead as the line, and
   * a recording, video or audio, is its title alone.
   */
  fun words(kind: String, choice: String = "auto"): Pair<String, String> {
    // A recording says its title alone unless its shelf chose a line.
    if (choice == "none" || (choice == "auto" && format == "recording")) return "" to title
    if (choice == "auto" && format == "newsletter") {
      val (masthead, issue) = issueParts
      if (masthead.isNotEmpty()) return masthead to issue
    }
    val chosen = when (choice) {
      "author" -> credited.orEmpty()
      "date" -> date
      "publisher" -> publisher.orEmpty()
      "kind" -> kind
      else -> ""
    }
    val shelf = shelfTitle.orEmpty()
    // A credit that says more than the shelf's own name; empty otherwise.
    fun said(credit: String?) = credit?.takeIf { it != shelf }.orEmpty()
    val line = listOf(chosen, said(author), date, said(publisher), shelf).firstOrNull { it.isNotEmpty() } ?: kind
    return line to title
  }

  /**
   * What a card leaves unsaid, for its menu (the site's `workMore`): the work's `kind`, who made it
   * and when; an issue's date is left out, since it is in its title.
   */
  fun facts(kind: String): List<String> {
    val issue = format == "newsletter" && issueParts.first.isNotEmpty()
    return listOf(kind, credited.orEmpty(), if (issue) "" else date).filter { it.isNotEmpty() }
  }

  /**
   * The date no finer than the record knows it, as the site's `libraryDate`: a month's first day
   * is the month, a year's first day the year, an article's date always its day, and an issue's or
   * a recording's January 1 the month.
   */
  val date: String
    get() {
      val text = publishedOn?.take(10) ?: return ""
      val day = runCatching { LocalDate.parse(text) }.getOrNull() ?: return publishedOn.take(4)
      if (format != "article" && text.endsWith("-01")) {
        val byMonth = format == "newsletter" || format == "recording"
        if (!byMonth && text.substring(5).startsWith("01-")) return text.take(4)
        return day.format(MONTH)
      }
      return day.format(DAY)
    }

  /** An address on the site for it. */
  val address: String get() = "${AppConfig.siteUrl.trimEnd('/')}/library/work/$slug"

  companion object {
    const val COLUMNS = "id,slug,title,format,description,author,publisher,published_on,shelf_id,shelf_slug,shelf_title,section_slug,section_title,ai_allowed"

    private val MONTH = DateTimeFormatter.ofPattern("MMMM yyyy", Locale.US)
    private val DAY = DateTimeFormatter.ofPattern("MMMM d, yyyy", Locale.US)

    fun from(row: JsonObject): Work? {
      val id = row.text("id") ?: return null
      return Work(
        id, row.text("slug").orEmpty(), row.text("title").orEmpty(), row.text("format"), row.text("description"), row.text("author"), row.text("publisher"),
        row.text("published_on"), row.text("shelf_id"), row.text("shelf_slug"), row.text("shelf_title"), row.text("section_slug"), row.text("section_title"),
        row.flag("ai_allowed"),
      )
    }
  }
}

/** `library_resources`: a file kept here, or a link to where the work also lives. */
data class WorkResource(
  val id: String,
  val kind: String,
  val label: String,
  val mediaType: String?,
  val storagePath: String?,
  val url: String?,
  val sizeBytes: Long?,
  val fileHash: String?,
  /** An unlisted work's id, which the site's file route asks to be told. */
  val unlistedWork: String? = null,
) {
  val isKept: Boolean get() = storagePath != null

  /** An address it also lives at, where it is a secure one. */
  val link: String? get() = url?.takeIf { it.startsWith("https://") }

  /** The file's type as a reader names it: PDF, MP3, or the bare subtype (`libraryMedia`). */
  val mediaName: String
    get() {
      val type = mediaType?.ifEmpty { null } ?: return ""
      return MEDIA_NAMES[type] ?: type.substringAfterLast('/').uppercase()
    }

  /** The size in steps of 1,024, as the site counts them (`librarySize`). */
  val size: String
    get() {
      val bytes = sizeBytes?.takeIf { it > 0 } ?: return ""
      val units = listOf("B", "KB", "MB", "GB")
      var value = bytes.toDouble()
      var at = 0
      while (value >= 1024 && at < units.size - 1) {
        value /= 1024
        at++
      }
      val number = if (value >= 10 || at == 0) Math.round(value).toString() else String.format(Locale.US, "%.1f", value)
      return "$number ${units[at]}"
    }

  /** The host a backup lives on, as a reader knows it (`libraryLinkHost`); null for its own words. */
  val host: String?
    get() {
      val host = link?.let { runCatching { java.net.URI(it).host }.getOrNull() }?.removePrefix("www.") ?: return ""
      return when (host) {
        "youtube.com", "youtu.be" -> "YouTube"
        "masjidtucson.org" -> "Masjid Tucson"
        "qurantalkblog.com" -> "Quran Talk Blog"
        "cdn.wikisubmission.org" -> null
        else -> host
      }
    }

  /** What a link is called: its own name where an editor gave one, else its host (`libraryLinkLabel`); null for "Alternative link". */
  val linkLabel: String?
    get() {
      val generic = label.lowercase() in setOf("original source", "video", "audio", "pdf", "youtube")
      if (!generic && label.isNotEmpty()) return label
      val host = host ?: return null
      return host.ifEmpty { label }
    }

  /** A kept file's address on the site, named for the work (`fileHref`); the route reads the id. */
  fun fileUrl(title: String): String {
    val ext = EXTENSIONS[mediaType.orEmpty()] ?: storagePath?.substringAfterLast('.', "").orEmpty()
    var base = title.ifEmpty { label.ifEmpty { "file" } }
    base = base.map { if (it < ' ' || it in "\"\\/") '_' else it }.joinToString("")
    val name = if (ext.isEmpty() || base.lowercase().endsWith(".$ext")) base else "$base.$ext"
    val address = "${AppConfig.siteUrl.trimEnd('/')}/library/file/$id/${java.net.URLEncoder.encode(name, "UTF-8").replace("+", "%20")}"
    return if (unlistedWork == null) address else "$address?link=$unlistedWork"
  }

  companion object {
    const val COLUMNS = "id,kind,label,media_type,storage_path,url,size_bytes,file_hash"

    private val MEDIA_NAMES = mapOf("application/pdf" to "PDF", "application/epub+zip" to "EPUB", "audio/mpeg" to "MP3", "audio/mp4" to "M4A", "video/mp4" to "MP4")
    private val EXTENSIONS =
      mapOf(
        "application/pdf" to "pdf", "audio/mpeg" to "mp3", "audio/mp4" to "m4a", "video/mp4" to "mp4",
        "text/plain" to "txt", "text/vtt" to "vtt", "audio/ogg" to "ogg", "video/webm" to "webm",
      )

    fun from(row: JsonObject): WorkResource? {
      val id = row.text("id") ?: return null
      return WorkResource(
        id, row.text("kind").orEmpty(), row.text("label").orEmpty(), row.text("media_type"), row.text("storage_path"), row.text("url"),
        (row["size_bytes"] as? JsonPrimitive)?.longOrNull, row.text("file_hash"),
      )
    }
  }
}

/**
 * A work's text as the Library keeps it, a part a page, paragraph or moment, its meta saying what
 * it was on its page: a heading with its level, a quotation, a list's item, a table.
 */
data class WorkTextPart(val id: String, val position: Int, val body: String, val locationKind: String, val meta: JsonObject?) {
  enum class Shape { Paragraph, Heading, Quote, Item, Continued, Table }

  val shape: Shape
    get() =
      when (meta?.text("shape")) {
        "heading" -> Shape.Heading
        "quote" -> Shape.Quote
        "item" -> Shape.Item
        "continued" -> Shape.Continued
        "table" -> Shape.Table
        else -> Shape.Paragraph
      }

  /**
   * The words as they read: a page's lines joined first, then a gap left where an inline mark was
   * taken out closed before punctuation and before a dash run into the next word, as the site's `tidy`.
   */
  val text: String
    get() = (if (locationKind == "page") joined(body) else body)
      .replace(Regex("""[ \t]+([.,;:!?)\]”’])"""), "$1")
      .replace(Regex("""[ \t]+\u2014(?=\S)"""), "\u2014")

  val level: Int get() = meta?.int("level") ?: 2
  val ordered: Boolean get() = meta?.flag("ordered") ?: false
  val head: Int get() = meta?.int("head") ?: 0

  /** A table's rows of cells, the first `head` of them naming its columns. */
  val rows: List<List<String>>
    get() = (meta?.get("rows") as? JsonArray)?.map { row -> (row as? JsonArray)?.map { (it as? JsonPrimitive)?.contentOrNull.orEmpty() }.orEmpty() }.orEmpty()

  /**
   * The part in stretches of one script each, so a verse quoted in Arabic beside its English is set
   * in its own direction; an Arabic word or two in an English sentence stays in the sentence.
   */
  val stretches: List<Pair<String, Boolean>>
    get() {
      val result = mutableListOf<Pair<String, Boolean>>()
      for (line in text.split('\n')) {
        val words = line.split(' ').filter { it.isNotEmpty() }.map { it to script(it) }.toMutableList()
        // A word with no letters goes with the stretch it stands in, or at the line's start the one it opens.
        var last: Boolean? = null
        for (i in words.indices) {
          if (words[i].second != null) last = words[i].second else words[i] = words[i].first to last
        }
        val opens = words.firstOrNull { it.second != null }?.second
        for (i in words.indices) if (words[i].second == null) words[i] = words[i].first to opens
        val groups = mutableListOf<Pair<MutableList<String>, Boolean>>()
        for ((word, arabic) in words) {
          val isArabic = arabic ?: false
          if (groups.isNotEmpty() && groups.last().second == isArabic) groups.last().first += word else groups += mutableListOf(word) to isArabic
        }
        // A short Arabic stretch inside English is a word the sentence names, not a verse.
        for (i in groups.indices) if (groups[i].second && groups[i].first.size < 3 && groups.size > 1) groups[i] = groups[i].first to false
        val merged = mutableListOf<Pair<String, Boolean>>()
        for ((group, arabic) in groups) {
          val joinedWords = group.joinToString(" ")
          if (merged.isNotEmpty() && merged.last().second == arabic) merged[merged.size - 1] = (merged.last().first + " " + joinedWords) to arabic
          else merged += joinedWords to arabic
        }
        if (merged.isEmpty()) merged += "" to false
        for (stretch in merged) {
          if (result.isNotEmpty() && result.last().second == stretch.second) result[result.size - 1] = (result.last().first + "\n" + stretch.first) to stretch.second
          else result += stretch
        }
      }
      return result.map { it.first.trim() to it.second }.filter { it.first.isNotEmpty() }
    }

  val hasArabic: Boolean get() = stretches.any { it.second }

  companion object {
    fun from(row: JsonObject): WorkTextPart? {
      val position = row.int("position") ?: return null
      return WorkTextPart(row.text("id") ?: "p$position", position, row.text("body").orEmpty(), row.text("location_kind").orEmpty(), row["meta"] as? JsonObject)
    }

    /** A page's hard-wrapped lines as one paragraph; a blank line stays a break between paragraphs. */
    private fun joined(body: String): String =
      body.split("\n\n").map { block -> block.split('\n').map { it.trim() }.filter { it.isNotEmpty() }.joinToString(" ") }.filter { it.isNotEmpty() }.joinToString("\n\n")

    /** A word's script: Arabic when most of its letters are, none when it has no letters. */
    private fun script(word: String): Boolean? {
      var arabic = 0
      var letters = 0
      var i = 0
      while (i < word.length) {
        val point = word.codePointAt(i)
        if (Character.isLetter(point)) {
          letters++
          if (point in 0x0600..0x06FF || point in 0x0750..0x077F || point in 0x08A0..0x08FF || point in 0xFB50..0xFDFF || point in 0xFE70..0xFEFF) arabic++
        }
        i += Character.charCount(point)
      }
      return if (letters == 0) null else arabic * 2 > letters
    }
  }
}

/** One entry of a long work's contents: a chapter (depth 1) or a section of one (depth 2). */
data class WorkOutlineEntry(val position: Int, val title: String, val depth: Int) {
  companion object {
    /** The contents grouped as GitBook's sidebar groups it: each chapter with the pages beneath it. */
    fun chapters(outline: List<WorkOutlineEntry>): List<Pair<WorkOutlineEntry, List<WorkOutlineEntry>>> {
      val chapters = mutableListOf<Pair<WorkOutlineEntry, MutableList<WorkOutlineEntry>>>()
      for (entry in outline) {
        if (entry.depth == 1 || chapters.isEmpty()) chapters += entry to mutableListOf() else chapters.last().second += entry
      }
      return chapters
    }
  }
}

/** What a work's page says of it beyond its catalog row: its standing, its editor, an issue's articles. */
data class WorkDetails(val authority: String? = null, val editor: String? = null, val articles: List<Article> = emptyList(), val authorsOnly: Boolean = true) {
  data class Article(val title: String, val author: String, val page: Int)
}

/**
 * What a shelf draws works with beyond their rows: by work id, a recording's picture and an issue's
 * first articles; by shelf id, what the shelf chose for its cards (`LibrarySection.cardLine`).
 */
data class WorkExtras(
  val covers: Map<String, String> = emptyMap(),
  val contents: Map<String, List<String>> = emptyMap(),
  val lines: Map<String, String> = emptyMap(),
  /** The topics each work is filed under, by work id, for the line under its card (`WorkTopics`). */
  val topics: Map<String, List<WorkTopic>> = emptyMap(),
) {
  /** The choice for a work's card, by the shelf it sits on; a shelf not named leaves it to the card. */
  fun line(work: Work): String = work.shelfId?.let { lines[it] } ?: "auto"

  companion object {
    /** How many of an issue's articles a card names. */
    const val CONTENTS_SHOWN = 3
  }
}

/** What a shelf holds to choose by: its kinds and years, each with how many. */
data class Facets(val kinds: List<Pair<String, Int>>, val years: List<Pair<Int, Int>>)

/** A topic a work is filed under. */
data class WorkTopic(val slug: String, val title: String)

/** Where a work of scripture is read: a sura, or a document (0 the introduction). */
sealed interface ScriptureRef {
  data class Sura(val chapter: Int) : ScriptureRef

  data class Document(val number: Int) : ScriptureRef
}

/**
 * What the Library's front shows, read at once: the sections, their counts, a row of works for each
 * shelf that holds any, and the pictures behind them, as the iOS app's `LibraryCatalog`.
 */
data class LibraryCatalog(val sections: List<LibrarySection>, val counts: Map<String, Int>, val rows: Map<String, List<Work>>, val extras: WorkExtras) {
  fun count(section: LibrarySection): Int = section.leaves.sumOf { counts[it.id] ?: 0 }

  /** Every shelf with its row, section by section; with `front`, the visible alone, as Explore shows them. */
  fun shelves(front: Boolean = false): List<Triple<LibrarySection, LibraryShelf, List<Work>>> =
    sections.filter { !front || it.shelf.onFront }.flatMap { section ->
      section.leaves.mapNotNull { leaf ->
        if (front && !leaf.onFront) return@mapNotNull null
        rows[leaf.id]?.takeIf { it.isNotEmpty() }?.let { Triple(section, leaf, it) }
      }
    }

  companion object {
    /** How many works a shelf's row shows, as the site's. */
    const val ROW = 12
  }
}

/**
 * The Library's reads, the site's (`packages/db/src/library.ts`), through the public rows, as the
 * iOS app's `LibraryAPI`. Android has no `library` pack yet, so they come from the network alone.
 */
class LibraryReads(
  private val tables: Tables,
  private val kept: org.wikisubmission.android.offline.Kept? = null,
  private val naming: ((String) -> Tables)? = null,
) {
  /**
   * The unlisted works a link has opened since launch. No pack holds one, so every read of one
   * goes to the network, naming it (`x-ws-link`).
   */
  private val opened = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()

  /** The tables as one work is read from them. */
  private fun of(work: String): Tables = naming?.takeIf { work in opened }?.invoke(work) ?: tables

  private val revisions = MutableStateFlow(0)

  /**
   * Counts the newer copies of the Library's packs taken since launch: the screens read again as
   * it moves, so a change on the server shows without leaving the page.
   */
  val revision: StateFlow<Int> = revisions

  fun changed() {
    revisions.value += 1
  }

  private val readers = MutableStateFlow(0)

  /**
   * Counts the changes of who is signed in since launch. A member reads what a guest does not, so
   * the screens read again as it moves, and what one reader's read held is not shown to the next.
   */
  val reader: StateFlow<Int> = readers

  fun readerChanged() {
    readers.value += 1
    revisions.value += 1
  }

  /** The sections with their series; `listed` keeps to those the browsing surfaces show. */
  suspend fun sections(listed: Boolean = true): List<LibrarySection> {
    val all = tables.rows("library_shelves", "select" to "id,parent_id,slug,title,description,position,sort,listed,visibility,card_line", "order" to "position,title", "limit" to "500")
      .objects().mapNotNull(LibraryShelf::from)
    return all.filter { it.parentId == null && (it.listed || !listed) }.mapNotNull { section ->
      val series = all.filter { it.parentId == section.id }
      if (!listed) return@mapNotNull LibrarySection(section, series)
      val shown = series.filter { it.listed }
      if (series.isNotEmpty() && shown.isEmpty()) null else LibrarySection(section, shown)
    }
  }

  /** How many works each shelf holds, as the viewer may see them. */
  suspend fun counts(): Map<String, Int> =
    tables.call("library_counts", buildJsonObject { put("p_query", "") }).objects()
      .mapNotNull { row -> row.text("shelf_id")?.let { id -> id to (row.int("total") ?: 0) } }
      .distinctBy { it.first }.toMap()

  /** The front's whole catalog: sections, counts, a row of each shelf, and the extras. */
  suspend fun catalog(): LibraryCatalog = coroutineScope {
    val sections = async { sections() }
    val counts = async { counts() }
    val all = sections.await()
    val held = counts.await()
    val leaves = all.flatMap { it.leaves }.filter { (held[it.id] ?: 0) > 0 }
    val rows = leaves.map { leaf -> async { leaf.id to (runCatching { entries(leaf, limit = LibraryCatalog.ROW).first }.getOrDefault(emptyList())) } }.awaitAll().toMap()
    val asked = rows.values.flatten().filter { it.format == "recording" || it.format == "newsletter" }.map { it.id }
    val lines = all.flatMap { section -> section.leaves.map { it.id to section.cardLine(it) } }.toMap()
    val filed = async { runCatching { topics(rows.values.flatten().map { it.id }) }.getOrDefault(emptyMap()) }
    LibraryCatalog(all, held, rows, runCatching { extras(asked) }.getOrDefault(WorkExtras()).copy(lines = lines, topics = filed.await()))
  }

  /** A recording's picture and an issue's first articles, in one read of the works' meta. */
  suspend fun extras(works: List<String>): WorkExtras {
    if (works.isEmpty()) return WorkExtras()
    val covers = mutableMapOf<String, String>()
    val contents = mutableMapOf<String, List<String>>()
    for (chunk in works.distinct().chunked(100)) {
      val rows = of(chunk.singleOrNull().orEmpty()).rows("library_works", "select" to "id,youtube:meta->>youtube_id,contents:meta->contents", "id" to "in.(${chunk.joinToString(",")})").objects()
      for (row in rows) {
        val id = row.text("id") ?: continue
        row.text("youtube")?.let { covers[id] = "https://i.ytimg.com/vi/$it/sddefault.jpg" }
        val titles = (row["contents"] as? JsonArray)?.mapNotNull { (it as? JsonObject)?.text("title")?.trim()?.ifEmpty { null } }?.take(WorkExtras.CONTENTS_SHOWN).orEmpty()
        if (titles.isNotEmpty()) contents[id] = titles
      }
    }
    return WorkExtras(covers, contents)
  }

  /**
   * A work's record beyond its row: standing, editor, an issue's articles, and whether every
   * credit is an author's. One read before is kept and stands in with no connection (`Kept`),
   * a signed-in reader's apart, as on iOS.
   */
  suspend fun details(work: String): WorkDetails {
    val record = kept.reading("work-record-$work", account = true) { of(work).rows("library_works", "select" to "authority,editor:meta->>editor,contents:meta->contents", "id" to "eq.$work", "limit" to "1") }
    val row = (record as? JsonArray)?.objects()?.firstOrNull() ?: return WorkDetails()
    val roles =
      runCatching {
        val credits = kept.reading("work-credits-$work", account = true) { of(work).rows("library_work_authors", "select" to "role", "work_id" to "eq.$work", "limit" to "100") }
        (credits as? JsonArray)?.objects().orEmpty().map { it.text("role") ?: "author" }
      }.getOrDefault(emptyList())
    val articles = (row["contents"] as? JsonArray)?.mapNotNull { item ->
      val article = item as? JsonObject ?: return@mapNotNull null
      val title = article.text("title")?.ifEmpty { null } ?: return@mapNotNull null
      val page = (article["page"] as? JsonPrimitive)?.let { it.intOrNull ?: it.doubleOrNull?.toInt() } ?: return@mapNotNull null
      WorkDetails.Article(title, article.text("author").orEmpty(), page)
    }.orEmpty()
    return WorkDetails(row.text("authority"), row.text("editor")?.ifEmpty { null }, articles, roles.all { it == "author" })
  }


  /**
   * A page of a shelf's works in the shelf's order or the one chosen, found by title or credit,
   * of one kind or one year where set; the second value says whether there are more.
   */
  suspend fun entries(shelf: LibraryShelf, sort: String? = null, query: String = "", kind: String? = null, year: Int? = null, page: Int = 1, limit: Int = 50): Pair<List<Work>, Boolean> {
    val sorting = sort ?: shelf.sort
    val needle = words(query)
    val order = mutableListOf<String>()
    when (sorting) {
      "date_desc" -> order += "published_on.desc.nullslast"
      "date_asc" -> order += "published_on.asc.nullslast"
    }
    if (sorting != "title") order += "position.asc.nullslast"
    order += listOf("title", "id")
    val query = mutableListOf("select" to Work.COLUMNS, "shelf_id" to "eq.${shelf.id}", "order" to order.joinToString(","), "offset" to "${(page - 1) * limit}", "limit" to "${limit + 1}")
    if (needle.isNotEmpty()) query += "or" to "(title.ilike.*$needle*,author.ilike.*$needle*)"
    if (kind != null) query += "format" to "eq.$kind"
    if (year != null) query += listOf("published_on" to "gte.$year-01-01", "published_on" to "lte.$year-12-31")
    val rows = tables.rows("library_catalog", *query.toTypedArray()).objects().mapNotNull(Work::from)
    return rows.take(limit) to (rows.size > limit)
  }

  /** Works on every shelf whose title or credit holds each word typed, by title: the published alone. */
  suspend fun find(query: String, limit: Int = 60): List<Work> {
    val terms = words(query).split(' ').filter { it.isNotEmpty() }
    if (terms.isEmpty()) return emptyList()
    // Each word an `or` of its own, joined with and.
    val each = terms.joinToString(",") { "or(title.ilike.*$it*,author.ilike.*$it*)" }
    return tables.rows("library_catalog", "select" to Work.COLUMNS, "status" to "eq.published", "and" to "($each)", "order" to "title,id", "limit" to "$limit").objects().mapNotNull(Work::from)
  }

  suspend fun work(slug: String): Work? =
    tables.rows("library_catalog", "select" to Work.COLUMNS, "slug" to "eq.$slug", "status" to "eq.published", "limit" to "1").objects().firstNotNullOfOrNull(Work::from)
      ?: byLink(slug)

  /** A work taken off the lists, which its address still opens. */
  private suspend fun byLink(slug: String): Work? {
    val named = naming?.invoke(slug) ?: return null
    val work = named.rows("library_catalog", "select" to Work.COLUMNS, "slug" to "eq.$slug", "status" to "eq.unlisted", "limit" to "1")
      .objects().firstNotNullOfOrNull(Work::from) ?: return null
    opened.add(work.id)
    return work
  }

  suspend fun resources(work: String): List<WorkResource> {
    val files = of(work).rows("library_resources", "select" to WorkResource.COLUMNS, "work_id" to "eq.$work", "order" to "created_at", "limit" to "100").objects().mapNotNull(WorkResource::from)
    return if (work in opened) files.map { it.copy(unlistedWork = work) } else files
  }

  suspend fun topics(work: String): List<WorkTopic> =
    of(work).rows("library_work_topics", "select" to "library_topics(slug,title)", "work_id" to "eq.$work", "limit" to "100").objects()
      .mapNotNull { (it["library_topics"] as? JsonObject)?.let { t -> t.text("slug")?.let { slug -> WorkTopic(slug, t.text("title").orEmpty()) } } }

  /** The topics a page of works is filed under, by work id: which topics each has, then their names. */
  suspend fun topics(works: List<String>): Map<String, List<WorkTopic>> {
    val filed =
      works.distinct().chunked(100).flatMap { chunk ->
        tables.rows("library_work_topics", "select" to "work_id,topic_id", "work_id" to "in.(${chunk.joinToString(",")})").objects()
          .mapNotNull { row -> row.text("work_id")?.let { work -> row.text("topic_id")?.let { work to it } } }
      }
    val names =
      filed.map { it.second }.distinct().chunked(100).flatMap { chunk ->
        tables.rows("library_topics", "select" to "id,slug,title", "id" to "in.(${chunk.joinToString(",")})").objects()
          .mapNotNull { row -> row.text("id")?.let { id -> row.text("slug")?.let { id to WorkTopic(it, row.text("title").orEmpty()) } } }
      }.toMap()
    return filed.groupBy({ it.first }, { names[it.second] }).mapValues { (_, topics) -> topics.filterNotNull().sortedBy { it.title } }
  }

  /** A shelf's kinds, most first, and its years, newest first, each with how many. */
  suspend fun facets(shelf: LibraryShelf): Facets {
    val rows = tables.rows("library_catalog", "select" to "format,published_on", "shelf_id" to "eq.${shelf.id}", "limit" to "5000").objects()
    val kinds = rows.mapNotNull { it.text("format") }.groupingBy { it }.eachCount()
    val years = rows.mapNotNull { it.text("published_on")?.take(4)?.toIntOrNull() }.groupingBy { it }.eachCount()
    return Facets(
      kinds.entries.sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key }).map { it.key to it.value },
      years.entries.sortedByDescending { it.key }.map { it.key to it.value },
    )
  }

  /** Where a work of scripture is read. */
  suspend fun reader(work: String): ScriptureRef? {
    val ref = of(work).rows("library_works", "select" to "domain_ref", "id" to "eq.$work", "limit" to "1").objects().firstOrNull()?.get("domain_ref") as? JsonObject ?: return null
    return when (ref.text("kind")) {
      "chapter" -> ref.int("chapter")?.let { ScriptureRef.Sura(it) }
      "document" -> ref.int("number")?.let { ScriptureRef.Document(it) }
      else -> null
    }
  }

  /** A run of a work's text in order, the parts after `after`. */
  suspend fun text(work: String, after: Int = -1, limit: Int = RUN): List<WorkTextPart> =
    of(work).rows(
      "library_text_parts", "select" to "id,position,body,location_kind,meta", "work_id" to "eq.$work", "position" to "gt.$after", "order" to "position", "limit" to "$limit",
    ).objects().mapNotNull(WorkTextPart::from)

  /** One page of a long work read by its contents: from an entry's heading up to the next entry's. */
  suspend fun section(work: String, from: Int, until: Int?): List<WorkTextPart> {
    val parts = mutableListOf<WorkTextPart>()
    while (true) {
      val after = parts.lastOrNull()?.position ?: (from - 1)
      val query = mutableListOf("select" to "id,position,body,location_kind,meta", "work_id" to "eq.$work", "position" to "gt.$after", "order" to "position", "limit" to "1000")
      if (until != null) query += "position" to "lt.$until"
      val chunk = of(work).rows("library_text_parts", *query.toTypedArray()).objects().mapNotNull(WorkTextPart::from)
      parts += chunk
      if (chunk.size < 1000) return parts
    }
  }

  /** A long work's contents: the headings its import marked with a depth. */
  suspend fun outline(work: String): List<WorkOutlineEntry> =
    of(work).rows(
      "library_text_parts", "select" to "position,body,meta", "work_id" to "eq.$work", "meta->outline" to "not.is.null", "order" to "position", "limit" to "2000",
    ).objects().mapNotNull { row ->
      val depth = (row["meta"] as? JsonObject)?.int("outline")?.takeIf { it == 1 || it == 2 } ?: return@mapNotNull null
      WorkOutlineEntry(row.int("position") ?: return@mapNotNull null, row.text("body").orEmpty(), depth)
    }

  companion object {
    /** How many parts a run of the text holds. */
    const val RUN = 200

    /** A search's words as the catalog takes them: letters, digits, spaces and hyphens, a hundred at most. */
    fun words(query: String): String = query.take(100).map { if (it.isLetterOrDigit() || it == ' ' || it == '-') it else ' ' }.joinToString("").trim()
  }
}

private fun JsonArray.objects(): List<JsonObject> = mapNotNull { it as? JsonObject }

private fun JsonObject.value(name: String): JsonPrimitive? = this[name]?.takeIf { it !is JsonNull } as? JsonPrimitive

private fun JsonObject.text(name: String): String? = value(name)?.contentOrNull

private fun JsonObject.int(name: String): Int? = value(name)?.let { it.intOrNull ?: it.doubleOrNull?.toInt() }

private fun JsonObject.flag(name: String): Boolean? = value(name)?.booleanOrNull
