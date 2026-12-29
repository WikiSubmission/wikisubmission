package org.wikisubmission.android.features.assistant

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.io.IOException
import java.util.UUID
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import org.wikisubmission.android.app.LocalStore
import org.wikisubmission.android.backend.Tables
import org.wikisubmission.android.features.quran.VerseKey

/** One turn of a chat: a question, or an answer and how it ended. */
data class ChatMessage(
  val role: String,
  val text: String,
  val id: String = UUID.randomUUID().toString(),
  val sources: List<AssistantClient.Source> = emptyList(),
  val failed: Boolean = false,
  val refusal: AssistantClient.Refusal? = null,
  val cutShort: Boolean = false,
  val stopped: Boolean = false,
  /** Answered in Fast where a deeper answer was asked and the day's were spent. */
  val fellBack: Boolean = false,
  /** The send it answers, so Try again asks under it and the service replaces it. */
  val request: UUID? = null,
  /** The question it answers, as it was sent. */
  val question: String? = null,
  val sealed: String? = null,
  val followUps: List<String> = emptyList(),
  /** Its words held back, because the account can no longer read what it drew on. */
  val withheld: Boolean = false,
)

/**
 * A conversation held apart from the screen that shows it, as the iOS app's `ChatSession`: an answer
 * on its way goes on when the chat is left or covered, and stands written when it is opened again.
 */
