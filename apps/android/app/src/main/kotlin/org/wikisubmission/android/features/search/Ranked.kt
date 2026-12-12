package org.wikisubmission.android.features.search

import java.io.IOException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonObject
import org.wikisubmission.android.features.assistant.AssistantClient

/**
 * One place inside a document the ranked search found (`SearchPlace`): a verse, a minute of a
 * recording, a page of an issue, with a window of its text, the words matched between the marks.
 */
data class RankedPlace(val id: String, val at: AssistantClient.Source, val locator: String, val text: String)

/** How a result is set, as its source is where it lives (`ResultKind`). */
enum class ResultKind { Verse, Footnote, Document, Recording, Issue, Book, Post }

/**
 * A document the ranked search found (`SearchHit`), as the iOS app's `RankedHit`: its library
 * source and the Library section its work is shelved under, its title, who wrote it where that
 * matters, how near it came, and its places.
 */
data class RankedHit(
  val source: String,
  val section: String?,
  val title: String,
  val credit: String?,
  val url: String?,
  val score: Double,
  val places: List<RankedPlace>,
) {
  val id: String get() = "$source $title ${places.firstOrNull()?.id.orEmpty()}"

  /**
   * The body of material it belongs to among everything's results: its Library section, with the
   * Quran's introduction and appendices apart from its verses (`byScope` on the site).
   */
  val body: String get() = if (source == APPENDICES) APPENDICES else section ?: ELSEWHERE

  val kind: ResultKind
    get() {
      val first = places.firstOrNull() ?: return ResultKind.Post
      return when (first.at.kind) {
        "verse" -> {
          val note = (first.at.raw["note"] as? JsonPrimitive)?.booleanOrNull == true
          if (note || SearchQuery.versePreview(first.text).second) ResultKind.Footnote else ResultKind.Verse
        }
        "appendix", "introduction" -> ResultKind.Document
        else ->
          when (first.at.from) {
            "recording" -> ResultKind.Recording
            "newsletter" -> ResultKind.Issue
            "book" -> ResultKind.Book
            else -> ResultKind.Post
          }
      }
    }

  companion object {
    const val APPENDICES = "appendices"
    const val ELSEWHERE = "other"
    const val SCRIPTURE = "scripture"

    /**
     * How near Scripture's best must come to the closest result for Scripture to lead the bodies:
     * the site's `SCRIPTURE_LEADS_WITHIN` (the shared search contract), which says why.
     */
    const val SCRIPTURE_LEADS_WITHIN = 0.75

    fun of(json: JsonObject): RankedHit? {
      fun text(o: JsonObject, name: String) = (o[name] as? JsonPrimitive)?.contentOrNull
      val source = text(json, "source") ?: return null
      val places =
        (json["places"] as? JsonArray).orEmpty().mapNotNull { element ->
          val place = element as? JsonObject ?: return@mapNotNull null
          val at = (place["at"] as? JsonObject)?.let(AssistantClient.Source::of) ?: return@mapNotNull null
          RankedPlace(text(place, "id").orEmpty(), at, text(place, "locator").orEmpty(), text(place, "text").orEmpty())
        }
      return RankedHit(
        source,
        text(json, "section"),
        text(json, "title").orEmpty(),
        text(json, "credit"),
        text(json, "url"),
        (json["score"] as? JsonPrimitive)?.doubleOrNull ?: 0.0,
        places,
      )
    }

    /**
     * Hits gathered by body, the body with the best hit first, but Scripture first where its best
     * comes within [SCRIPTURE_LEADS_WITHIN] of the closest, and the appendices never ahead of
     * Scripture: they explain its verses, so they follow it wherever both answered (`byScope`).
     */
    fun byBody(hits: List<RankedHit>): List<Pair<String, List<RankedHit>>> {
      val groups = LinkedHashMap<String, MutableList<RankedHit>>()
      for (hit in hits) groups.getOrPut(hit.body) { mutableListOf() } += hit
      fun lead(group: Map.Entry<String, List<RankedHit>>): Double {
        val best = group.value.maxOf { it.score }
        return if (group.key == SCRIPTURE) best / SCRIPTURE_LEADS_WITHIN else best
      }
      val sorted = groups.entries.sortedByDescending(::lead).map { it.key to it.value.toList() }.toMutableList()
      val at = sorted.indexOfFirst { it.first == APPENDICES }
      val quran = sorted.indexOfFirst { it.first == SCRIPTURE }
      if (at >= 0 && quran >= 0 && at < quran) {
        val moved = sorted.removeAt(at)
        sorted.add(quran, moved)
      }
      return sorted
    }

    /**
     * A scope's closest results as one list, as [byBody] orders the bodies: a verse leads where it
     * comes within [SCRIPTURE_LEADS_WITHIN] of the closest, and no appendix stands ahead of the
     * first verse (the site's `scopeOrder`).
     */
    fun inScope(hits: List<RankedHit>): List<RankedHit> {
      fun lead(hit: RankedHit) = if (hit.body == SCRIPTURE) hit.score / SCRIPTURE_LEADS_WITHIN else hit.score
      val sorted = hits.sortedByDescending(::lead).toMutableList()
      val verse = sorted.indexOfFirst { it.body == SCRIPTURE }
      if (verse <= 0) return sorted
      val first = sorted[verse]
      val ahead = sorted.subList(0, verse).filter { it.body == APPENDICES }
      if (ahead.isEmpty()) return sorted
      sorted.removeAll(ahead)
      sorted.addAll(sorted.indexOf(first) + 1, ahead)
      return sorted
    }

    /**
     * Whether a body holds more than everything's search brought of it: each source gives its best
     * few, so a source that gave all it may has more behind it.
     */
    fun holdsMore(hits: List<RankedHit>): Boolean = hits.groupBy { it.source }.values.any { it.size >= 3 }
  }
}

