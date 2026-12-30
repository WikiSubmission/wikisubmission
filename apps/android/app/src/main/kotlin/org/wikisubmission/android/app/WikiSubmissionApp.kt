package org.wikisubmission.android.app

import kotlinx.coroutines.flow.drop
import org.wikisubmission.android.features.topics.TopicReads
import android.app.Activity
import android.app.Application
import android.os.Bundle
import java.io.File
import org.wikisubmission.android.BuildConfig
import org.wikisubmission.android.R
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import org.wikisubmission.android.features.assistant.AIConsent
import org.wikisubmission.android.features.assistant.AssistantClient
import org.wikisubmission.android.features.assistant.ChatPreferences
import org.wikisubmission.android.features.assistant.ChatQuestions
import org.wikisubmission.android.features.assistant.Chats
import org.wikisubmission.android.features.history.History
import org.wikisubmission.android.features.history.VisitTracker
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.backend.Rest
import org.wikisubmission.android.features.quran.Bookmarks
import org.wikisubmission.android.features.quran.ReaderSettings
import org.wikisubmission.android.features.quran.RecentReads
import org.wikisubmission.android.features.quran.SuraOrdering
import org.wikisubmission.android.features.quran.Catalog
import org.wikisubmission.android.features.quran.DocumentReads
import org.wikisubmission.android.features.daily.DailyReads
import org.wikisubmission.android.features.quran.DayVerses
import org.wikisubmission.android.features.quran.TableQuran
import org.wikisubmission.android.features.quran.QuranSource
import org.wikisubmission.android.features.quran.Recitation
import org.wikisubmission.android.features.player.Player
import org.wikisubmission.android.features.account.Account
import org.wikisubmission.android.backend.Auth
import org.wikisubmission.android.backend.KeystoreVault
import org.wikisubmission.android.backend.Connection
import org.wikisubmission.android.offline.ContentStore
import org.wikisubmission.android.offline.PackedTables
import org.wikisubmission.android.offline.Packs
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.wikisubmission.android.features.onboarding.Onboarding
import org.wikisubmission.android.features.practices.City
import org.wikisubmission.android.features.practices.Follower
import org.wikisubmission.android.features.practices.Places
import org.wikisubmission.android.features.practices.Zones
import org.wikisubmission.android.features.music.Favorites
import org.wikisubmission.android.features.music.MusicCatalog

/** The app's one of each thing every screen shares, made as the process starts. */
class WikiSubmissionApp : Application() {
  lateinit var quran: QuranSource
    private set

  lateinit var catalog: Catalog
    private set

  lateinit var bookmarks: Bookmarks
  lateinit var onboarding: Onboarding
    private set

  lateinit var recent: RecentReads
  lateinit var ordering: SuraOrdering
    private set

  lateinit var days: DayVerses
  lateinit var daily: DailyReads
  lateinit var topics: TopicReads
  lateinit var topicLayouts: TileLayouts
    private set

  /** How Communities shows its places: cards, or rows. */
  lateinit var communityLayouts: TileLayouts
    private set

  /** The Library's reads. */
  lateinit var library: org.wikisubmission.android.features.library.LibraryReads

  /** The communities' reads. */
  lateinit var communities: org.wikisubmission.android.features.communities.CommunityReads
    private set

  lateinit var settings: ReaderSettings
    private set

  lateinit var history: History
    private set

  lateinit var visits: VisitTracker
    private set

  lateinit var player: Player
    private set

  lateinit var recitation: Recitation
    private set

  lateinit var account: Account

  /** This phone as a device the notify worker sends to, and the person's choices. */
  lateinit var notifications: org.wikisubmission.android.features.notifications.Notifications
    private set

  /** Whether SubmissionAI may be used on this phone. */
  lateinit var aiConsent: AIConsent

  /** Permissions and the edits they allow: asking, withdrawing, leaving, and the site's edits. */
  lateinit var contribute: org.wikisubmission.android.features.account.Contribute
    private set

