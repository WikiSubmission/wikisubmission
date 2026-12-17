package org.wikisubmission.android.features.topics

import kotlin.random.Random
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.features.search.SearchQuery
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens

/**
 * A kind of subject as stored: the Library's topics, the book's themes, or its figures. The app
 * makes no distinction among them on screen; a page reads it only for what it holds.
 */
enum class SubjectKind(val wire: String) {
  Topic("topic"),
  Theme("theme"),
  Figure("figure");

  companion object {
    /** A subject's kind as stored; one stored before topics had kinds is a topic. */
    fun of(wire: String?): SubjectKind = entries.firstOrNull { it.wire == wire } ?: Topic
  }
}

/** A subject with how much stands on it: the statements the Library makes, the works filed, the passages it opens with. */
data class Subject(val slug: String, val title: String, val kind: SubjectKind, val positions: Int, val works: Int, val passages: Int) {
  companion object {
    fun from(row: JsonObject): Subject? {
      val slug = row.text("slug") ?: return null
      return Subject(slug, row.text("title") ?: slug, SubjectKind.of(row.text("kind")), row.int("positions"), row.int("works"), row.int("passages"))
    }
  }
}

/** A topic's page as the server holds it (`library_topic`), as the iOS app's `TopicAPI.Topic`. */
data class TopicPage(
  val slug: String,
  val title: String,
  val kind: SubjectKind,
  /** A theme's or a figure's account, footnoted, as kept. */
  val account: String?,
  /** What the Library teaches, where an admin approved an entry and there is no account. */
  val entry: String?,
  val passages: List<SearchQuery.Reference>,
  /** The works the statements come from, by kind of work then title, as the site orders them. */
  val works: List<Work>,
  /** Every work filed under it, by title. */
  val filed: List<Filed>,
) {
  enum class Part { Overview, Library, Works }

  data class Quote(val text: String, val location: String, val part: Int) {
    /** The page, where the quote is on one. */
    val page: Int? get() = location.lowercase().takeIf { it.startsWith("page ") }?.drop(5)?.trim()?.toIntOrNull()

    /** The moment, where the quote is in a recording, in seconds. */
    val seconds: Int?
      get() {
        val parts = location.split(':').map { it.toIntOrNull() ?: return null }
        return when (parts.size) {
          2 -> parts[0] * 60 + parts[1]
          3 -> parts[0] * 3600 + parts[1] * 60 + parts[2]
          else -> null
        }
      }

    /** The quote in its marks, unless it opens on one of its own. */
    val quoted: String get() = if (text.startsWith("“") || text.startsWith("\"")) text else "“$text”"

    /** Where the work opens at it on the site: its page or its moment. */
    fun path(work: String): String = "/library/work/$work" + (page?.let { "?page=$it" } ?: seconds?.let { "?t=$it" } ?: "")
  }

  data class Statement(val id: String, val statement: String, val quotes: List<Quote>)

  data class Work(val id: String, val slug: String, val title: String, val format: String, val author: String, val statements: List<Statement>)

  data class Filed(val id: String, val slug: String, val title: String, val author: String, val format: String)

  data class Kind(val format: String, val count: Int)

  val statements: Int get() = works.sumOf { it.statements.size }

  /** The parts that hold something, in their order. */
  val parts: List<Part>
    get() = listOfNotNull(
      Part.Overview.takeIf { account != null || entry != null || passages.isNotEmpty() },
      Part.Library.takeIf { statements > 0 },
      Part.Works.takeIf { filed.isNotEmpty() },
    )

  /** How many each kind of work holds under Library and under Works, in the order kinds lead in. */
  val statementKinds: List<Kind> get() = kinds(works.map { it.format to it.statements.size })
  val workKinds: List<Kind> get() = kinds(filed.map { it.format to 1 })

  companion object {
    /** The order kinds of work lead in, as the site's `TOPIC_FORMATS`. */
    private val order = listOf("book", "document", "recording", "newsletter")

    private fun rank(format: String): Int = order.indexOf(format).let { if (it < 0) order.size else it }

    fun kinds(items: List<Pair<String, Int>>): List<Kind> =
      items.groupBy({ it.first }, { it.second }).map { (format, ns) -> Kind(format, ns.sum()) }
        .sortedWith(compareBy<Kind>({ rank(it.format) }, { it.format }))

    /** The page from `library_topic`'s answer; null where there is no such topic. */
    fun from(answer: JsonElement): TopicPage? {
      val row = answer as? JsonObject ?: return null
      val slug = row.text("slug") ?: return null
      fun work(o: JsonObject) = Filed(o.text("id").orEmpty(), o.text("slug").orEmpty(), o.text("title").orEmpty(), o.text("author").orEmpty(), o.text("format").orEmpty())
      // The statements by the work they come from; a statement with no quote left is not shown.
      val said = row.list("statements").mapNotNull { it as? JsonObject }.mapNotNull { s ->
        val quotes = s.list("quotes").mapNotNull { it as? JsonObject }.map { Quote(it.text("quote").orEmpty(), it.text("location").orEmpty(), it.int("part")) }
        val w = (s["work"] as? JsonObject) ?: return@mapNotNull null
        if (quotes.isEmpty()) null else work(w) to Statement(s.text("id").orEmpty(), s.text("statement").orEmpty(), quotes)
      }
      val works = said.groupBy({ it.first.id }).map { (_, pairs) ->
        val w = pairs.first().first
        Work(w.id, w.slug, w.title, w.format, w.author, pairs.map { it.second }.sortedBy { it.statement })
      }.sortedWith(compareBy<Work>({ rank(it.format) }, { it.title.lowercase() }))
      val account = (row["account"] as? JsonObject)?.text("text")?.takeIf { it.isNotBlank() }
      return TopicPage(
        slug = slug,
        title = row.text("title") ?: slug,
        kind = SubjectKind.of(row.text("kind")),
        account = account,
        entry = (row["entry"] as? JsonObject)?.text("entry")?.takeIf { it.isNotBlank() },
        passages = row.list("passages").mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.let(SearchQuery::reference) },
        works = works,
        filed = row.list("works").mapNotNull { (it as? JsonObject)?.let(::work) },
      )
    }
  }
}