class ChatSession(
  val id: String,
  private val client: AssistantClient,
  private val scope: CoroutineScope,
  private val preferences: ChatPreferences,
  /** The kept conversations, read for an answer the stream never brought. */
  private val reads: Conversations? = null,
) {
  val messages = mutableStateListOf<ChatMessage>()
  var answering by mutableStateOf(false)
    private set
  var chosenScope by mutableStateOf("everything")
  var aboutVerse by mutableStateOf<VerseKey?>(null)
  var aboutSura by mutableStateOf<Int?>(null)

  /** One Library work the answers draw on alone, as the site's Ask on a work; a scope chosen lets it go. */
  var aboutWork by mutableStateOf<WorkScope?>(null)

  /** What the conversation is about, as the chat attaches it; null for one about everything. */
  val subject: ChatSubject? get() = ChatSubject.of(aboutWork, aboutVerse, aboutSura)
  var conversation: UUID? = null
    private set

  /**
   * The search's overview the chat opened on, sent with the first question of a kept
   * conversation for the service to keep as its first answer, until the service holds it.
   */
  private var seed: AssistantClient.Opening? = null

  /** Whether a kept conversation is being read in. */
  var opening by mutableStateOf(false)
    private set

  /** A guest's link and how many turns it holds, so it is made again once more is said. */
  var guestLink: Pair<Int, String>? = null
  private var inFlight: Job? = null

  /** The message the field waits on; once its answer is done the field is let go while follow-ups come. */
  private var asking: String? = null

  /** Words come but not yet set on the screen, so Stop can set them before it ends. */
  private var unshown = StringBuilder()
  private val felt = MutableSharedFlow<Feel>(extraBufferCapacity = 4)

  /** When the screen gives a touch: as a question goes, as an answer is written, or as it fails. */
  val feels: SharedFlow<Feel> = felt

  enum class Feel { Tap, Success, Failure }

  /**
   * Ends the answer on its way, marked stopped with Try again. What it had written stands, every
   * word that had come included; one stopped before its first words says so.
   */
  fun stop(stoppedWords: String) {
    val job = inFlight ?: return
    inFlight = null
    asking = null
    job.cancel()
    answering = false
    val i = messages.indexOfLast { it.role == ASSISTANT }
    if (i >= 0 && messages[i].request != null && !messages[i].failed) {
      var text = messages[i].text + unshown
      if (text.isEmpty()) text = stoppedWords
      messages[i] = messages[i].copy(text = text, stopped = true)
    }
    unshown = StringBuilder()
  }

  /**
   * A kept conversation, in place of what is here, as the iOS app's `load`: its turns, a withheld
   * answer's words left out, and an answer cut short asked again under its own send.
   */
  suspend fun load(id: UUID, conversations: Conversations, failedWords: String) {
    opening = true
    try {
      val stored = conversations.messages(id)
      conversation = id
      aboutWork = runCatching { conversations.work(id) }.getOrNull()
      val read =
        stored.map { turn ->
          ChatMessage(turn.role, if (turn.withheld) "" else turn.text, sources = turn.sources, cutShort = turn.status != "done", withheld = turn.withheld)
        }.toMutableList()
      val last = stored.lastOrNull()
      if (last != null && last.role == ASSISTANT && last.status != "done" && stored.size >= 2) {
        runCatching { conversations.requests(id) }.getOrNull()?.get(last.seq)?.let { request ->
          read[read.lastIndex] = read.last().copy(request = request, question = stored[stored.size - 2].text)
        }
      }
      messages.clear()
      messages += read
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
      throw cancelled
    } catch (failed: Exception) {
      messages.clear()
      messages += ChatMessage(ASSISTANT, failedWords, failed = true)
    } finally {
      opening = false
    }
  }

  /**
   * Opens on a search's overview as its first answer, as the iOS app's `begin`: the question and
   * the overview stand at once. Signed in, it is a kept conversation at once, in Chats and
   * shareable before anything is written; where that fails, the first question carries it.
   */
  fun openOn(opening: AssistantClient.Opening, signedIn: Boolean) {
    seed = opening
    messages += ChatMessage(USER, opening.question)
    messages += ChatMessage(ASSISTANT, opening.text, sources = opening.sources, sealed = opening.seal)
    if (!signedIn) return
    val id = UUID.randomUUID().also { conversation = it }
    scope.launch {
      val kept = runCatching { client.open(id, opening, chosenScope, aboutWork?.id) }.isSuccess
      if (kept && conversation == id) seed = null
    }
  }

  /** A new conversation: nothing said, and what it was about let go. */
  fun clear(stoppedWords: String) {
    stop(stoppedWords)
    messages.clear()
    seed = null
    conversation = null
    guestLink = null
    aboutVerse = null
    aboutSura = null
    aboutWork = null
  }

  /**
   * Whether the chat can be shared as it stands, as the iOS app's `canShare`: a kept conversation
   * once anything is answered; a guest's when every answer is whole and sealed, since an answer
   * drawn on protected material has no seal and keeps the chat off any link.
   */
  fun canShare(signedIn: Boolean): Boolean {
    if (answering || messages.firstOrNull()?.role != USER || messages.none { it.role == ASSISTANT }) return false
    if (messages.any { it.failed || it.withheld || it.stopped || it.cutShort }) return false
    if (signedIn) return conversation != null
    return messages.all { it.role != ASSISTANT || it.sealed != null }
  }

  fun ask(question: String, request: UUID, deep: Boolean, signedIn: Boolean, fellBack: Boolean = false) {
    val turns = messages.filter { !it.failed && !it.withheld }.map { AssistantClient.Turn(it.role, it.text) }
    if (signedIn && conversation == null) conversation = UUID.randomUUID()
    val pending = ChatMessage(ASSISTANT, "", request = request, question = question, fellBack = fellBack)
    messages += ChatMessage(USER, question)
    messages += pending
    val id = pending.id
    asking = id
    answering = true
    felt.tryEmit(Feel.Tap)
    fun letGo() {
      if (asking != id) return
      asking = null
      answering = false
      inFlight = null
    }
    fun update(change: (ChatMessage) -> ChatMessage) {
      val i = messages.indexOfFirst { it.id == id }
      if (i >= 0) messages[i] = change(messages[i])
    }
    val buffer = StringBuilder().also { unshown = it }
    inFlight =
      scope.launch {
        var shown = 0L
        // Words are gathered and set a few times a second, so a long answer is not set again on every one.
        fun flush(force: Boolean = false) {
          if (buffer.isEmpty() || (!force && System.currentTimeMillis() - shown < FLUSH_MS)) return
          val words = buffer.toString()
          buffer.clear()
          update { it.copy(text = it.text + words) }
          shown = System.currentTimeMillis()
        }
        val began = System.currentTimeMillis()
        val saved = if (signedIn) conversation else null
        // The send as its conversation keeps it; null for a guest's, or where it could not be read.
        suspend fun held(): Conversations.Kept? {
          if (saved == null || reads == null) return null
          return try {
            reads.kept(saved, request)
          } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
          } catch (failed: Exception) {
            null
          }
        }
        try {
          while (true) {
            // Why this send ended without an answer, where it did.
            var ended: AssistantClient.Refusal? = null
            client.chat(question, turns, chosenScope, work = aboutWork?.id, deep = deep, conversation = saved, request = request, seed = seed.takeIf { signedIn }).collect { part ->
              when (part) {
                is AssistantClient.Part.Text -> {
                  buffer.append(part.text)
                  flush()
                }
                AssistantClient.Part.Reset -> {
                  buffer.clear()
                  update { it.copy(text = "") }
                }
                is AssistantClient.Part.Done -> {
                  buffer.clear()
                  update { it.copy(text = part.text, sources = part.sources, sealed = part.sealed) }
                  // The service keeps the overview with the first answer.
                  seed = null
                  felt.tryEmit(Feel.Success)
                  // The field is free now; the follow-ups may still come.
                  letGo()
                }
                is AssistantClient.Part.FollowUps -> update { it.copy(followUps = part.questions) }
                is AssistantClient.Part.Refused -> {
                  buffer.clear()
                  if (part.refusal.deepSpent && deep) {
                    // The day's deeper answers are spent: the chat turns to Fast and asks again
                    // itself, the answer saying so above it.
                    preferences.deep = false
                    val at = messages.indexOfFirst { it.id == id }
                    asking = null
                    answering = false
                    inFlight = null
                    if (at >= 1) {
                      messages.removeRange(at - 1, messages.size)
                      ask(question, request, deep = false, signedIn = signedIn, fellBack = true)
                    }
                    return@collect
                  }
                  ended = part.refusal
                }
              }
            }
            flush(force = true)
            val refusal = ended ?: break
            // The service writes on after a connection is lost and keeps what it wrote, so a kept
            // conversation is read for the answer, and looked at again while it is being written.
            fun waited() = System.currentTimeMillis() - began
            val recoverable = refusal.reason == "busy" || refusal == AssistantClient.Refusal.unanswered || refusal.error == "input"
            var step = next(refusal, if (recoverable) held() else null, waited(), deep)
            while (step == Next.Look) {
              delay(LOOK_MS)
              step = next(refusal, held(), waited(), deep)
            }
            when (step) {
              is Next.Show -> {
                val answer = step.answer
                update { it.copy(text = if (answer.withheld) "" else answer.text, sources = answer.sources, cutShort = answer.status != "done", withheld = answer.withheld) }
                if (answer.status == "done") {
                  seed = null
                  felt.tryEmit(Feel.Success)
                }
                break
              }
              // The service says how long to wait; the send goes again once it has, the dots still
              // going, rather than the reader being told to wait and press.
              is Next.Again -> delay(step.afterMs)
              else -> {
                update { it.copy(text = "", refusal = refusal, failed = true) }
                felt.tryEmit(Feel.Failure)
                break
              }
            }
          }
        } finally {
          letGo()
        }
      }
  }

  /**
   * A failed or unfinished answer asked again under the same request, so the service replaces it;
   * `deep` where the retry chooses the model itself, as Ask in fast mode does.
   */
  fun retry(message: ChatMessage, deep: Boolean, signedIn: Boolean) {
    val question = message.question ?: return
    val request = message.request ?: return
    if (answering) return
    val index = messages.indexOfFirst { it.id == message.id }
    if (index < 0) return
    // The question stays; the failed answer and the question that came with it go.
    messages.removeAt(index)
    if (index > 0 && messages[index - 1].role == USER) messages.removeAt(index - 1)
    ask(question, request, deep, signedIn)
  }

  /** What a send that ended without an answer does next (`next`). */
  sealed interface Next {
    /** The answer the conversation keeps stands in its place. */
    data class Show(val answer: Conversations.Stored) : Next

    /** The service is still writing it: the conversation is read again shortly. */
    data object Look : Next

    /** The reader is held by an answer still being written: the send goes again after the service's wait. */
    data class Again(val afterMs: Long) : Next

    /** Nothing more is waited for: the refusal stands, with Try again where asking again helps. */
    data object Stand : Next
  }

  companion object {
    const val USER = "user"
    const val ASSISTANT = "assistant"
    private const val FLUSH_MS = 80L

    /** How often a conversation is read again for an answer still being written. */
    private const val LOOK_MS = 2_000L

    /**
     * What a send does once it ends without an answer, as the iOS app's `ask` decides it. The
     * service admits a reader one answer at a time and writes on after a connection is lost, so
     * a send refused as `busy`, or one whose stream broke, is most often waiting on its own first
     * answer: a kept conversation is read for it, and a held send goes again once the service's
     * wait has passed. `kept` is the send as its conversation holds it, null for a guest's or
     * where it could not be read; `waitedMs` runs from the send, and nothing is waited for past
     * the longest the service holds a reader (`reserve_ai_chat`).
     */
    fun next(refusal: AssistantClient.Refusal, kept: Conversations.Kept?, waitedMs: Long, deep: Boolean): Next {
      val held = refusal.reason == "busy"
      val lost = refusal == AssistantClient.Refusal.unanswered
      val inTime = waitedMs < if (deep) 300_000L else 150_000L
      val answer = kept?.answer
      // Whole, it is the answer. Cut short, it stands as it is unless the reader is waiting on a
      // send of their own, which goes again and replaces it.
      if (answer != null && (answer.status == "done" || !held)) return Next.Show(answer)
      if ((held || lost) && kept != null && kept.asked && answer == null && inTime) return Next.Look
      if (held && inTime) return Next.Again((maxOf(1.0, refusal.retryAfter ?: 2.0) * 1000).toLong())
      return Next.Stand
    }

    /** The verse's or the sura's words a first question is sent with where it does not name it. */
    fun naming(question: String, verse: VerseKey?, sura: Int?, first: Boolean, verseLead: (String) -> String, suraLead: (String) -> String): String {
      if (!first) return question
      if (verse != null) return if (names(question, verse)) question else verseLead(verse.toString()) + question
      if (sura != null) return if (names(question, sura)) question else suraLead(sura.toString()) + question
      return question
    }

    /** Whether the words name the sura by its number, "sura 78", never in "sura 780" or "sura 78:1". */
    fun names(text: String, sura: Int): Boolean = Regex("""\bsura\s+$sura(?![\d:])""", RegexOption.IGNORE_CASE).containsMatchIn(text)

    /** Whether the words name the verse's key itself, not a longer number around it. */
    fun names(text: String, verse: VerseKey): Boolean {
      val key = verse.toString()
      var from = 0
      while (true) {
        val at = text.indexOf(key, from)
        if (at < 0) return false
        val before = text.getOrNull(at - 1)
        val after = text.getOrNull(at + key.length)
        fun bound(c: Char?) = c == null || (!c.isDigit() && c != ':')
        if (bound(before) && bound(after)) return true
        from = at + 1
      }
    }
  }
}

