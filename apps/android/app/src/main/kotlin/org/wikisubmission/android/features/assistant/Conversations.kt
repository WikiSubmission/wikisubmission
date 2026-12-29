package org.wikisubmission.android.features.assistant

import java.io.IOException
import java.time.Instant
import java.time.OffsetDateTime
import java.util.UUID
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.put
import org.wikisubmission.android.backend.Rest

/**
 * A signed-in person's conversations, which the service keeps (`ai_conversations`, `ai_messages`):
 * listed, opened, renamed, shared and removed, as the iOS app's `Conversations` and the site's
 * History do. Each call carries the token of its moment (`signed`), and a guest's throws.
 */
class Conversations(private val signed: suspend () -> Rest?, private val site: String) {
  /** A conversation in the list: its title, when it was last added to, and its link's id where shared. */
  data class Row(val id: UUID, val title: String, val updatedAt: Instant, val shareId: UUID?) {
    companion object {
      fun of(json: JsonObject): Row? {
        val id = json.text("id")?.let(::uuid) ?: return null
        return Row(id, json.text("title").orEmpty(), json.text("updated_at")?.let(::instant) ?: Instant.EPOCH, json.text("share_id")?.let(::uuid))
      }
    }
  }

  /**
   * A turn as stored: its text and sources, how it ended, and whether its text is withheld
   * because the account can no longer read what it drew on.
   */
  data class Stored(val seq: Int, val role: String, val text: String, val sources: List<AssistantClient.Source>, val status: String, val withheld: Boolean)

  private suspend fun rest(): Rest = signed() ?: throw IOException("signed out")

  /** A run of the conversations, the latest first. */
  suspend fun list(from: Int = 0, count: Int = PAGE): List<Row> =
    rest().rows("ai_conversations", "select" to "id,title,updated_at,share_id", "order" to "updated_at.desc", "offset" to "$from", "limit" to "$count")
      .mapNotNull { (it as? JsonObject)?.let(Row::of) }

  suspend fun messages(id: UUID): List<Stored> {
    val rest = rest()
    return paged { from ->
      rest.rpc("ai_conversation_messages", buildJsonObject { put("p_conversation", id.wire) }, "order" to "seq", "offset" to "$from", "limit" to "$CAP").jsonArray
    }.mapNotNull { row ->
      val json = row as? JsonObject ?: return@mapNotNull null
      Stored(
        json.int("seq") ?: return@mapNotNull null,
        json.text("role") ?: return@mapNotNull null,
        json.text("text").orEmpty(),
        (json["sources"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonObject)?.let(AssistantClient.Source::of) },
        json.text("status") ?: "done",
        (json["withheld"] as? JsonPrimitive)?.booleanOrNull == true,
      )
    }
  }

  /** What a conversation holds of one send: whether its question arrived, and its answer once the service has kept one. */
  data class Kept(val asked: Boolean, val answer: Stored?)

  /** A send as the conversation keeps it, as the iOS app's `kept`: read when its answer never came over the stream. */
  suspend fun kept(id: UUID, request: UUID): Kept {
    val sends = requests(id)
    val mine = messages(id).filter { sends[it.seq] == request }
    return Kept(mine.isNotEmpty(), mine.lastOrNull { it.role == ChatSession.ASSISTANT })
  }

  /**
   * Each message's send, by its place in the conversation, so an answer cut short can be asked
   * again under its own name and the service replace it rather than add another.
   */
  suspend fun requests(id: UUID): Map<Int, UUID> {
    val rest = rest()
    return paged { from ->
      rest.rows("ai_messages", "select" to "seq,request_id", "conversation_id" to "eq.${id.wire}", "order" to "seq", "offset" to "$from", "limit" to "$CAP")
    }.mapNotNull { row ->
      val json = row as? JsonObject ?: return@mapNotNull null
      val seq = json.int("seq") ?: return@mapNotNull null
      val request = json.text("request_id")?.let(::uuid) ?: return@mapNotNull null
      seq to request
    }.distinctBy { it.first }.toMap()
  }

  suspend fun remove(id: UUID) {
    rest().perform("remove_ai_conversations", buildJsonObject { put("p_conversation", id.wire) })
  }

  /** Every conversation last added to since `since`, for removing a stretch of them. */
  suspend fun ids(since: Instant): List<UUID> =
    rest().rows("ai_conversations", "select" to "id", "updated_at" to "gte.$since")
      .mapNotNull { (it as? JsonObject)?.text("id")?.let(::uuid) }

  /** Every conversation the account keeps, through `remove_ai_conversations` with none named. */
  suspend fun removeAll() {
    rest().perform("remove_ai_conversations", buildJsonObject { put("p_conversation", JsonNull) })
  }

  /** Where a shared chat is read, the site's `sharedChatHref`. */
  fun link(share: UUID): String = "${site.trimEnd('/')}/chat/${share.wire}"

