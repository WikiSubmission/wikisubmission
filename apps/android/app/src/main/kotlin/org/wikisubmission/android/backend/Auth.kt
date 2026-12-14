package org.wikisubmission.android.backend

import java.io.IOException
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

/** Where the app keeps what must stay secret on the phone: the session, sealed. */
interface Vault {
  fun read(name: String): String?

  fun write(name: String, value: String?)
}

/** An account as Auth reports it: who, since when, and the providers it signs in with. */
@Serializable
data class AuthUser(
  val id: String,
  val email: String? = null,
  @SerialName("created_at") val createdAt: String? = null,
  @SerialName("app_metadata") val appMetadata: JsonObject = JsonObject(emptyMap()),
  @SerialName("user_metadata") val userMetadata: JsonObject = JsonObject(emptyMap()),
  val identities: List<Identity> = emptyList(),
) {
  @Serializable data class Identity(val provider: String)

  /**
   * The provider the account signs in with, for the mark beside its address: Apple or Google among
   * its identities, else the one Auth names first, since a session's user may come without them.
   */
  val provider: String?
    get() =
      identities.map { it.provider }.firstOrNull { it == "apple" || it == "google" }
        ?: (appMetadata["provider"] as? kotlinx.serialization.json.JsonPrimitive)?.content
}

/** A session: the token a request carries, the one that renews it, when the first runs out. */
@Serializable
data class AuthSession(
  @SerialName("access_token") val accessToken: String,
  @SerialName("refresh_token") val refreshToken: String,
  @SerialName("expires_at") val expiresAt: Long,
  val user: AuthUser,
)

/** Auth refused, with the words it gave. */
class AuthException(val status: Int, message: String) : IOException(message)

/**
 * Sign-in through Supabase Auth, as the iOS app's SDK does it: a provider's page in the browser
 * with a PKCE challenge, back to the app's own address (`CALLBACK`, the one the iOS app returns
 * to, which Auth's allow list already holds), where the code is traded for a session. The session
 * is kept sealed in the `Vault`, renewed shortly before it runs out, and let go on sign-out or
 * when Auth no longer takes its refresh token. Requests go straight to Auth over HTTP, as the
 * tables' reads go to PostgREST (`Rest`).
 */