/** Whether a signed-in reader asks for deeper answers, as the iOS app's `ws.chat.deep`: off unless turned on. */
class ChatPreferences(private val store: LocalStore) {
  var deep: Boolean
    get() = (store.record(DEEP) as? JsonPrimitive)?.booleanOrNull ?: false
    set(value) { store.keep(DEEP, JsonPrimitive(value)) }

  fun reset() = store.forget(DEEP)

  private companion object {
    const val DEEP = "chat_deep"
  }
}

/**
 * The current conversation, one at a time, as the iOS app's `ChatStore`: a chat opened plainly
 * while it is still answering takes it up again, and any other new chat takes its place, ending
 * any answer the old one had on its way.
 */
class Chats(
  val client: AssistantClient,
  private val scope: CoroutineScope,
  val preferences: ChatPreferences,
  private val reads: Conversations? = null,
) {
  var current: ChatSession? = null
    private set

  /** The session a chat screen shows, by the id it keeps across a rotation. */
  /**
   * The id a chat opening a kept conversation takes: the current one's where it already holds
   * that conversation, else a new one.
   */
  fun resuming(conversation: UUID): String = current?.takeIf { it.conversation == conversation }?.id ?: UUID.randomUUID().toString()

  fun session(id: String, stoppedWords: String): ChatSession {
    current?.let { if (it.id == id) return it }
    current?.stop(stoppedWords)
    return ChatSession(id, client, scope, preferences, reads).also { current = it }
  }

  /** The id a newly opened chat takes: the current one's where it opens plainly while that is answering. */
  fun opening(plain: Boolean): String = current?.takeIf { plain && it.answering }?.id ?: UUID.randomUUID().toString()

  /** As on a fresh install. */
  fun reset(stoppedWords: String) {
    current?.stop(stoppedWords)
    current = null
    preferences.reset()
  }
}