  /** The notices this reader sees, read while the app is in front. */
  lateinit var notices: org.wikisubmission.android.features.notices.NoticesStore
    private set

  /** What each version of the app brought, for Notices and the bell's dot. */
  lateinit var whatsNew: org.wikisubmission.android.features.notices.WhatsNewStore
    private set

  /** The reading of notices each minute while the app is in front. */
  private var following: kotlinx.coroutines.Job? = null

  /** The conversation with SubmissionAI, kept apart from the screen that shows it. */
  lateinit var chats: Chats

  /** The questions the chat opens on. */
  lateinit var chatQuestions: ChatQuestions

  /** The account's kept conversations with SubmissionAI. */
  lateinit var conversations: org.wikisubmission.android.features.assistant.Conversations

  /** The day's allowance of SubmissionAI, for the chat's bar and the Usage sheet. */
  lateinit var allowance: org.wikisubmission.android.features.assistant.AllowanceStore

  /** What a question may draw on: Everything or a Library section. */
  lateinit var scopes: org.wikisubmission.android.features.assistant.Scopes
    private set

  lateinit var music: MusicCatalog
    private set

  lateinit var favorites: Favorites
    private set

  val connection = Connection()

  lateinit var city: City
    private set

  lateinit var places: Places
    private set

  /** The time zones, read from the app's assets once, when a place is first given its clock. */
  private val zones = kotlinx.coroutines.sync.Mutex()
  private var zonesRead: Zones? = null

  private suspend fun zones(): Zones =
    zones.withLock { zonesRead ?: withContext(Dispatchers.IO) { assets.open("zones.bin").use(Zones::read) }.also { zonesRead = it } }

  lateinit var packs: Packs
    private set

  /** The app's own work that outlives a screen: a sign-in's return, a reset's sign-out. */
  val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

  /**
   * A check of the packs as the reader turns to what one carries (a screen that shows it opens),
   * whatever the interval, as the iOS app's `Packs.engaged`: the person looking is the one an
   * edit should reach, and the interval then counts from this check.
   */
  fun packsEngaged() {
    scope.launch { packs.refresh(now = true) }
  }

  /**
   * Back to a fresh install's, as the iOS app's Reset: the account signs out, what plays stops, the reader's
   * settings, the suras read lately and the phone's history go, and the welcome stands again. A guest's bookmarks stay, as on iOS; an
   * account's leave with the sign-out.
   */
  fun reset() {
    player.stop()
    // SubmissionAI's choice is asked again, as the iOS app's Reset clears it.
    aiConsent.reset()
    chats.reset(getString(R.string.chat_stopped))
    allowance.reset()
    settings.reset()
    recent.reset()
    ordering.reset()
    topicLayouts.reset()
    communityLayouts.reset()
    history.signedOut()
    city.reset()
    notifications.reset()
    notices.reset()
    // The welcome only once the account has gone, so the gate never reads the one signed out.
    scope.launch {
      account.signOut()
      onboarding.reset()
    }
  }

  /** Activities started and not stopped: none means the app is out of sight. */
  private var started = 0

  /** The notices were not read while the app was out of sight, so the first screen reads them. */
  private var noticesWaiting = false