/** The AI overview of a query, from the ai service's `overview` task, with the seal a follow-up hands back. */
data class Overview(val text: String, val sources: List<AssistantClient.Source>, val seal: String?) {
  /** The overview as the chat opens on it, the answer to `question`. */
  fun opening(question: String) = AssistantClient.Opening(question, text, sources, seal)
}

/** Search's reads of the ai service, as the iOS app's `SearchService.ranked` and `overview` (`lib/ai.ts`). */
class RankedSearch(private val client: AssistantClient) {
  /**
   * The ranked search, the site's `searchEverything`: the `search` task over the library in
   * `scope`, by meaning and by words, `count` documents at most where given, else the service's
   * own bound (the best few of each source under Everything).
   */
  suspend fun ranked(query: String, scope: String, count: Int? = null): List<RankedHit> {
    val (status, body) = client.read("search", listOfNotNull("q" to query, "scope" to scope, count?.let { "n" to "$it" }))
    val json = runCatching { Json.parseToJsonElement(body).jsonObject }.getOrNull()
    if (status != 200 || json == null || (json["ok"] as? JsonPrimitive)?.booleanOrNull != true) throw IOException("search answered $status")
    return (json["hits"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonObject)?.let(RankedHit::of) }
  }

  /** The overview of a query in a scope, where the service judges it worth showing; null otherwise or when it cannot. */
  suspend fun overview(query: String, scope: String): Overview? {
    val (status, body) = runCatching { client.read("overview", listOf("q" to query, "scope" to scope)) }.getOrNull() ?: return null
    val json = runCatching { Json.parseToJsonElement(body).jsonObject }.getOrNull() ?: return null
    fun text(name: String) = (json[name] as? JsonPrimitive)?.contentOrNull
    val text = text("text")
    if (status != 200 || (json["useful"] as? JsonPrimitive)?.booleanOrNull != true || text.isNullOrEmpty()) return null
    val sources = (json["sources"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonObject)?.let(AssistantClient.Source::of) }
    return Overview(text, sources, text("seal"))
  }
}
