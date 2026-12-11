package org.wikisubmission.android.features.account

import org.wikisubmission.android.features.communities.Community
import org.wikisubmission.android.backend.Vault
import kotlinx.serialization.json.Json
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
  /** A key of `Religion`, as given, or none yet. */
  val religion: String? = null,
  /** The physical community, a Submitter's alone. */
  val communityId: String? = null,
) {
  companion object {
    const val COLUMNS = "display_name,email,avatar_url,avatar_path,role,created_at,religion,community_id"

    fun from(row: JsonObject): Profile {
      fun text(name: String) = row[name]?.let { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }?.takeIf { it.isNotEmpty() }
      return Profile(
        text("display_name"),
        text("email"),
        text("avatar_url"),
        text("avatar_path"),
        Role.of(text("role")),
        text("created_at"),
        text("religion"),
        text("community_id"),
      )
    }

    /** The copy kept on the phone, `user`'s alone: the row as the server sent it, under its owner's id. */
    fun kept(user: String, row: JsonObject): String =
      buildJsonObject {
        put("user", user)
        put("row", row)
      }.toString()

    /** The kept copy's profile, when it is `user`'s; another's, or one that will not read, is none. */
    fun fromKept(user: String, text: String?): Profile? =
      runCatching {
        val kept = Json.parseToJsonElement(text ?: return null).jsonObject
        if (kept["user"]?.jsonPrimitive?.contentOrNull != user) return null
        from(kept.getValue("row").jsonObject)
      }.getOrNull()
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
  /** Where the profile's copy is kept, sealed as the session is, so the account shows with no connection. */
  private val vault: Vault? = null,
  connection: Connection? = null,
  private val http: OkHttpClient = OkHttpClient(),
) {
  /** Whether the last sync of what the account keeps fell short, so a returning connection tries again. */
  @Volatile private var missed = false
  val user: StateFlow<AuthUser?> = auth.session.map { it?.user }.stateIn(scope, SharingStarted.Eagerly, auth.session.value?.user)
  private val held = MutableStateFlow(auth.session.value?.user?.id?.let { Profile.fromKept(it, vault?.read(PROFILE)) })
  val profile: StateFlow<Profile?> = held

  /** Whether the profile shown was read from the server in this launch, not the copy alone. */
  @Volatile private var fresh = false

  /** What went wrong at the last sign-in, said under the buttons until the next. */
  val error = MutableStateFlow<String?>(null)

  /**
   * True from a sign-in made in the app, once its profile is in and has no religion, until the
   * person goes on from what the gate asks (`Gate`). As the iOS app's `arriving`, less its arrival
   * screen: an account that has given its religion goes straight back to where it was.
   */
  private val asking = MutableStateFlow(false)
  val arriving: StateFlow<Boolean> = asking

  fun finishArrival() {
    asking.value = false
  }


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
    if (!missed && fresh && bookmarks.pending().isEmpty()) return
    if (!fresh) loadProfile()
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
        // Asked only of a profile read and found without one: a read that failed asks nothing.
        if (fresh && held.value?.religion == null) asking.value = true
      }
    } catch (refused: AuthException) {
      error.value = refused.message
    } catch (offline: IOException) {
      error.value = words(R.string.server_unreachable)
    }
  }

  /** The profile row, read as the account and kept on the phone. A read that fails leaves what was there. */
  suspend fun loadProfile() {
    val id = auth.session.value?.user?.id ?: return
    val token = auth.accessToken() ?: return
    val row =
      runCatching {
        rest.signed(token).rows("profiles", "select" to Profile.COLUMNS, "id" to "eq.$id", "limit" to "1").firstOrNull()?.jsonObject
      }.getOrNull() ?: return
    // Signed out or in as someone else while the read was out: this row is no longer theirs to show.
    if (auth.session.value?.user?.id != id) return
    held.value = Profile.from(row)
    fresh = true
    withContext(Dispatchers.IO) { vault?.write(PROFILE, Profile.kept(id, row)) }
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

  /** The religion, given through `set_religion`. Leaving Submitter leaves a community, as the database does. */
  suspend fun setReligion(religion: Religion) {
    val token = auth.accessToken() ?: return
    rest.signed(token).perform("set_religion", buildJsonObject { put("p_religion", religion.wire) })
    loadProfile()
  }

  /** No religion given, which leaves a community too, as the database does. */
  suspend fun removeReligion() {
    val token = auth.accessToken() ?: return
    rest.signed(token).perform("remove_religion", buildJsonObject {})
    loadProfile()
  }

  /** The person's own community, or none, through `set_member` as the site's community row sets it. */
  suspend fun setCommunity(id: String?) {
    val me = auth.session.value?.user?.id ?: return
    val token = auth.accessToken() ?: return
    rest.signed(token).perform(
      "set_member",
      buildJsonObject {
        put("p_target", me)
        put("p_patch", buildJsonObject { put("community_id", id) })
      },
    )
    loadProfile()
  }

  /** The published communities, with the areas and vicinities a chooser groups and names them by. */
  suspend fun communities(): Community.Directory = Community.directory(rest)

  /** A community's name by its id, since the profile holds the id alone. */
  suspend fun communityName(id: String): String? =
    rest.rows("communities", "select" to "id,name,locality", "id" to "eq.$id", "limit" to "1").firstOrNull()?.jsonObject?.let { Community.from(it).city }

  /** Signs out on this phone; the site and other devices stay signed in. */
  suspend fun signOut() {
    if (auth.session.value != null) bookmarks.clear()
    auth.signOut()
    held.value = null
    fresh = false
    asking.value = false
    withContext(Dispatchers.IO) { vault?.write(PROFILE, null) }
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


  private companion object {
    /** The vault's name for the profile's copy. */
    const val PROFILE = "profile"
  }
}

/**
 * The name the greeting uses, as the iOS app's `firstName`: the profile's first word, else what
 * the provider sent. Never the email's own name, which a profile takes when a provider sent none
 * (Apple's private relay among them), since that is an address, not a name.
 */
fun firstName(profile: Profile?, user: AuthUser?): String? {
  val local = (profile?.email ?: user?.email)?.substringBefore('@')
  profile?.displayName?.takeIf { it != local }?.split(Regex("\\s+"))?.firstOrNull { it.isNotEmpty() }?.let { return it }
  for (key in listOf("given_name", "full_name", "name")) {
    val value = user?.userMetadata?.get(key)?.let { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }
    value?.split(Regex("\\s+"))?.firstOrNull { it.isNotEmpty() }?.let { return it }
  }
  return null
}

val LocalAccount = staticCompositionLocalOf<Account> { error("No account provided") }
