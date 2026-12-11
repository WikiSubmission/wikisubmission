package org.wikisubmission.android.features.account

import androidx.compose.runtime.staticCompositionLocalOf
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.serialization.json.JsonArray
import org.wikisubmission.android.features.quran.Bookmark
import org.wikisubmission.android.features.quran.BookmarkAccount
import org.wikisubmission.android.features.quran.Bookmarks
import org.wikisubmission.android.backend.Connection
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.Auth
import org.wikisubmission.android.backend.AuthException
import org.wikisubmission.android.backend.AuthUser
import org.wikisubmission.android.backend.Rest

/** The ways in, as the iOS app and the site offer them. */
enum class Provider(val id: String) {
  Apple("apple"),
  Google("google"),
}

/** The roles in rank order, lowest first, as `app_role` holds them and the iOS app's `Profile.Role`. */
enum class Role {
  Member,
  Contributor,
  Developer,
  Admin,
  Board;

  val title: String get() = name

  companion object {
    fun of(stored: String?): Role = entries.firstOrNull { it.name.equals(stored, ignoreCase = true) } ?: Member
  }
}

/** The account's row in `profiles`, the fields the app shows. */
data class Profile(
  val displayName: String?,
  val email: String?,
  val avatarUrl: String?,
  val avatarPath: String?,
  val role: Role,
  val createdAt: String?,
) {
  companion object {
    const val COLUMNS = "display_name,email,avatar_url,avatar_path,role,created_at"

    fun from(row: JsonObject): Profile {
      fun text(name: String) = row[name]?.let { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }?.takeIf { it.isNotEmpty() }
      return Profile(text("display_name"), text("email"), text("avatar_url"), text("avatar_path"), Role.of(text("role")), text("created_at"))
    }
  }
}

/** The site would not delete the account, in its own words. */
class AccountDeletionRefused(message: String) : IOException(message)

/**
 * Who is signed in, as the iOS app's `Session`: the account Auth holds and its profile, read when
 * the app starts with a session and at each sign-in; the name changed through `set_member`; sign
 * out on this phone; and deletion through the site, as the iOS app deletes. The bookmarks follow
 * the account (`Bookmarks`): made one with the phone's at a sign-in and at each launch, cleared at
 * a sign-out. The city and history are not synced on Android yet.
 */