/** The subjects' reads, as the site and the iOS app make them. */
class TopicReads(private val tables: Tables) {
  /**
   * Every subject with something on it, the most discussed first (`library_topic_counts`), as the
   * iOS app's `LibraryAPI.topics`; a theme or a figure with passages alone counts.
   */
  suspend fun subjects(): List<Subject> =
    tables.call("library_topic_counts", JsonObject(emptyMap()))
      .mapNotNull { (it as? JsonObject)?.let(Subject::from) }
      .filter { it.positions > 0 || it.works > 0 || it.passages > 0 }
      .sortedWith(compareByDescending<Subject> { it.positions }.thenByDescending { it.works }.thenBy { it.title })

  /** Each subject's opening, by slug, for a list to show under its name; none where it cannot be read. */
  suspend fun lines(): Map<String, String> =
    runCatching { tables.call("library_topic_lines", JsonObject(emptyMap())) }.getOrDefault(JsonArray(emptyList()))
      .mapNotNull { it as? JsonObject }
      .mapNotNull { row -> row.text("slug")?.let { slug -> row.text("line")?.let { slug to it } } }
      .toMap()

  /** A topic's page, or null where there is no such topic. */
  suspend fun page(slug: String): TopicPage? = TopicPage.from(tables.value("library_topic", buildJsonObject { put("p_slug", slug) }))
}

/**
 * The tones subjects' tiles take in turn by place, as the iOS app's `SubjectTones`, so a row or a
 * grid never sets one color twice running. Every topic, theme and figure takes the same turn.
 */
object SubjectTones {
  private val tones = WSTokens.Color.run { listOf(tileTeal, tileRose, tileIndigo, tileAmber, tilePlum, tileSage) }

  /** The tone of the tile at `index` in its row or grid. */
  fun tone(index: Int): Tone = tones[index % tones.size]
}

/** How every topic is shown, as the iOS app's `TopicLayout` and the site's directory: tiles, or rows. */
enum class TopicLayout(val id: String) {
  Grid("grid"),
  List("list"),
}

/** How every topic is shown, kept on the phone as the iOS app keeps it (`ws.topics.view`). */
class TopicLayouts(private val store: LocalStore) {
  private val state = MutableStateFlow(read())
  val layout: StateFlow<TopicLayout> = state

  fun set(layout: TopicLayout) {
    store.keep(KEY, JsonPrimitive(layout.id))
    state.value = layout
  }