  /** A link to the conversation as it stands now; sharing again carries the same link on to the newer messages. */
  suspend fun share(id: UUID): String {
    val answer = rest().value("share_ai_conversation", buildJsonObject { put("p_conversation", id.wire) })
    val share = (answer as? JsonPrimitive)?.contentOrNull?.let(::uuid) ?: throw IOException("no link")
    return link(share)
  }

  /** The conversation's link as it stands, or null where it is not shared. */
  /**
   * A chat's questions on one day, as History lists them: the latest asked, when, and how many.
   * Questions alone: History holds what the reader asked, and the chat holds the answers.
   */
  data class Questions(val conversation: UUID, val day: java.time.LocalDate, val latest: String, val at: Instant, val count: Int) {
    val id: String get() = "$conversation-$day"
  }

  /** The account's latest questions to SubmissionAI, a chat's on one day gathered as one, the latest first. */
  suspend fun questions(limit: Int = 500, zone: java.time.ZoneId = java.time.ZoneId.systemDefault()): List<Questions> {
    val rows =
      rest().rows("ai_messages", "select" to "conversation_id,text,created_at", "role" to "eq.user", "order" to "created_at.desc", "limit" to "$limit")
    return gather(
      rows.mapNotNull { row ->
        val json = row as? JsonObject ?: return@mapNotNull null
        val id = json.text("conversation_id")?.let(::uuid) ?: return@mapNotNull null
        val at = json.text("created_at")?.let { runCatching { java.time.OffsetDateTime.parse(it).toInstant() }.getOrNull() } ?: return@mapNotNull null
        Triple(id, json.text("text").orEmpty(), at)
      },
      zone,
    )
  }

  /** The Library work a conversation was asked about, if any, with its title, as the iOS app's `work(of:)`. */
  suspend fun work(id: UUID): WorkScope? {
    val rest = rest()
    val work =
      rest.rows("ai_conversations", "select" to "work", "id" to "eq.${id.wire}", "limit" to "1")
        .firstNotNullOfOrNull { (it as? JsonObject)?.text("work") } ?: return null
    val title = rest.rows("library_works", "select" to "title", "id" to "eq.$work", "limit" to "1").firstNotNullOfOrNull { (it as? JsonObject)?.text("title") }
    return WorkScope(work, title.orEmpty())
  }

  suspend fun sharedLink(id: UUID): String? =
    rest().rows("ai_conversations", "select" to "share_id", "id" to "eq.${id.wire}", "limit" to "1")
      .firstNotNullOfOrNull { (it as? JsonObject)?.text("share_id")?.let(::uuid) }?.let(::link)

  /** Takes a conversation's link away: it opens nothing after. */
  suspend fun unshare(id: UUID) {
    rest().perform("unshare_ai_conversation", buildJsonObject { put("p_conversation", id.wire) })
  }

  suspend fun rename(id: UUID, title: String) {
    rest().perform(
      "rename_ai_conversation",
      buildJsonObject {
        put("p_conversation", id.wire)
        put("p_title", title)
      },
    )
  }

  /** Every row of a read, a page at a time: one answer stops at the API's row cap, which a long conversation outgrows. */
  private suspend fun paged(page: suspend (Int) -> JsonArray): List<kotlinx.serialization.json.JsonElement> {
    val rows = mutableListOf<kotlinx.serialization.json.JsonElement>()
    while (true) {
      val next = page(rows.size)
      rows.addAll(next)
      if (next.size < CAP) return rows
    }
  }

  companion object {
    const val PAGE = 100

    /** The most rows the API answers one read with (`max_rows` in the stack's config). */
    private const val CAP = 1000

    /** A title as the service keeps it (`rename_ai_conversation`). */
    const val TITLE_LIMIT = 120

    /** A title's runs of space as one, as the service keeps it. */
    /** Questions as they came, the latest first, a chat's on one day gathered as one row. */
    fun gather(asked: List<Triple<UUID, String, Instant>>, zone: java.time.ZoneId): List<Questions> {
      val gathered = LinkedHashMap<String, Questions>()
      for ((conversation, text, at) in asked) {
        val one = Questions(conversation, at.atZone(zone).toLocalDate(), text, at, 1)
        val had = gathered[one.id]
        gathered[one.id] = had?.copy(count = had.count + 1) ?: one
      }
      return gathered.values.toList()
    }

    fun tidy(title: String): String = title.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ").take(TITLE_LIMIT)

    private val UUID.wire: String get() = toString().lowercase()

    private fun uuid(text: String): UUID? = runCatching { UUID.fromString(text) }.getOrNull()

    private fun instant(text: String): Instant? = runCatching { OffsetDateTime.parse(text).toInstant() }.getOrElse { runCatching { Instant.parse(text) }.getOrNull() }

    private fun JsonObject.text(name: String) = (this[name] as? JsonPrimitive)?.contentOrNull

    private fun JsonObject.int(name: String) = (this[name] as? JsonPrimitive)?.intOrNull
  }
}
