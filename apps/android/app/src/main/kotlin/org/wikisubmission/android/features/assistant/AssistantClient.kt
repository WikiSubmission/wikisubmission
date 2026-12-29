package org.wikisubmission.android.features.assistant

import java.io.IOException
import java.time.Instant
import java.util.UUID
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.FlowCollector
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import okhttp3.Call
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.wikisubmission.android.features.quran.Translation
import org.wikisubmission.android.features.quran.VerseKey

/**
 * SubmissionAI's service as the iOS app's `AssistantClient` asks it: a question sent with what was
 * said before it, and the answer read as it is written, line by line (`ndjson`). Every request
 * asks the consent first (`AIConsent`); a signed-in reader's carries their token, a guest's the anon key.
 */
class AssistantClient(
  private val aiUrl: String,
  private val anonKey: String,
  private val consent: AIConsent,
  private val token: suspend () -> String?,
  /** The translation the reader's verse cards show, which the words an answer marks on them are copied from. */
  private val translation: () -> Translation,
  // An answer can take a minute to begin; the read waits on each line rather than the whole.
  private val http: OkHttpClient = OkHttpClient.Builder().readTimeout(150, TimeUnit.SECONDS).build(),
) {
  /** The search's reads end sooner than an answer's: Search gives up on its own deadline. */
  private val reads: OkHttpClient = http.newBuilder().readTimeout(30, TimeUnit.SECONDS).build()

  /** What an answer drew on, as the service names it, kept whole beside its fields to share as it came. */
  data class Source(
    val kind: String,
    val label: String,
    val chapter: Int? = null,
    val verse: Int? = null,
    val number: Int? = null,
    val block: Int? = null,
    val detail: String? = null,
    val from: String? = null,
    val url: String? = null,
    val footnote: Int? = null,
    val raw: JsonObject = JsonObject(emptyMap()),
  ) {
    val isVerseNote: Boolean get() = kind == "verse" && (raw["note"] as? JsonPrimitive)?.booleanOrNull == true
    val verseKey: VerseKey? get() = if (kind == "verse" && chapter != null && verse != null) VerseKey(chapter, verse) else null

    companion object {
      fun of(json: JsonObject): Source? {
        fun text(name: String) = (json[name] as? JsonPrimitive)?.contentOrNull
        fun number(name: String) = (json[name] as? JsonPrimitive)?.intOrNull
        val kind = text("kind") ?: return null
        return Source(kind, text("label").orEmpty(), number("chapter"), number("verse"), number("number"), number("block"), text("detail"), text("from"), text("url"), number("footnote"), json)
      }
    }
  }

  /**
   * Why the service did not answer, as the iOS app's `Refusal`: its words, and what a reader can
   * do about it.
   */
  data class Refusal(
    val error: String? = null,
    val reason: String? = null,
    val retryAfter: Double? = null,
    val resetsAt: String? = null,
    val message: String? = null,
  ) {
    /** When the allowance resets, where the service said. */
    val reset: Instant? get() = resetsAt?.let { runCatching { Instant.parse(it) }.getOrNull() }

    /** A guest who has had the day's share: signing in gives more. */
    val asksSignIn: Boolean get() = reason == "guest_daily"

    /** The day's deeper answers are spent; a quick one would still answer. */
    val deepSpent: Boolean get() = reason == "deep_daily"

    /** Asking again a little later would answer. */
    val retryable: Boolean get() = reason == "burst" || reason == "busy" || (reason == null && error != "input" && error != "declined")

    /** Whether the words are about an allowance, which the reset follows. */
    val limited: Boolean get() = reason != null && reason != "busy" && reason != "burst"

    companion object {
      val unanswered = Refusal()

      fun of(json: JsonObject?): Refusal {
        if (json == null) return unanswered
        fun text(name: String) = (json[name] as? JsonPrimitive)?.contentOrNull
        return Refusal(text("error"), text("reason"), (json["retryAfter"] as? JsonPrimitive)?.doubleOrNull, text("resetsAt"), text("message"))
      }
    }
  }

  /** One part of an answer as it comes. */
  sealed interface Part {
    data class Text(val text: String) : Part

    /** What was written so far is withdrawn; the answer starts again. */
    data object Reset : Part

    data class Done(val text: String, val sources: List<Source>, val sealed: String?) : Part

    data class FollowUps(val questions: List<String>) : Part

    data class Refused(val refusal: Refusal) : Part
  }

  /** A turn of a guest's conversation, which the phone holds and sends. */
  data class Turn(val role: String, val text: String)

  /**
   * Asks `message` in `scope`, or about one Library `work` alone; `deep` asks for the deeper model,
   * which the service gives a signed-in reader alone. A signed-in reader's conversation is named by
   * `conversation` and this send by `request`, and the service holds the turns; a guest sends `turns`.
   * A stream that ends before the answer does is a refusal, never an answer cut silently short.
   */
  fun chat(message: String, turns: List<Turn>, scope: String, work: String? = null, deep: Boolean = false, conversation: UUID?, request: UUID?, seed: Opening? = null): Flow<Part> =
    flow {
      // Nothing leaves the phone before the person has turned SubmissionAI on.
      if (!consent.allowed) {
        emit(Part.Refused(Refusal.unanswered))
        return@flow
      }
      val signedIn = token()
      val body =
        buildJsonObject {
          put("message", message)
          put("deep", deep)
          put("scope", scope)
          put("followUps", true)
          put("cards", true)
          put("translation", translation().column)
          if (work != null) put("work", work)
          if (signedIn != null && conversation != null && request != null) {
            put("conversation", conversation.toString().lowercase())
            put("request", request.toString().lowercase())
            // The overview the chat opened on, for the service to keep as its first answer.
            if (seed != null) put("seed", seedJson(seed))
          } else {
            putJsonArray("turns") {
              for (turn in turns.takeLast(MAX_TURNS)) addJsonObject {
                put("role", turn.role)
                put("text", turn.text.take(MAX_TURN_CHARS))
              }
            }
          }
        }
      val url = aiUrl.toHttpUrl().newBuilder().addQueryParameter("task", "chat").addQueryParameter("stream", "1").build()
      val call =
        http.newCall(
          Request.Builder().url(url)
            .header("authorization", "Bearer ${signedIn ?: anonKey}")
            .header("apikey", anonKey)
            .post(body.toString().toRequestBody("application/json".toMediaType()))
            .build(),
        )
      // Stop cancels the collector; the call is cancelled with it, so a read blocked on the socket
      // ends at once and the service sees the connection close, rather than when the next line comes.
      coroutineScope {
        val stop = launch { try { awaitCancellation() } finally { call.cancel() } }
        try { stream(call) } finally { stop.cancel() }
      }
    }.flowOn(Dispatchers.IO)

  /** The answer's lines as they come, from the call `chat` made. */
  private suspend fun FlowCollector<Part>.stream(call: Call) {
    val response = try { call.execute() } catch (failed: IOException) { emit(Part.Refused(Refusal.unanswered)); return }
    response.use {
      val type = it.header("content-type").orEmpty()
      if (!it.isSuccessful || !type.contains("ndjson")) {
        val raw = runCatching { Json.parseToJsonElement(it.body.string()).jsonObject }.getOrNull()
        emit(Part.Refused(Refusal.of(raw)))
        return@use
      }
      val source = it.body.source()
      var finished = false
      try {
        while (true) {
          currentCoroutineContext().ensureActive()
          val line = source.readUtf8Line() ?: break
          val part = part(line) ?: continue
          if (part is Part.Done || part is Part.Refused) finished = true
          emit(part)
        }
      } catch (cut: IOException) {
        // The connection ended under the answer: said below, as an answer that never finished.
      }
      if (!finished) emit(Part.Refused(Refusal.unanswered))
    }
  }

  /**
   * A search's overview a chat opens on, as the iOS app's `Opening`: the question it answers, its
   * words, and its sources as the service wrote them with the seal on them, which lets the service
   * keep it as its own when a signed-in reader follows it up, and a guest share it.
   */
  data class Opening(val question: String, val text: String, val sources: List<Source>, val seal: String?)

  /** The overview as the chat and open tasks read their `seed`. */
  fun seedJson(seed: Opening): JsonObject =
    buildJsonObject {
      put("question", seed.question)
      put("text", seed.text)
      put("sources", JsonArray(seed.sources.map { it.raw }))
      if (seed.seal != null) put("seal", seed.seal)
    }

  /**
   * Keeps a signed-in reader's chat opened on an overview as a conversation at once (`POST
   * ?task=open`), in Chats and shareable before they write anything; the overview's seal goes with it.
   */
  suspend fun open(conversation: UUID, opening: Opening, scope: String, work: String?) =
    withContext(Dispatchers.IO) {
      if (!consent.allowed) throw IOException("AI is off")
      val signedIn = token() ?: throw IOException("signed out")
      val body =
        buildJsonObject {
          put("conversation", conversation.toString().lowercase())
          put("scope", scope)
          if (work != null) put("work", work)
          put("seed", seedJson(opening))
        }
      val url = aiUrl.toHttpUrl().newBuilder().addQueryParameter("task", "open").build()
      val request =
        Request.Builder().url(url)
          .header("authorization", "Bearer $signedIn")
          .header("apikey", anonKey)
          .post(body.toString().toRequestBody("application/json".toMediaType()))
          .build()
      http.newCall(request).execute().use { if (!it.isSuccessful) throw IOException("open answered ${it.code}") }
    }

  /**
   * One GET of a task of the service (`search`, `overview`), with the session's token for its
   * allowance or the anon key: its status and its body. Nothing leaves the phone with AI off.
   */
  suspend fun read(task: String, query: List<Pair<String, String>>): Pair<Int, String> =
    withContext(Dispatchers.IO) {
      if (!consent.allowed) throw IOException("AI is off")
      val url = aiUrl.toHttpUrl().newBuilder().addQueryParameter("task", task).apply { for ((k, v) in query) addQueryParameter(k, v) }.build()
      val request = Request.Builder().url(url).header("authorization", "Bearer ${token() ?: anonKey}").header("apikey", anonKey).build()
      reads.newCall(request).execute().use { it.code to it.body.string() }
    }

  /** An answer as it goes to a guest's share link: its words, its seal, and its sources as they came. */
  data class SharedTurn(val role: String, val text: String, val seal: String?, val sources: List<Source>)

  /**
   * Keeps a guest's chat under a link, as the site's share does (`POST ?task=share`): the service
   * checks the seal on every answer, so the link holds its own words. Answers with the link's id.
   */
  suspend fun shareGuest(scope: String, work: String?, turns: List<SharedTurn>): UUID =
    withContext(Dispatchers.IO) {
      val body =
        buildJsonObject {
          put("scope", scope)
          if (work != null) put("work", work)
          putJsonArray("turns") {
            for (turn in turns) addJsonObject {
              put("role", turn.role)
              put("text", turn.text)
              if (turn.seal != null) {
                put("sources", JsonArray(turn.sources.map { it.raw }))
                put("seal", turn.seal)
              } else {
                put("sources", JsonArray(emptyList()))
              }
            }
          }
        }
      val url = aiUrl.toHttpUrl().newBuilder().addQueryParameter("task", "share").build()
      val request =
        Request.Builder().url(url)
          .header("authorization", "Bearer $anonKey")
          .header("apikey", anonKey)
          .post(body.toString().toRequestBody("application/json".toMediaType()))
          .build()
      http.newCall(request).execute().use {
        if (!it.isSuccessful) throw IOException("share answered ${it.code}")
        val share = (Json.parseToJsonElement(it.body.string()).jsonObject["share"] as? JsonPrimitive)?.contentOrNull
        share?.let { id -> runCatching { UUID.fromString(id) }.getOrNull() } ?: throw IOException("no link")
      }
    }

  /** A guest's day, which only the ai service can count (`GET ?task=allowance`), in `my_ai_allowance`'s shape. */
  suspend fun guestAllowance(): Allowance =
    withContext(Dispatchers.IO) {
      val url = aiUrl.toHttpUrl().newBuilder().addQueryParameter("task", "allowance").build()
      val request = Request.Builder().url(url).header("authorization", "Bearer $anonKey").header("apikey", anonKey).build()
      http.newCall(request).execute().use {
        if (!it.isSuccessful) throw IOException("allowance answered ${it.code}")
        Allowance.of(Json.parseToJsonElement(it.body.string()).jsonObject) ?: throw IOException("no allowance")
      }
    }

  companion object {
    /** `MAX_TURNS` and `MAX_TURN_CHARS` in the contract. */
    const val MAX_TURNS = 8
    const val MAX_TURN_CHARS = 1500

    /** One line of the stream as a part, or null for a line that says nothing this build reads. */
    fun part(line: String): Part? {
      if (line.isBlank()) return null
      val json = runCatching { Json.parseToJsonElement(line).jsonObject }.getOrNull() ?: return null
      fun text(name: String) = (json[name] as? JsonPrimitive)?.contentOrNull
      return when (text("type")) {
        "text" -> Part.Text(text("text").orEmpty())
        "reset" -> Part.Reset
        "done" ->
          Part.Done(
            text("text").orEmpty(),
            (json["sources"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonObject)?.let(Source::of) },
            text("seal"),
          )
        "followups" -> Part.FollowUps((json["questions"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull })
        "error" ->
          Part.Refused(
            Refusal.of(
              buildJsonObject {
                text("error")?.let { put("error", it) }
                text("reason")?.let { put("reason", it) }
                (json["retryAfter"] as? JsonPrimitive)?.let { put("retryAfter", it) }
                text("resetsAt")?.let { put("resetsAt", it) }
                text("message")?.let { put("message", it) }
              },
            ),
          )
        else -> null
      }
    }
  }
}