/**
 * The questions the chat opens on, as the iOS app's `Suggestions.questions`: the daily run's
 * (`quran_suggestions`), the site's own until it has written any, the last read kept on the phone
 * so they stand at once and without a connection. Read once a launch and again as Explore shows
 * them (`engaged`), so a phone left open past the run comes to the new day's.
 */
class ChatQuestions(private val tables: Tables, private val store: LocalStore) {
  private val state = MutableStateFlow(kept())
  val questions: StateFlow<List<String>> = state
  private val reading = Mutex()

  suspend fun load() {
    if (!reading.tryLock()) return
    try {
      val rows = tables.rows("quran_suggestions", "select" to "title", "section" to "eq.questions", "kind" to "eq.question", "order" to "position")
      val read = rows.mapNotNull { ((it as? JsonObject)?.get("title") as? JsonPrimitive)?.contentOrNull }
      store.keep(KEPT, JsonArray(read.map(::JsonPrimitive)))
      state.value = read.ifEmpty { FALLBACK }
    } catch (failed: IOException) {
      // The kept questions stand.
    } finally {
      reading.unlock()
    }
  }

  private fun kept(): List<String> =
    (store.record(KEPT) as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.ifEmpty { FALLBACK }

  companion object {
    private const val KEPT = "chat_questions"

    /** The site's openings until the run has written any (`CHAT_EXAMPLES`). */
    val FALLBACK =
      listOf(
        "Why was the Quran revealed in Arabic?",
        "What does the Quran say about intercession?",
        "How should the Contact Prayers be observed?",
      )
  }
}

/**
 * The overviews a chat is opened on, held by a token while the chat's page is made, since a
 * page's arguments carry words alone; each is taken once.
 */
object ChatOpenings {
  private val held = java.util.concurrent.ConcurrentHashMap<String, AssistantClient.Opening>()

  fun hold(opening: AssistantClient.Opening): String = UUID.randomUUID().toString().also { held[it] = opening }

  fun take(token: String): AssistantClient.Opening? = if (token.isEmpty()) null else held.remove(token)
}