  /** Tiles, as on a fresh install. */
  fun reset() {
    store.forget(KEY)
    state.value = TopicLayout.Grid
  }

  private fun read(): TopicLayout {
    val id = runCatching { store.record(KEY)?.jsonPrimitive?.contentOrNull }.getOrNull()
    return TopicLayout.entries.firstOrNull { it.id == id } ?: TopicLayout.Grid
  }

  companion object {
    const val KEY = "topics_view"
  }
}

/**
 * What the Explore grid holds, as the iOS app's `ExploreGrid.drawn`: two dozen at random, every
 * kind together, in an order of chance.
 */
object ExploreDraw {
  const val COUNT = 24

  fun drawn(all: List<Subject>, random: Random = Random): List<Subject> = all.shuffled(random).take(COUNT)

  /** The grid as drawn this launch, kept until the shuffle draws again. */
  var kept: List<Subject> = emptyList()
}

/**
 * The subjects Explore's front shows, from one read of the directory, as the iOS app's
 * `FrontSubjects`: under the book's Explore chip a draw at random, kept for the launch so coming
 * back from a topic finds it as it was; under Topics the first of the directory in its own order,
 * until the shuffle draws from the whole.
 */
data class FrontSubjects(
  /** Every subject, the most discussed first. */
  val directory: List<Subject> = emptyList(),
  /** What the book's Explore chip holds. */
  val explore: List<Subject> = emptyList(),
  /** What Topics holds. */
  val topics: List<Subject> = emptyList(),
  /** How many times Topics has been shuffled, so each draw stands as a new row at its start. */
  val draws: Int = 0,
) {
  /** With the directory as read again, the shelves keeping what was drawn at random. */
  fun read(all: List<Subject>, random: Random = Random): FrontSubjects =
    copy(
      directory = all,
      explore = explore.ifEmpty { all.shuffled(random).take(COUNT) },
      topics = if (draws == 0) all.take(COUNT) else topics,
    )

  /**
   * A new draw for Topics, from every subject, turned round where it would open on the subject the
   * row opens on now, so a shuffle never looks as if nothing changed.
   */
  fun shuffled(random: Random = Random): FrontSubjects {
    if (directory.size < 2) return this
    val order = directory.shuffled(random)
    val turned = if (order.first().slug == topics.firstOrNull()?.slug) order.reversed() else order
    return copy(topics = turned.take(COUNT), draws = draws + 1)
  }

  companion object {
    /** How many each shelf holds; the rest are in the directory. */
    const val COUNT = 48

    /** The front as it stands this launch. */
    var kept = FrontSubjects()
  }
}

/** A subject's place in the rows of a wall, from the leading end and from the top. */
data class PlacedSubject(val subject: Subject, val column: Int, val row: Int)

/** The rows subjects stand in as small tiles, as the iOS app's `SubjectWall`. */
object SubjectRows {
  private const val ROWS = 3

  /** The fewest a row holds before the tiles stand in another. */
  private const val LEAST_A_ROW = 6

  fun rows(count: Int): Int = (count / LEAST_A_ROW).coerceIn(1, ROWS)

  /**
   * The subjects in order along the first row, then the second and the third, listed a column at a
   * time. A count the rows do not divide leaves the upper rows one longer, so only the last column
   * is short and the shelf, which takes its columns as runs of `rows`, keeps every tile in its row.
   */
  fun placed(subjects: List<Subject>): List<PlacedSubject> {
    val rows = rows(subjects.size)
    val each = subjects.size / rows
    val longer = subjects.size % rows
    val starts = (0 until rows).map { row -> row * each + minOf(row, longer) }
    val across = each + if (longer > 0) 1 else 0
    return (0 until across).flatMap { column ->
      (0 until rows).mapNotNull { row ->
        val length = each + if (row < longer) 1 else 0
        if (column < length) PlacedSubject(subjects[starts[row] + column], column, row) else null
      }
    }
  }
}

private fun JsonObject.text(name: String): String? = (this[name]?.takeIf { it !is JsonNull })?.jsonPrimitive?.contentOrNull

private fun JsonObject.int(name: String): Int = (this[name]?.takeIf { it !is JsonNull })?.jsonPrimitive?.intOrNull ?: 0

private fun JsonObject.list(name: String): List<JsonElement> = (this[name] as? JsonArray) ?: emptyList()