class Account(
  private val auth: Auth,
  private val rest: Rest,
  private val supabaseUrl: String,
  private val siteUrl: String,
  private val words: (Int) -> String,
  private val scope: CoroutineScope,
  private val bookmarks: Bookmarks,
  connection: Connection? = null,
  private val http: OkHttpClient = OkHttpClient(),
) {
  /** Whether the last sync of what the account keeps fell short, so a returning connection tries again. */
  @Volatile private var missed = false
  val user: StateFlow<AuthUser?> = auth.session.map { it?.user }.stateIn(scope, SharingStarted.Eagerly, auth.session.value?.user)
  private val held = MutableStateFlow<Profile?>(null)
  val profile: StateFlow<Profile?> = held

  /** What went wrong at the last sign-in, said under the buttons until the next. */
  val error = MutableStateFlow<String?>(null)

  init {
    if (auth.session.value != null) {
      scope.launch {
        runCatching { auth.refreshUser() }
        loadProfile()
      }
      val on = BookmarksOnAccount().also(bookmarks::attach)
      scope.launch { missed = runCatching { bookmarks.sync(on) }.isFailure }
    }
  }

  init {
    connection?.let { watched -> scope.launch { watched.returned.collect { reconnected() } } }
  }

  /**
   * A connection back: as the iOS app's `reconnected`, the account is synced again when a sync
   * fell short or a change is waiting for it, and left alone otherwise.
   */
  suspend fun reconnected() {
    if (auth.session.value == null) return
    if (!missed && held.value != null && bookmarks.pending().isEmpty()) return
    if (held.value == null) loadProfile()
    missed = runCatching { bookmarks.sync(BookmarksOnAccount().also(bookmarks::attach)) }.isFailure
  }

  /** The provider's page through Auth, to open in the browser. */
  fun signInAddress(provider: Provider): String {
    error.value = null
    return auth.authorizeUrl(provider.id)
  }

  /** The browser's return: the session taken, then the profile read; a refusal said. */
  suspend fun complete(query: Map<String, String>) {
    try {
      if (auth.complete(query) != null) {
        val on = BookmarksOnAccount().also(bookmarks::attach)
        scope.launch { missed = runCatching { bookmarks.signedIn(on) }.isFailure }
        loadProfile()
      }
    } catch (refused: AuthException) {
      error.value = refused.message
    } catch (offline: IOException) {
      error.value = words(R.string.server_unreachable)
    }
  }

  /** The profile row, read as the account. A read that fails leaves what was there. */
  suspend fun loadProfile() {
    val id = auth.session.value?.user?.id ?: return
    val token = auth.accessToken() ?: return
    runCatching {
      rest.signed(token).rows("profiles", "select" to Profile.COLUMNS, "id" to "eq.$id", "limit" to "1").firstOrNull()?.jsonObject?.let(Profile::from)
    }.getOrNull()?.let { held.value = it }
  }

  /** The name as the site keeps it, through `set_member`'s patch, then the profile read again. */
  suspend fun setDisplayName(name: String) {
    val id = auth.session.value?.user?.id ?: return
    val token = auth.accessToken() ?: return
    rest.signed(token).perform(
      "set_member",
      buildJsonObject {
        put("p_target", id)
        put("p_patch", buildJsonObject { put("display_name", name) })
      },
    )
    loadProfile()
  }

  /** Signs out on this phone; the site and other devices stay signed in. */
  suspend fun signOut() {
    if (auth.session.value != null) bookmarks.clear()
    auth.signOut()
    held.value = null
  }

  /**
   * The bookmarks on the account signed in now. Each call carries the token of its moment, and
   * one signed in as someone else since writes nothing.
   */
  private inner class BookmarksOnAccount : BookmarkAccount {
    private val id = auth.session.value?.user?.id

    private suspend fun signed(): Rest {
      val token = auth.accessToken()
      if (token == null || id == null || auth.session.value?.user?.id != id) throw IOException("signed out")
      return rest.signed(token)
    }

    override suspend fun keep(bookmark: Bookmark) {
      signed().perform(
        "set_bookmark",
        buildJsonObject {
          put("p_kind", bookmark.kind.wire)
          put("p_ref", bookmark.ref)
          put("p_created_at", bookmark.createdAt)
          if (bookmark.note.isNotEmpty()) put("p_note", bookmark.note)
          if (bookmark.tags.isNotEmpty()) put("p_tags", JsonArray(bookmark.tags.map(::JsonPrimitive)))
        },
      )
    }

    override suspend fun remove(kind: Bookmark.Kind, ref: String) {
      signed().perform(
        "remove_bookmark",
        buildJsonObject {
          put("p_kind", kind.wire)
          put("p_ref", ref)
        },
      )
    }

    override suspend fun page(from: Int, size: Int): List<Bookmark> =
      signed()
        .rows(
          "bookmarks",
          "select" to "kind,ref,note,tags,created_at",
          "user_id" to "eq.$id",
          "order" to "created_at.desc,kind,ref",
          "offset" to "$from",
          "limit" to "$size",
        )
        .mapNotNull { Bookmark.fromRow(it.jsonObject) }
  }

  /**
   * Deletes the account through the site's `/api/account/delete`, as the iOS app does, then signs
   * out. Android has no Apple authorization code to send, so the site leaves an Apple link for the
   * person to remove in their Apple ID's settings.
   */
  suspend fun deleteAccount() {
    val token = auth.accessToken() ?: return
    val refusal =
      withContext(Dispatchers.IO) {
        val request =
          Request.Builder().url("${siteUrl.trimEnd('/')}/api/account/delete")
            .header("Authorization", "Bearer $token")
            .post("{}".toRequestBody("application/json".toMediaType()))
            .build()
        http.newCall(request).execute().use { response ->
          if (response.code == 200) null
          else runCatching { (kotlinx.serialization.json.Json.parseToJsonElement(response.body.string()).jsonObject["error"] as? JsonPrimitive)?.content }.getOrNull() ?: words(R.string.try_again_sentence)
        }
      }
    if (refusal != null) throw AccountDeletionRefused(refusal)
    signOut()
  }

  /** The picture's address: the one chosen, kept in `avatars`, else the provider's. */
  fun pictureUrl(profile: Profile?): String? =
    profile?.avatarPath?.let { "${supabaseUrl.trimEnd('/')}/storage/v1/object/public/avatars/$it" } ?: profile?.avatarUrl

}

val LocalAccount = staticCompositionLocalOf<Account> { error("No account provided") }
