package org.wikisubmission.android.features.account

import kotlinx.serialization.json.booleanOrNull
import org.wikisubmission.android.features.history.Visit
import org.wikisubmission.android.features.history.SearchEntry
import org.wikisubmission.android.features.history.HistoryAccount
import org.wikisubmission.android.features.history.History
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
import org.wikisubmission.android.features.music.FavoriteAccount
import org.wikisubmission.android.features.music.Favorites
import org.wikisubmission.android.backend.Connection
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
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
import org.wikisubmission.android.features.practices.City
import org.wikisubmission.android.features.practices.Follower
import org.wikisubmission.android.features.practices.PracticePlace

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
  /** What a made picture was made from, so the editor reopens on it; none for a photo or none chosen. */
  val avatarStyle: AvatarStyle? = null,
) {
  companion object {
    const val COLUMNS = "display_name,email,avatar_url,avatar_path,role,created_at,religion,community_id,avatar_style"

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
        (row["avatar_style"] as? JsonObject)?.let(AvatarStyle::from),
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
 * a sign-out, and so does history (`History`).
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
  /** The city on the phone, and what follows the phone's location, synced with `practice_places`. */
  private val city: City? = null,
  private val follower: Follower? = null,
  /** History, the account's while signed in (`History`). */
  private val history: History? = null,
  /** The music favorites, the account's while signed in (`Favorites`). */
  private val favorites: Favorites? = null,
  /** This build's version, reported to the account (`Auth.reportApp`); none in tests. */
  private val appVersion: String? = null,
) {
  /** Whether the last sync of what the account keeps fell short, so a returning connection tries again. */
  @Volatile private var missed = false
  val user: StateFlow<AuthUser?> = auth.session.map { it?.user }.stateIn(scope, SharingStarted.Eagerly, auth.session.value?.user)

  /** The token a request to our own services carries, renewed first where it is about to run out; null for a guest. */
  suspend fun accessToken(): String? = auth.accessToken()

  /** The tables as the account signed in now reads and writes them; null for a guest. */
  suspend fun signedTables(): Rest? = auth.accessToken()?.let(rest::signed)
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
        reportApp()
      }
      val on = BookmarksOnAccount().also(bookmarks::attach)
      scope.launch { missed = runCatching { bookmarks.sync(on) }.isFailure }
      history?.let { kept -> scope.launch { kept.signedIn(HistoryOnAccount()) } }
      favorites?.let { kept -> scope.launch { if (runCatching { kept.sync(FavoritesOnAccount().also(kept::attach)) }.isFailure) missed = true } }
      scope.launch { if (runCatching { syncPlace(signingIn = false) }.isFailure) missed = true }
      scope.launch { if (runCatching { syncMidpoint() }.isFailure) missed = true }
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
    // What history could not send waits on the phone and goes with the next refresh.
    history?.let { kept -> scope.launch { kept.refresh() } }
    if (!missed && fresh && bookmarks.pending().isEmpty() && favorites?.pending().isNullOrEmpty() && city?.pending != true && city?.midpointPending != true) return
    if (!fresh) loadProfile()
    missed = runCatching { bookmarks.sync(BookmarksOnAccount().also(bookmarks::attach)) }.isFailure
    favorites?.let { kept -> if (runCatching { kept.sync(FavoritesOnAccount().also(kept::attach)) }.isFailure) missed = true }
    if (runCatching { syncPlace(signingIn = false) }.isFailure) missed = true
    if (runCatching { syncMidpoint() }.isFailure) missed = true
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
        history?.let { kept -> scope.launch { kept.signedIn(HistoryOnAccount()) } }
        favorites?.let { kept -> scope.launch { if (runCatching { kept.signedIn(FavoritesOnAccount()) }.isFailure) missed = true } }
        // A guest's city has nowhere to wait on Android; from here the account's holds, as on the site.
        city?.pending = false
        city?.midpointPending = false
        scope.launch { if (runCatching { syncPlace(signingIn = true) }.isFailure) missed = true }
        scope.launch { if (runCatching { syncMidpoint() }.isFailure) missed = true }
        loadProfile()
        scope.launch { reportApp() }
        // Asked only of a profile read and found without one: a read that failed asks nothing.
        if (fresh && held.value?.religion == null) asking.value = true
      }
    } catch (refused: AuthException) {
      error.value = refused.message
    } catch (offline: IOException) {
      error.value = words(R.string.server_unreachable)
    }
  }

  private suspend fun reportApp() {
    appVersion?.let { version -> runCatching { auth.reportApp(version) } }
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

  /**
   * The one way a city is kept, or with nil forgotten, as the iOS app's `keepPlace`: on the phone
   * at once, then on the account, marked as waiting until it is there. `follows` says whether it
   * came from where the phone is; nil leaves that as it stands.
   */
  fun keepPlace(place: PracticePlace?, follows: Boolean? = null) {
    val city = city ?: return
    city.keep(place, follows)
    city.pending = true
    scope.launch { sendPlace() }
  }

  /**
   * The afternoon's method, as the iOS app's `setMidpoint`: kept on the phone at once, then as the
   * account's `practice.midpoint` preference, waiting until it is there.
   */
  fun setMidpoint(on: Boolean) {
    val city = city ?: return
    city.keepMidpoint(on)
    city.midpointPending = true
    scope.launch { sendMidpoint() }
  }

  private suspend fun sendMidpoint() {
    val city = city ?: return
    if (!city.midpointPending) return
    val token = auth.accessToken() ?: return
    val on = city.midpoint.value
    runCatching { rest.signed(token).perform("set_preference", buildJsonObject { put("p_key", MIDPOINT); put("p_value", on) }) }.onFailure { return }
    if (city.midpoint.value == on) city.midpointPending = false
  }

  /**
   * The account's afternoon method brought down, as the iOS app's `readAccount` does with the
   * notifications' preferences; no row is the standard method. A change still waiting goes up instead.
   */
  private suspend fun syncMidpoint() {
    val city = city ?: return
    if (city.midpointPending) return sendMidpoint()
    val id = auth.session.value?.user?.id ?: return
    val token = auth.accessToken() ?: return
    val row = rest.signed(token).rows("preferences", "select" to "value", "user_id" to "eq.$id", "key" to "eq.$MIDPOINT", "limit" to "1").firstOrNull()?.jsonObject
    val on = (row?.get("value") as? JsonPrimitive)?.booleanOrNull ?: false
    if (!city.midpointPending && auth.session.value?.user?.id == id) city.keepMidpoint(on)
  }

  /** A look at where the phone is, which moved the city: the account is told. */
  suspend fun followPlace(now: Boolean = false) {
    if (follower?.refresh(now) == true) {
      city?.pending = true
      sendPlace()
    }
  }

  /**
   * Sends the phone's city, or its removal, while one waits, through `set_practice_place` or
   * `remove_practice_place` as the site's Remove does. The mark is cleared only once the account
   * has what the phone now holds, so a failure is sent again when a connection returns.
   */
  private suspend fun sendPlace() {
    val city = city ?: return
    if (!city.pending) return
    val token = auth.accessToken() ?: return
    val place = city.place.value
    runCatching {
      if (place != null) {
        rest.signed(token).perform(
          "set_practice_place",
          buildJsonObject {
            put("p_label", place.label)
            put("p_latitude", place.latitude)
            put("p_longitude", place.longitude)
            put("p_time_zone", place.timeZone)
          },
        )
      } else {
        rest.signed(token).perform("remove_practice_place", buildJsonObject {})
      }
    }.onFailure { return }
    // A city changed again while this one was on its way still waits.
    if (city.place.value == place) city.pending = false
  }

  /**
   * The account's city and the phone's brought together, as the iOS app's `syncPlace`: the
   * account's holds, unless the city follows the phone, whose latest place then goes up; the
   * phone's goes up too when the account has none, and a change the account has not had yet holds
   * over its row, which is the older. At a sign-in a city that follows the phone is looked at again
   * first. Throws where the account could not be read.
   */
  private suspend fun syncPlace(signingIn: Boolean) {
    val city = city ?: return
    if (city.pending) return sendPlace()
    val id = auth.session.value?.user?.id ?: return
    val token = auth.accessToken() ?: return
    val row =
      rest.signed(token).rows("practice_places", "select" to "label,latitude,longitude,time_zone", "user_id" to "eq.$id", "limit" to "1")
        .firstOrNull()?.jsonObject?.let { runCatching { Json.decodeFromJsonElement(PracticePlace.serializer(), it) }.getOrNull() }
    val local = city.place.value
    val looked = if (signingIn) follower?.look() else null
    when {
      looked != null -> if (!looked.sameAs(row)) changed()
      city.follows.value && local != null -> if (!local.sameAs(row)) changed()
      row != null -> if (!city.pending && auth.session.value?.user?.id == id) city.keep(row)
      local != null -> changed()
    }
  }

  private suspend fun changed() {
    city?.pending = true
    sendPlace()
  }

  /** Signs out on this phone; the site and other devices stay signed in. */
  suspend fun signOut() {
    if (auth.session.value != null) {
      bookmarks.clear()
      favorites?.clear()
    }
    history?.signedOut()
    auth.signOut()
    held.value = null
    fresh = false
    asking.value = false
    // A change still waiting was the account's; the phone keeps its city.
    city?.pending = false
    city?.midpointPending = false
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

    // An edit is sent as it is (`set_bookmark`); an add, a guest's at a sign-in among them, is joined
    // to what the account holds (`import_bookmark`), never replacing a note written elsewhere.
    override suspend fun keep(bookmark: Bookmark, exact: Boolean) {
      signed().perform(
        if (exact) "set_bookmark" else "import_bookmark",
        buildJsonObject {
          put("p_kind", bookmark.kind.wire)
          put("p_ref", bookmark.ref)
          put("p_created_at", bookmark.createdAt)
          if (exact || bookmark.note.isNotEmpty()) put("p_note", bookmark.note)
          if (exact || bookmark.tags.isNotEmpty()) put("p_tags", JsonArray(bookmark.tags.map(::JsonPrimitive)))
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

  /** The favorites on the account signed in now, as the iOS app writes them. */
  private inner class FavoritesOnAccount : FavoriteAccount {
    private val id = auth.session.value?.user?.id

    private suspend fun signed(): Rest {
      val token = auth.accessToken()
      if (token == null || id == null || auth.session.value?.user?.id != id) throw IOException("signed out")
      return rest.signed(token)
    }

    override suspend fun set(track: String, on: Boolean) {
      signed().perform(
        "set_music_favorite",
        buildJsonObject {
          put("p_track", track)
          put("p_on", on)
        },
      )
    }

    override suspend fun tracks(): List<String> = buildList {
      var offset = 0
      while (true) {
        val page = signed().rows(
          "music_favorites",
          "select" to "track_id",
          "user_id" to "eq.$id",
          "order" to "created_at.desc,track_id",
          "offset" to "$offset",
          "limit" to "1000",
        )
        page.mapNotNullTo(this) { it.jsonObject["track_id"]?.jsonPrimitive?.contentOrNull }
        if (page.size < 1000) break
        offset += page.size
      }
    }
  }

  /** Read the current account setting even when the initial history sync is still running. */
  suspend fun pausedForActivity(userId: String?): Boolean? {
    val kept = history ?: return null
    if (auth.session.value?.user?.id != userId) return null
    if (userId == null) return if (kept.isGuest) kept.paused.value else null
    val setting = HistoryOnAccount().paused()
    if (auth.session.value?.user?.id != userId || kept.paused.value) return null
    return setting
  }

  /**
   * History on the account signed in now, as the iOS app reads and writes it: the history
   * functions, and the account's rows of `reading_history`, `search_history` and its pause in
   * `preferences`. Each call carries the token of its moment.
   */
  private inner class HistoryOnAccount : HistoryAccount {
    private val id = auth.session.value?.user?.id
    override val user: String = id.orEmpty()

    private suspend fun signed(): Rest {
      val token = auth.accessToken()
      if (token == null || id == null || auth.session.value?.user?.id != id) throw IOException("signed out")
      return rest.signed(token)
    }

    override suspend fun call(function: String, arguments: JsonObject) = signed().perform(function, arguments)

    override suspend fun visits(): List<Visit>? =
      runCatching {
        signed().rows(
          "reading_history",
          "select" to "id,kind,ref,started_at,last_at,seconds,progress,reached,began,listened",
          "user_id" to "eq.$id",
          "order" to "last_at.desc",
          "limit" to "1000",
        ).mapNotNull(Visit::from)
      }.getOrNull()

    override suspend fun searches(): List<SearchEntry>? =
      runCatching {
        signed().rows(
          "search_history",
          "select" to "id,query,scope,searched_at,opened",
          "user_id" to "eq.$id",
          "order" to "searched_at.desc",
          "limit" to "500",
        ).mapNotNull(SearchEntry::from)
      }.getOrNull()

    override suspend fun paused(): Boolean? =
      runCatching {
        val rows = signed().rows("preferences", "select" to "value", "user_id" to "eq.$id", "key" to "eq.history.paused")
        (rows.firstOrNull()?.jsonObject?.get("value") as? JsonPrimitive)?.booleanOrNull ?: false
      }.getOrNull()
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

  /**
   * A picture chosen: the file put in `avatars` under the account's own folder at a new path, then
   * `set_avatar` points the profile at it (with what a made picture was made from) and answers the
   * file it replaced, which goes. A file the profile never took goes at once, rather than wait for
   * a sweep. As the iOS app's `setAvatar`.
   */
  suspend fun setAvatar(bytes: ByteArray, kind: AvatarFile, style: AvatarStyle?) {
    val id = auth.session.value?.user?.id ?: return
    val signed = signedTables() ?: throw IOException("signed out")
    val path = "${id.lowercase()}/${java.util.UUID.randomUUID().toString().lowercase()}.${kind.ext}"
    signed.upload(AVATARS, path, bytes, kind.contentType)
    val arguments = buildJsonObject {
      put("p_path", path)
      if (style == null) put("p_style", JsonNull) else put("p_style", style.json())
    }
    val previous =
      try {
        previousPath(signed.rpc("set_avatar", arguments))
      } catch (refused: IOException) {
        runCatching { signed.remove(AVATARS, listOf(path)) }
        throw refused
      }
    if (previous != null && previous != path) runCatching { signed.remove(AVATARS, listOf(previous)) }
    loadProfile()
  }

  /** Back to the provider's picture or the monogram, through `clear_avatar`, and the chosen file goes. */
  suspend fun clearAvatar() {
    val signed = signedTables() ?: throw IOException("signed out")
    previousPath(signed.rpc("clear_avatar", JsonObject(emptyMap())))?.let { runCatching { signed.remove(AVATARS, listOf(it)) } }
    loadProfile()
  }

  /** The path an avatar call answers, or none; the profile has changed by then, so anything else reads as none. */
  private fun previousPath(answer: JsonElement): String? = (answer as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotEmpty() }

  /** The picture's address: the one chosen, kept in `avatars`, else the provider's. */
  fun pictureUrl(profile: Profile?): String? =
    profile?.avatarPath?.let { "${supabaseUrl.trimEnd('/')}/storage/v1/object/public/avatars/$it" } ?: profile?.avatarUrl


  private companion object {
    /** The bucket pictures are kept in. */
    const val AVATARS = "avatars"
    /** The vault's name for the profile's copy. */
    const val PROFILE = "profile"
    /** The afternoon's method among an account's preferences (`MIDPOINT_PREFERENCE`). */
    const val MIDPOINT = "practice.midpoint"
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