  override fun onCreate() {
    super.onCreate()
    val rest = Rest(AppConfig.supabaseUrl, AppConfig.supabaseAnonKey)
    val content = ContentStore.at(this)
    packs = Packs(content, AppConfig.siteUrl, metered = { connection.metered })
    // The network as whoever is signed in reads it, as the iOS app's client does, so a member is
    // given the Library's private sources; the people to reach and what else the public alone
    // reads keep to `rest`.
    val member = org.wikisubmission.android.backend.AccountTables(rest) { if (this::account.isInitialized) account.signedTables() else null }
    val tables = PackedTables(content, packs, member) { this::account.isInitialized && account.user.value != null }
    // The last answers of the reads no pack carries, beside the packs' own store.
    val kept =
      org.wikisubmission.android.offline.Kept(
        File(noBackupFilesDir, "kept"),
        online = { connection.online.value },
        owner = { if (this::account.isInitialized) account.user.value?.id else null },
      )
    scope.launch { kept.prune() }
    quran = TableQuran(tables, kept)
    days = DayVerses(rest, kept)
    daily = DailyReads(rest)
    topics = TopicReads(tables, kept)
    library = org.wikisubmission.android.features.library.LibraryReads(tables, kept) { rest.naming(it) }
    catalog = Catalog(quran, DocumentReads(tables, kept), onReciters = { settings.takeDefault(it) })
    val store = LocalStore(File(filesDir, "local.json"))
    bookmarks = Bookmarks(store, scope)
    music = MusicCatalog(rest, AppConfig.supabaseUrl, File(cacheDir, "music.json")) { rest.naming(it) }
    favorites = Favorites(store, scope)
    recent = RecentReads(store)
    ordering = SuraOrdering(store)
    topicLayouts = TileLayouts(store, "topics_view")
    communityLayouts = TileLayouts(store, "communities_view")
    settings = ReaderSettings(store)
    // History in a file of its own, written as a visit grows, which would otherwise rewrite the
    // rest of what the phone keeps each time. The searches Search kept before it are taken in once.
    history =
      History(LocalStore(File(filesDir, "history.json")), scope, recents = {
        val kept = (store.record(RECENT_SEARCHES) as? JsonArray).orEmpty().mapNotNull { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }
        store.forget(RECENT_SEARCHES)
        kept
      }, onForgetReading = { recent.reset() })
    visits = VisitTracker(history, scope)
    city = City(store)
    // The Prayer times widget follows the city and the afternoon's method as they change.
    scope.launch {
      kotlinx.coroutines.flow.combine(city.place, city.midpoint) { place, midpoint -> place to midpoint }
        .drop(1)
        .collect { runCatching { org.wikisubmission.android.features.practices.PrayerWidget.refresh(this@WikiSubmissionApp) } }
    }
    onboarding = Onboarding(store)
    places = Places(this, ::zones)
    communities = org.wikisubmission.android.features.communities.CommunityReads(rest, org.wikisubmission.android.offline.PackedCommunities(content, packs)) { lat, lon -> places.zone(lat, lon) }
    player = Player(this)
    player.inFront = { started > 0 }
    recitation = Recitation(this, player, catalog, settings)
    val vault = KeystoreVault(File(noBackupFilesDir, "vault"))
    val auth = Auth(AppConfig.supabaseUrl, AppConfig.supabaseAnonKey, vault)
    connection.start(this)
    // The packs on each coming to the front, and at once when a connection returns while the app
    // is in sight, as the iOS app checks them; a newer Quran has the names and voices read again.
    // Not at launch: a process started for the widget or a push alone has no screen to bring
    // them to, and the first screen's coming to the front checks them.
    val activityCount = AppActivity(store)
    fun countActivity(kind: AppActivity.Kind) {
      if (!connection.online.value || (kind != AppActivity.Kind.OPEN && history.paused.value)) return
      val userId = auth.session.value?.user?.id
      scope.launch {
        activityCount.report(rest, kind, userId != null) { account.pausedForActivity(userId) }
      }
    }
    history.onActivity = ::countActivity
    player.onListening = { countActivity(AppActivity.Kind.LISTENING) }
    scope.launch {
      connection.returned.collect {
        if (started > 0) {
          countActivity(AppActivity.Kind.OPEN)
          packs.refresh(now = true)
        }
      }
    }
    scope.launch {
      packs.changed.collect {
        if (it == "quran") catalog.refresh()
        if (it == "library" || it == "library-text") library.changed()
      }
    }
    aiConsent = AIConsent(store)
    chatQuestions = ChatQuestions(rest, store)
    account = Account(auth, rest, AppConfig.supabaseUrl, AppConfig.siteUrl, words = ::getString, scope = scope, bookmarks = bookmarks, vault = vault, connection = connection, city = city, follower = Follower(city, places), history = history, favorites = favorites, appVersion = BuildConfig.VERSION_NAME)
    notifications = org.wikisubmission.android.features.notifications.Notifications(this, store, vault, rest, account, city, scope)
    notifications.start()
    val assistant = AssistantClient(AppConfig.aiUrl, AppConfig.supabaseAnonKey, aiConsent, token = { account.accessToken() }, translation = { settings.choices.value.primary })
    conversations = org.wikisubmission.android.features.assistant.Conversations({ account.signedTables() }, AppConfig.siteUrl)
    chats = Chats(assistant, scope, ChatPreferences(store), conversations)
    allowance = org.wikisubmission.android.features.assistant.AllowanceStore(assistant, { account.signedTables() })
    scopes = org.wikisubmission.android.features.assistant.Scopes(library, getString(R.string.everything))
    contribute =
      org.wikisubmission.android.features.account.Contribute(
        account,
        AppConfig.siteUrl,
        org.wikisubmission.android.features.account.Contribute.Words(
          signIn = getString(R.string.contribute_sign_in),
          already = getString(R.string.contribute_already),
          notOpen = getString(R.string.contribute_not_open),
          tooMany = getString(R.string.contribute_too_many),
          tooManyToday = getString(R.string.contribute_too_many_today),
          noScope = getString(R.string.contribute_no_scope),
          noRequest = getString(R.string.contribute_no_request),
          noGrant = getString(R.string.contribute_no_grant),
          notRequested = getString(R.string.not_requested),
          tryAgain = getString(R.string.try_again_sentence),
          notSaved = getString(R.string.not_saved_short),
          siteNotReady = getString(R.string.contribute_site_not_ready),
          suggestSignIn = getString(R.string.contribute_suggest_sign_in),
          sayWhat = getString(R.string.contribute_say_what),
          tooManySuggestions = getString(R.string.contribute_too_many_suggestions),
          gone = getString(R.string.contribute_gone),
          notSent = getString(R.string.not_sent),
        ),
      )
    notices = org.wikisubmission.android.features.notices.NoticesStore(store, rest, { account.signedTables() }, BuildConfig.VERSION_NAME)
    whatsNew = org.wikisubmission.android.features.notices.WhatsNewStore(store, rest, { account.signedTables() }, BuildConfig.VERSION_NAME, onboarding.done.value)
    // Read again as who is signed in changes: a notice may be for members, a role or one person.
    // Out of sight (the widget's process, a push's), they wait for the first screen.
    scope.launch {
      var launched = false
      account.user.map { it?.id }.distinctUntilChanged().collect {
        // What the last account read is its own: its copies go, and the Library reads again.
        // Not at launch, when nothing has yet been read as anyone else.
        kept.keepOnly(it)
        if (launched) {
          library.readerChanged()
          topics.readerChanged()
        }
        launched = true
        if (started > 0) {
          notices.load()
          whatsNew.load()
        } else {
          noticesWaiting = true
        }
      }
    }
    registerActivityLifecycleCallbacks(
      object : ActivityLifecycleCallbacks {
        override fun onActivityStarted(activity: Activity) {
          if (started++ == 0) {
            countActivity(AppActivity.Kind.OPEN)
            visits.scene(active = true)
            scope.launch { packs.refresh() }
            if (noticesWaiting) {
              noticesWaiting = false
              scope.launch {
                notices.load()
                whatsNew.load()
              }
            }
            // A city that follows the phone is looked at again as the app comes to the front.
            scope.launch { account.followPlace() }
            notifications.refreshStatus()
            following = scope.launch { notices.follow() }
          }
        }

        override fun onActivityStopped(activity: Activity) {
          // Leaving the front keeps every visit as it stands.
          if (--started == 0) {
            visits.scene(active = false)
            following?.cancel()
          }
        }

        override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit

        override fun onActivityResumed(activity: Activity) = Unit

        override fun onActivityPaused(activity: Activity) = Unit

        override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit

        override fun onActivityDestroyed(activity: Activity) = Unit
      },
    )
  }
}

/** Where Search kept its recent searches before History, read once into it. */
private const val RECENT_SEARCHES = "recent_searches"