class Auth(
  private val base: String,
  private val key: String,
  private val vault: Vault,
  private val http: OkHttpClient = OkHttpClient(),
  private val now: () -> Long = { System.currentTimeMillis() / 1000 },
) {
  private val json = Json { ignoreUnknownKeys = true }
  private val state = MutableStateFlow(restore())
  private val renewing = Mutex()
  val session: StateFlow<AuthSession?> = state

  /**
   * The provider's page through Auth, with a fresh verifier kept for the code that comes back;
   * kept in the vault, since the app may be ended while the browser is in front.
   */
  fun authorizeUrl(provider: String): String {
    val verifier = verifier()
    vault.write(VERIFIER, verifier)
    return "$base/auth/v1/authorize".toHttpUrl().newBuilder()
      .addQueryParameter("provider", provider)
      .addQueryParameter("redirect_to", CALLBACK)
      .addQueryParameter("code_challenge", challenge(verifier))
      .addQueryParameter("code_challenge_method", "s256")
      .build()
      .toString()
  }

  /**
   * The return from the browser: the code traded for a session, or the provider's refusal said.
   * A return with neither, or one with no verifier waiting, changes nothing.
   */
  suspend fun complete(query: Map<String, String>): AuthSession? {
    query["error_description"]?.let { throw AuthException(400, it) }
    query["error"]?.let { throw AuthException(400, it) }
    val code = query["code"] ?: return null
    val verifier = vault.read(VERIFIER) ?: return null
    val body = buildJsonObject {
      put("auth_code", code)
      put("code_verifier", verifier)
    }
    val signedIn = token("pkce", body)
    vault.write(VERIFIER, null)
    keep(signedIn)
    return signedIn
  }

  /**
   * The token a request carries, renewed first when it runs out within a minute. Null when no one
   * is signed in, or when Auth no longer takes the refresh token, which signs out. A renewal the
   * network cut short keeps the session and hands back the old token.
   */
  suspend fun accessToken(): String? =
    renewing.withLock {
      val held = state.value ?: return@withLock null
      if (held.expiresAt - now() > MARGIN) return@withLock held.accessToken
      try {
        val renewed = token("refresh_token", buildJsonObject { put("refresh_token", held.refreshToken) })
        keep(renewed)
        renewed.accessToken
      } catch (refused: AuthException) {
        if (refused.status in 400..499) keep(null)
        if (refused.status in 400..499) null else held.accessToken
      } catch (offline: IOException) {
        held.accessToken
      }
    }

  /** Signs out on this phone alone, as the iOS app does; the session goes even when Auth cannot be reached. */
  suspend fun signOut() {
    val token = state.value?.accessToken
    keep(null)
    if (token == null) return
    withContext(Dispatchers.IO) {
      runCatching {
        val request =
          Request.Builder().url("$base/auth/v1/logout?scope=local")
            .header("apikey", key)
            .header("Authorization", "Bearer $token")
            .post(ByteArray(0).toRequestBody())
            .build()
        http.newCall(request).execute().close()
      }
    }
  }

  /** The account read again, so a name or provider joined since shows. */
  suspend fun refreshUser() {
    val token = accessToken() ?: return
    val user =
      withContext(Dispatchers.IO) {
        val request = Request.Builder().url("$base/auth/v1/user").header("apikey", key).header("Authorization", "Bearer $token").build()
        http.newCall(request).execute().use { response ->
          val body = response.body.string()
          if (!response.isSuccessful) throw AuthException(response.code, body)
          json.decodeFromString(AuthUser.serializer(), body)
        }
      }
    state.value?.let { keep(it.copy(user = user)) }
  }

  /**
   * Tells the account which version of the app this is, in its metadata beside the other
   * platforms' (`app: { ios: "4.5", android: "1.0" }`), as the iOS app does, so the dashboard and a
   * notice's audience can tell it whether or not notifications are on. Written only when it
   * differs, so once per update; a failed write is tried again at the next launch.
   */
  suspend fun reportApp(version: String) {
    val held = state.value ?: return
    val reported = held.user.userMetadata["app"] as? JsonObject ?: JsonObject(emptyMap())
    if ((reported[PLATFORM] as? JsonPrimitive)?.contentOrNull == version) return
    val token = accessToken() ?: return
    val app = JsonObject(reported + (PLATFORM to JsonPrimitive(version)))
    val body = buildJsonObject { put("data", buildJsonObject { put("app", app) }) }
    val user =
      withContext(Dispatchers.IO) {
        val request =
          Request.Builder().url("$base/auth/v1/user")
            .header("apikey", key)
            .header("Authorization", "Bearer $token")
            .put(body.toString().toRequestBody("application/json".toMediaType()))
            .build()
        http.newCall(request).execute().use { response ->
          val text = response.body.string()
          if (!response.isSuccessful) throw AuthException(response.code, refusal(text))
          json.decodeFromString(AuthUser.serializer(), text)
        }
      }
    state.value?.takeIf { it.user.id == user.id }?.let { keep(it.copy(user = user)) }
  }

  private suspend fun token(grant: String, body: JsonObject): AuthSession =
    withContext(Dispatchers.IO) {
      val request =
        Request.Builder().url("$base/auth/v1/token?grant_type=$grant")
          .header("apikey", key)
          .header("Authorization", "Bearer $key")
          .post(body.toString().toRequestBody("application/json".toMediaType()))
          .build()
      http.newCall(request).execute().use { response ->
        val text = response.body.string()
        if (!response.isSuccessful) throw AuthException(response.code, refusal(text))
        json.decodeFromString(AuthSession.serializer(), text)
      }
    }

  /** Auth's own words for a refusal, where it gave them. */
  private fun refusal(body: String): String =
    runCatching {
      val fields = json.parseToJsonElement(body) as JsonObject
      listOf("error_description", "msg", "message", "error").firstNotNullOfOrNull { (fields[it] as? kotlinx.serialization.json.JsonPrimitive)?.content }
    }.getOrNull() ?: body.take(200)

  private fun keep(session: AuthSession?) {
    vault.write(SESSION, session?.let { json.encodeToString(AuthSession.serializer(), it) })
    state.value = session
  }

  private fun restore(): AuthSession? =
    vault.read(SESSION)?.let { runCatching { json.decodeFromString(AuthSession.serializer(), it) }.getOrNull() }

  companion object {
    /** Where a sign-in comes back to: the iOS app's own address, which Auth already allows. */
    const val CALLBACK = "org.wikisubmission://auth-callback"
    private const val SESSION = "session"
    private const val VERIFIER = "pkce_verifier"

    /** This app's key in the account's `app` metadata, as `app_versions_of` reads it. */
    private const val PLATFORM = "android"

    /** Renewed this many seconds before it runs out, so a request never carries a dead token. */
    private const val MARGIN = 60

    /** A PKCE verifier: 64 random bytes as unpadded base64url, within the 43 to 128 allowed. */
    fun verifier(): String {
      val bytes = ByteArray(VERIFIER_BYTES).also(SecureRandom()::nextBytes)
      return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    }

    /** Its S256 challenge, as RFC 7636 makes it. */
    fun challenge(verifier: String): String =
      Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII)))

    private const val VERIFIER_BYTES = 64
  }
}
