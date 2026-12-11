package org.wikisubmission.android.app

import android.app.Activity
import android.app.Application
import android.os.Bundle
import java.io.File
import org.wikisubmission.android.features.search.RecentSearches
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
    private set

  lateinit var settings: ReaderSettings
    private set

  lateinit var searches: RecentSearches
    private set

  lateinit var player: Player
    private set

  lateinit var recitation: Recitation
    private set

  lateinit var account: Account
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
   * Back to a fresh install's, as the iOS app's Reset: the account signs out, what plays stops, and the reader's
   * settings, the suras read lately and the searches go. A guest's bookmarks stay, as on iOS; an
   * account's leave with the sign-out.
   */
  fun reset() {
    scope.launch { account.signOut() }
    player.stop()
    settings.reset()
    recent.reset()
    ordering.reset()
    searches.reset()
    city.reset()
  }

  /** Activities started and not stopped: none means the app is out of sight. */
  private var started = 0

  override fun onCreate() {
    super.onCreate()
    val rest = Rest(AppConfig.supabaseUrl, AppConfig.supabaseAnonKey)
    val content = ContentStore.at(this)
    packs = Packs(content, AppConfig.siteUrl)
    val tables = PackedTables(content, packs, rest)
    quran = TableQuran(tables)
    days = DayVerses(rest)
    daily = DailyReads(rest)
    catalog = Catalog(quran, DocumentReads(tables))
    val store = LocalStore(File(filesDir, "local.json"))
    bookmarks = Bookmarks(store, scope)
    recent = RecentReads(store)
    ordering = SuraOrdering(store)
    settings = ReaderSettings(store)
    searches = RecentSearches(store)
    city = City(store)
    onboarding = Onboarding(store)
    places = Places(this, ::zones)
    player = Player(this)
    player.inFront = { started > 0 }
    recitation = Recitation(this, player, catalog, settings)
    val vault = KeystoreVault(File(noBackupFilesDir, "vault"))
    val auth = Auth(AppConfig.supabaseUrl, AppConfig.supabaseAnonKey, vault)
    connection.start(this)
    // The packs at launch, on each coming to the front, and at once when a connection returns,
    // as the iOS app checks them; a newer Quran has the names and voices read again.
    scope.launch { packs.refresh() }
    scope.launch { connection.returned.collect { packs.refresh(now = true) } }
    scope.launch { packs.changed.collect { if (it == "quran") catalog.refresh() } }
    account = Account(auth, rest, AppConfig.supabaseUrl, AppConfig.siteUrl, words = ::getString, scope = scope, bookmarks = bookmarks, vault = vault, connection = connection, city = city, follower = Follower(city, places))
    registerActivityLifecycleCallbacks(
      object : ActivityLifecycleCallbacks {
        override fun onActivityStarted(activity: Activity) {
          if (started++ == 0) {
            scope.launch { packs.refresh() }
            // A city that follows the phone is looked at again as the app comes to the front.
            scope.launch { account.followPlace() }
          }
        }

        override fun onActivityStopped(activity: Activity) {
          started--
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
