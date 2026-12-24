package org.wikisubmission.android.features.account

import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.wikisubmission.android.backend.RestException

/** Why the site did not save an edit, in the dashboard's words, or why the database refused an ask, in the app's. */
class ContributeRefused(message: String) : IOException(message)

/**
 * Permissions and the edits they allow, as the iOS app's `Contribute`. The edits go through the
 * site's `/api/contribute`, which runs the dashboard's own action by its name, so the checks of a
 * field and the site's refresh are the dashboard's. Access itself (asking, withdrawing, leaving and
 * what the person holds) is the database's functions, called as the account.
 */
class Contribute(private val account: Account, private val siteUrl: String, private val words: Words) {
  /** The app's words for each refusal, from its strings. */
  class Words(
    val signIn: String,
    val already: String,
    val notOpen: String,
    val tooMany: String,
    val tooManyToday: String,
    val noScope: String,
    val noRequest: String,
    val noGrant: String,
    val notRequested: String,
    val tryAgain: String,
    val notSaved: String,
    val siteNotReady: String,
    val suggestSignIn: String,
    val sayWhat: String,
    val tooManySuggestions: String,
    val gone: String,
    val notSent: String,
  )

  /** A grant the person holds (`contribution_access`): what it covers, by the title the database gives it. */
  @Serializable
  data class Grant(val concern: String, val scope: String, val title: String, val community: String? = null) {
    val id: String get() = "$concern $scope"
  }

  /** A request the person made (`contribution_request_list`), open ones first. */
  @Serializable
  data class Ask(
    val id: String,
    val concern: String,
    val scope: String,
    val title: String,
    val community: String? = null,
    val note: String = "",
    val answer: String = "",
    /** pending, approved, declined, withdrawn or closed. */
    val status: String,
  ) {
    val isOpen: Boolean get() = status == "pending"
  }

  /** Where the person stands with a concern or a scope of it. */
  sealed interface Standing {
    data object Outside : Standing

    data object May : Standing

    data class Asked(val id: String) : Standing

    data object Ask : Standing
  }

  /** What the person may edit beyond their role. */
  suspend fun access(): List<Grant> = json.decodeFromJsonElement(signed().rpc("contribution_access", JsonObject(emptyMap())))

  /** The person's open requests, with at most `decided` of those already answered after them. */
  suspend fun requests(decided: Int = 1): List<Ask> =
    json.decodeFromJsonElement(signed().rpc("contribution_request_list", buildJsonObject { put("p_limit", decided) }))

  /** Asks to edit a concern, or a scope of it, with a note for whoever decides; asking again while one is open rewrites its note. */
  suspend fun ask(concern: String, scope: String = "", note: String): String =
    refused(words.notRequested) {
      val answer = signed().rpc("request_contribution", buildJsonObject {
        put("p_concern", concern)
        put("p_scope", scope)
        put("p_note", note)
      })
      (answer as? JsonPrimitive)?.contentOrNull.orEmpty()
    }

  /** Takes back one's own open request. */
  suspend fun withdraw(id: String) {
    refused(words.tryAgain) { signed().perform("withdraw_contribution_request", buildJsonObject { put("p_id", id.lowercase()) }) }
  }

  /**
   * Sends a suggested change to `subject` (a community's id) for whoever keeps it, as the iOS app's
   * `ChangeSuggestion.submit`.
   */
  suspend fun suggest(kind: String, subject: String, body: String) {
    try {
      signed().rpc("submit_suggestion", buildJsonObject {
        put("p_kind", kind)
        put("p_subject", subject)
        put("p_body", body.trim().take(2000))
      })
    } catch (refusal: RestException) {
      throw ContributeRefused(
        when (refusal.refusal) {
          "sign in to suggest a change" -> words.suggestSignIn
          "say what to change" -> words.sayWhat
          "too many open suggestions" -> words.tooManySuggestions
          "no such thing to change" -> words.gone
          else -> words.notSent
        },
      )
    } catch (offline: IOException) {
      if (offline is ContributeRefused) throw offline
      throw ContributeRefused(words.notSent)
    }
  }

  /** Gives up a grant of one's own. */
  suspend fun leave(concern: String, scope: String) {
    refused(words.tryAgain) {
      signed().perform("leave_contribution", buildJsonObject {
        put("p_concern", concern)
        put("p_scope", scope)
      })
    }
  }

