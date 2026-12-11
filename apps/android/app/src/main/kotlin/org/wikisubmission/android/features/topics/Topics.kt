package org.wikisubmission.android.features.topics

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
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.features.search.SearchQuery
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens

/**
 * A kind of subject, as the iOS app's `SubjectKind`: the Library's topics, the book's themes, or
 * its figures, each with the tones its tiles take in turn, in an order of its own so no two rows
 * read as one.
 */
enum class SubjectKind(val wire: String, private val tones: List<Tone>) {
  Topic("topic", WSTokens.Color.run { listOf(tileTeal, tileRose, tileIndigo, tileAmber, tilePlum, tileSage) }),
  Theme("theme", WSTokens.Color.run { listOf(tileIndigo, tileTeal, tileSage, tileAmber, tileRose, tilePlum) }),
  Figure("figure", WSTokens.Color.run { listOf(tileAmber, tilePlum, tileTeal, tileRose, tileIndigo, tileSage) });

  /** The tone of the kind's tile at `index` in its row or grid. */
  fun tone(index: Int): Tone = tones[index % tones.size]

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
 * What the Explore grid holds, as the iOS app's `ExploreGrid.drawn`: two dozen at random, each
 * kind's in turn so the three mix, then in an order of chance.
 */
object ExploreDraw {
  const val COUNT = 24

  fun drawn(all: List<Subject>, random: kotlin.random.Random = kotlin.random.Random): List<Subject> = mixed(all.shuffled(random)).shuffled(random)

  /** Each kind's subjects in turn, a topic, a theme, a figure and again, up to `COUNT`. */
  fun mixed(all: List<Subject>): List<Subject> {
    val kinds = SubjectKind.entries.map { kind -> all.filter { it.kind == kind } }
    val result = mutableListOf<Subject>()
    var index = 0
    while (result.size < COUNT && kinds.any { it.size > index }) {
      for (subjects in kinds) if (index < subjects.size && result.size < COUNT) result += subjects[index]
      index++
    }
    return result
  }

  /** The grid as drawn this launch, kept until the shuffle draws again. */
  var kept: List<Subject> = emptyList()
}

private fun JsonObject.text(name: String): String? = (this[name]?.takeIf { it !is JsonNull })?.jsonPrimitive?.contentOrNull

private fun JsonObject.int(name: String): Int = (this[name]?.takeIf { it !is JsonNull })?.jsonPrimitive?.intOrNull ?: 0

private fun JsonObject.list(name: String): List<JsonElement> = (this[name] as? JsonArray) ?: emptyList()