  /**
   * Where the person stands, as the database's `can_contribute` decides at the write: a developer
   * and above may; a grant that covers it may; a request open for a scope that covers it has
   * asked; otherwise they may ask. Null where it could not be read, so nothing wrong is offered.
   */
  suspend fun standing(concern: String, scope: String, area: String? = null): Standing? {
    if (account.user.value == null) return Standing.Outside
    val profile = account.profile.value ?: return null
    if (profile.role >= Role.Developer) return Standing.May
    return runCatching {
      coroutineScope {
        val grants = async { access() }
        val asks = async { requests() }
        val covering = within(concern, scope, area)
        if (grants.await().any { it.concern == concern && it.scope in covering }) return@coroutineScope Standing.May
        val open = asks.await().filter { it.isOpen && it.concern == concern && it.scope in covering }
        (open.firstOrNull { it.scope == scope } ?: open.firstOrNull())?.let { Standing.Asked(it.id) } ?: Standing.Ask
      }
    }.getOrNull()
  }

  /** Whether the person may edit a concern or a scope of it; a failed read offers nothing. */
  suspend fun may(concern: String, scope: String = "", area: String? = null): Boolean = standing(concern, scope, area) == Standing.May

  /**
   * Runs one of the dashboard's actions with its arguments in the action's own order, through the
   * site. Throws `ContributeRefused` with the site's words where it refuses.
   */
  suspend fun call(action: String, vararg args: JsonElement): JsonObject {
    val token = account.accessToken() ?: throw ContributeRefused(words.signIn)
    val body = buildJsonObject {
      put("action", action)
      put("args", JsonArray(args.toList()))
    }
    return withContext(Dispatchers.IO) {
      val request =
        Request.Builder().url("${siteUrl.trimEnd('/')}/api/contribute")
          .header("authorization", "Bearer $token")
          .post(body.toString().toRequestBody("application/json".toMediaType()))
          .build()
      http.newCall(request).execute().use { response ->
        val reply = runCatching { Json.parseToJsonElement(response.body.string()) as JsonObject }.getOrNull()
        if (response.code == 200 && reply != null) return@use reply
        // No answer of the route's own with a 404 is a site that does not have the route yet.
        if (reply == null && response.code == 404) throw ContributeRefused(words.siteNotReady)
        throw ContributeRefused((reply?.get("error") as? JsonPrimitive)?.contentOrNull ?: words.notSaved)
      }
    }
  }

  private suspend fun signed() = account.signedTables() ?: throw ContributeRefused(words.signIn)

  /** The database's refusal in the app's words, by its message; `otherwise` where it said something else. */
  private suspend fun <T> refused(otherwise: String, run: suspend () -> T): T =
    try {
      run()
    } catch (refusal: RestException) {
      throw ContributeRefused(wordsFor(refusal.refusal) ?: otherwise)
    } catch (offline: IOException) {
      if (offline is ContributeRefused) throw offline
      throw ContributeRefused(otherwise)
    }

  private fun wordsFor(message: String?): String? =
    when (message) {
      "sign in to ask" -> words.signIn
      "you may already edit this" -> words.already
      "not open to members" -> words.notOpen
      "too many open requests" -> words.tooMany
      "too many requests today" -> words.tooManyToday
      "no such scope for this concern" -> words.noScope
      "no open request" -> words.noRequest
      "no such grant" -> words.noGrant
      else -> null
    }

  companion object {
    private val json = Json { ignoreUnknownKeys = true }
    private val http = OkHttpClient.Builder().callTimeout(30, TimeUnit.SECONDS).build()

    /**
     * The scopes whose grant covers `scope`, as the database's `contribution_within` reads them:
     * the whole concern (''), the scope itself, and for one community the area it is listed under.
     */
    fun within(concern: String, scope: String, area: String? = null): Set<String> =
      buildSet {
        add("")
        add(scope)
        if (scope.startsWith("community:") && !area.isNullOrEmpty()) add(area)
      }

    /**
     * What Settings' Permissions row says at its trailing end, short enough never to be cut: All
     * for a developer and above, else how many things the person may edit, Requested while they
     * hold none and wait on an answer.
     */
    fun summary(grants: Int, open: Int, everything: Boolean, all: String, requested: String): String =
      when {
        everything -> all
        grants > 0 -> grants.toString()
        open > 0 -> requested
        else -> ""
      }
  }
}
