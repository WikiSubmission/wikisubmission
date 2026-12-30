package org.wikisubmission.android.app

import androidx.navigation.NavGraphBuilder
import androidx.compose.runtime.staticCompositionLocalOf
import org.wikisubmission.android.features.library.WorkPageScreen
import org.wikisubmission.android.features.communities.CommunitiesHome
import org.wikisubmission.android.features.communities.CommunityPage
import org.wikisubmission.android.features.communities.LocalCommunityKinds
import org.wikisubmission.android.features.communities.OnlineGroupScreen
import org.wikisubmission.android.features.communities.VicinityPage
import org.wikisubmission.android.features.communities.rememberIsVicinity
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.android.features.quran.VerseSheet
import org.wikisubmission.android.features.library.WorkScreen
import org.wikisubmission.android.features.library.LibrarySectionScreen
import org.wikisubmission.android.features.library.LibraryHome
import org.wikisubmission.android.features.explore.ExploreWays
import org.wikisubmission.android.features.explore.ExploreHome
import org.wikisubmission.android.features.quran.ReciterSheet
import org.wikisubmission.android.features.quran.RecordedSheet
import org.wikisubmission.android.features.quran.LocalQuran
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.slideInVertically
import org.wikisubmission.android.features.topics.TopicsScreen
import org.wikisubmission.android.features.topics.TopicScreen
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.ui.platform.LocalContext
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.features.settings.open
import org.wikisubmission.android.features.history.HistoryScreen
import org.wikisubmission.android.features.history.LocalVisits
import org.wikisubmission.android.features.history.Visit
import org.wikisubmission.android.features.history.countsReading
import org.wikisubmission.android.features.history.route
import org.wikisubmission.android.features.history.sitePath
import org.wikisubmission.android.features.history.verses
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.AnimatedContentTransitionScope.SlideDirection
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.runtime.derivedStateOf
import androidx.navigation.NavHostController
import org.wikisubmission.android.design.motionReduced
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import org.wikisubmission.android.features.onboarding.Gate
import org.wikisubmission.android.features.practices.FastingScreen
import org.wikisubmission.android.features.practices.LocalCity
import org.wikisubmission.android.features.practices.PracticesHome
import org.wikisubmission.android.features.practices.PracticesWays
import org.wikisubmission.android.features.practices.QiblaScreen
import org.wikisubmission.android.features.practices.LocalPlaces
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.navigation.NavController
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.features.music.ArtistScreen
import org.wikisubmission.android.features.music.ArtistsScreen
import org.wikisubmission.android.features.music.FavoritesScreen
import org.wikisubmission.android.features.music.GenreScreen
import org.wikisubmission.android.features.music.LocalMusic
import org.wikisubmission.android.features.music.MusicHome
import org.wikisubmission.android.features.music.MusicPlace
import org.wikisubmission.android.features.music.TracksScreen
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import org.wikisubmission.android.R
import org.wikisubmission.android.design.Frame
import org.wikisubmission.android.design.LocalFrame
import org.wikisubmission.android.features.daily.DailyScreen
import org.wikisubmission.android.features.quran.AppendicesScreen
import org.wikisubmission.android.features.quran.BookDocument
import org.wikisubmission.android.features.quran.BookmarksScreen
import org.wikisubmission.android.features.quran.DocumentScreen
import org.wikisubmission.android.features.quran.LocalOpen
import org.wikisubmission.android.features.quran.QuranHome
import org.wikisubmission.android.features.quran.LocalReaderSettings
import org.wikisubmission.android.features.quran.ReaderScreen
import org.wikisubmission.android.features.search.SearchScreen
import org.wikisubmission.android.features.settings.SettingsSheet
import org.wikisubmission.android.features.account.LocalAccount
import androidx.compose.runtime.key
import org.wikisubmission.android.features.quran.LocalRecitation
import org.wikisubmission.android.features.player.MiniPlayer
import org.wikisubmission.android.features.player.MiniPlayerHeight
import org.wikisubmission.android.features.player.NowPlaying
import org.wikisubmission.android.features.player.PlayItem
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.features.assistant.AIConsentSheet
import org.wikisubmission.android.features.assistant.ChatScreen
import org.wikisubmission.tokens.WSTokens

/** The Quran room's screens as the system's navigation keeps them on its stack. A verse of 0 is none. */
@Serializable private data object QuranFront

@Serializable private data object ExploreFront

@Serializable private data class Reader(val chapter: Int, val verse: Int = 0)

@Serializable private data object BookmarkList

@Serializable private data object AppendixList

/** History, on its searches where `searches`. */
@Serializable private data class HistoryPage(val searches: Boolean = false)

/** The Daily reading on a day, or today where `day` is empty. */
@Serializable private data class DailyPage(val day: String = "")

/** A document by its key (`appendix-19`, `introduction`), landing on `block` where it is not -1. */
@Serializable private data class Doc(val key: String, val block: Int = -1)

@Serializable private data class TopicPage(val slug: String)

@Serializable private data object TopicList

@Serializable private data class LibraryPage(val section: String = "", val series: String = "")

@Serializable private data class WorkPage(val slug: String, val page: Int = -1, val at: Int = -1, val part: Int = -1)

@Serializable private data class WorkPartPage(val slug: String, val position: Int)

@Serializable private data object CommunityList

@Serializable private data class CommunityOne(val id: String)

@Serializable private data class OnlineGroupPage(val id: String)

/** Search's own screens, so a result opens the reader in Search and Back comes back to it. */
@Serializable private data object SearchFront

/** Music's own screens. */
@Serializable private data object MusicFront

@Serializable private data object PracticesFront

@Serializable private data object FastingPage

@Serializable private data object QiblaPage

@Serializable private data object TrackList

@Serializable private data object ArtistList

@Serializable private data object FavoriteList

@Serializable private data class ArtistPage(val slug: String)

@Serializable private data class GenrePage(val slug: String)

/**
 * SubmissionAI's chat, `draft` standing in its field where it is not empty, or a kept
 * `conversation` carried on; a new one may open in a `scope`, focused, or about a work, a verse
 * (its key) or a sura (0 for none).
 */
@Serializable
private data class ChatPage(
  val draft: String = "",
  val conversation: String = "",
  val scope: String = "",
  val typing: Boolean = false,
  val work: String = "",
  val workTitle: String = "",
  val verse: String = "",
  val sura: Int = 0,
  /** The overview it opens on, held aside by its token (`ChatOpenings`), since it is no page's argument. */
  val opening: String = "",
)

/** The account's kept chats. */
@Serializable private data object ChatList

/**
 * The app's frame, as the iOS app's root: the rooms behind a floating tab bar, Explore first, each
 * room keeping its own stack while another is in view. Back steps through the room's stack, then
 * from any other room's front to Explore, then out of the app. `links` are the places opened from
 * outside, each shown in the Quran room over where it stood.
 */
@Composable
fun AppRoot(app: WikiSubmissionApp, links: Flow<Route>, announced: kotlinx.coroutines.flow.MutableStateFlow<org.wikisubmission.android.features.notices.OpenedNotification?>) {
  var room by rememberSaveable { mutableStateOf(Room.Explore) }
  var settings by rememberSaveable { mutableStateOf(false) }
  // A link waits here until the Quran room's stack is in view to take it.
  var pending by remember { mutableStateOf<Route?>(null) }
  // A search run again from Recent or History waits here until Search's room takes it.
  var asked by remember { mutableStateOf<String?>(null) }
  // A link to one of Music's pages waits the same way for the Music room.
  var pendingMusic by remember { mutableStateOf<Route?>(null) }
  // A link to the fasting month waits the same way for the Practices room.
  var pendingFasting by remember { mutableStateOf(false) }
  // The person's permissions, where a notification of one leads, open over the room in view.
  var accessOpen by rememberSaveable { mutableStateOf(false) }
  // A route that belongs to a room of its own (Music, Practices, Search) opens in that room,
  // whether a link from outside named it or a link within a screen.
  val toRoom: (Route) -> Boolean = {
    when {
      it.inMusic -> {
        room = Room.Music
        pendingMusic = it
        true
      }
      it is Route.Search -> {
        asked = it.query
        room = Room.Search
        true
      }
      it == Route.Access -> {
        settings = false
        accessOpen = true
        true
      }
      it == Route.Practices || it == Route.Fasting -> {
        room = Room.Practices
        // Without a city kept, the fasting month is Practices, which asks for one.
        pendingFasting = it == Route.Fasting && app.city.place.value != null
        true
      }
      else -> false
    }
  }
  LaunchedEffect(links) {
    links.collect {
      settings = false
      if (!toRoom(it)) {
        room = Room.Quran
        pending = it
      }
    }
  }
  val context = LocalContext.current
  var noticesOpen by rememberSaveable { mutableStateOf(false) }
  /*
   * Where a notice's link goes, as the iPhone app's router follows one: a page of the site opens
   * as the app's own screen where it has one, any other page of the site and an address elsewhere
   * in the browser, an email in the mail app.
   */
  val follow: (String) -> Unit = { href ->
    val site = AppConfig.siteUrl.trimEnd('/')
    val address = if (href.startsWith("/")) site + href else href
    val route = runCatching { java.net.URI(address) }.getOrNull()?.let { Route.of(it, siteHost = runCatching { java.net.URI(site).host }.getOrNull()) }
    noticesOpen = false
    when {
      route != null -> {
        settings = false
        if (!toRoom(route)) {
          room = Room.Quran
          pending = route
        }
      }
      address.startsWith("https://", ignoreCase = true) ->
        runCatching { androidx.browser.customtabs.CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(context, Uri.parse(address)) }
      else -> context.open(Uri.parse(address))
    }
  }
  val arriving by app.account.arriving.collectAsStateWithLifecycle()
  val onboarded by app.onboarding.done.collectAsStateWithLifecycle()
  // A sign-in from Settings comes back to the gate, not to the sheet it began in.
  LaunchedEffect(arriving) { if (arriving) settings = false }
  val rooms = rememberSaveableStateHolder()
  // Counted each time the room in view is chosen again, which takes it back to its start, as
  // the system's tab bar does on iOS.
  var again by remember { mutableIntStateOf(0) }
  // Counted at each Reset, which builds every room afresh.
  var fresh by remember { mutableIntStateOf(0) }
  // The player draws its own progress. Only a change in visibility affects the room's insets.
  val playback = app.player.now.collectAsStateWithLifecycle()
  val playing by remember(playback) { derivedStateOf { playback.value.current != null } }
  var nowPlaying by rememberSaveable { mutableStateOf(false) }
  // A screen choosing verses has the tab bar and what plays step aside.
  var barsHidden by remember { mutableStateOf(false) }
  // A verse with no file yet, reached in front: the recitation stands paused there, and says so.
  var unrecorded by remember { mutableStateOf<PlayItem?>(null) }
  LaunchedEffect(app.player) { app.player.unrecorded.collect { unrecorded = it } }
  // Every verse the reciter has, raised from that notice to play together.
  var browsing by remember { mutableStateOf(false) }
  // The content leaves room for the mini player too while something plays.
  val frame =
    remember(playing) {
      Frame(
        openSettings = { settings = true },
        openSearch = { room = Room.Search },
        tabBarSpace = if (playing) TabBarSpace + MiniPlayerHeight else TabBarSpace,
        runSearch = {
          asked = it
          room = Room.Search
        },
        hideBars = { barsHidden = it },
        bellShown = { org.wikisubmission.android.features.notices.noticesHold() },
        bell = { org.wikisubmission.android.features.notices.NoticesButton { noticesOpen = true } },
      )
    }

  BackHandler(enabled = room != Room.Explore) { room = Room.Explore }

  CompositionLocalProvider(LocalToRoom provides toRoom, LocalNowPlaying provides { nowPlaying = true }, LocalFrame provides frame, LocalReaderSettings provides app.settings, LocalRecitation provides app.recitation, LocalAccount provides app.account, LocalCity provides app.city, LocalPlaces provides app.places, LocalVisits provides app.visits, LocalQuran provides app.quran) {
    // Any touch says the reader is still with the page, for the reading history counts.
    Box(Modifier.fillMaxSize().countsReading(app.visits)) {
      key(fresh) {
        rooms.SaveableStateProvider(room.name) {
          when (room) {
            Room.Explore -> ExploreRoom(app, again, onQuran = { room = Room.Quran })
            Room.Quran -> QuranRoom(app, pending, again, onShown = { pending = null })
            Room.Search -> SearchRoom(app, again, asked, onAsked = { asked = null })
            Room.Music -> MusicRoom(app, pendingMusic, again, onShown = { pendingMusic = null }, onNowPlaying = { nowPlaying = true })
            Room.Practices -> PracticesRoom(app, again, pendingFasting, onShown = { pendingFasting = false })
            else -> UnbuiltRoom(room)
          }
        }
      }
      AnimatedVisibility(
        !barsHidden,
        Modifier.align(Alignment.BottomCenter),
        enter = fadeIn(tween(WSTokens.Motion.Duration.snap)) +
          slideInVertically(tween(WSTokens.Motion.Duration.settle, easing = WSTokens.Motion.Curve.standard)) { it },
        exit = fadeOut(tween(WSTokens.Motion.Duration.snap)) +
          slideOutVertically(tween(WSTokens.Motion.Duration.settle, easing = WSTokens.Motion.Curve.standard)) { it },
      ) {
        Column {
          // What plays floats over the tab bar, as the iOS 26 bar's accessory does.
          MiniPlayer(onOpen = { nowPlaying = true }, Modifier.padding(horizontal = WSTokens.Space.pageMargin).padding(bottom = WSTokens.Space.xs))
          TabBar(room, onRoom = { if (it == room) again++ else room = it })
        }
      }
      // The gate stands over the rooms and their bars until the person goes on, then fades away.
      // A first launch's onboarding, or the account's stages after a sign-in made in the app.
      AnimatedVisibility(
        !onboarded || arriving,
        enter = fadeIn(tween(WSTokens.Motion.Duration.form, easing = WSTokens.Motion.Curve.settle)),
        exit = fadeOut(tween(WSTokens.Motion.Duration.form, easing = WSTokens.Motion.Curve.settle)),
      ) {
        Gate(
          firstRun = !onboarded,
          finish = {
            app.onboarding.finish()
            app.account.finishArrival()
          },
        )
      }
    }
    // SubmissionAI's choice, for one who passed over its stage in the onboarding or never saw it,
    // asked once the rooms show, as the iOS app's root asks it; it stays until a choice is made.
    val aiPermission by app.aiConsent.permission.collectAsStateWithLifecycle()
    if (onboarded && !arriving && aiPermission.isEmpty()) AIConsentSheet(onClose = {}, held = true)
    // A notice of high priority rises once in a sheet, once the welcome and SubmissionAI's choice
    // are behind the person; its card and the dot stay.
    val heldNotices by app.notices.state.collectAsStateWithLifecycle()
    var raised by remember { mutableStateOf<org.wikisubmission.android.features.notices.Notice?>(null) }
    val toRaise = heldNotices.toRaise
    val clear = onboarded && !arriving && aiPermission.isNotEmpty()
    LaunchedEffect(toRaise?.id, clear) {
      if (toRaise != null && clear && raised == null) {
        raised = toRaise
        app.notices.markRaised(toRaise)
      }
    }
    raised?.let { notice ->
      org.wikisubmission.android.features.notices.NotificationSheet(
        title = notice.title,
        body = notice.body,
        link = notice.actionHref,
        actionLabel = notice.actionLabel,
        heading = stringResource(R.string.notice),
        follow = follow,
        onClose = { raised = null },
      )
    }
    val announcement by announced.collectAsStateWithLifecycle()
    announcement?.let { opened ->
      org.wikisubmission.android.features.notices.NotificationSheet(
        title = opened.title,
        body = opened.body,
        link = opened.link,
        actionLabel = opened.actionLabel,
        heading = stringResource(R.string.notification),
        follow = follow,
        onClose = { announced.value = null },
      )
    }
    if (noticesOpen) org.wikisubmission.android.features.notices.NoticesSheet(follow, onClose = { noticesOpen = false })
    if (accessOpen) {
      org.wikisubmission.android.features.settings.EditAccessSheet(onClose = { accessOpen = false }, openCommunity = {
        accessOpen = false
        follow("/communities/$it")
      })
    }
    if (nowPlaying) {
      NowPlaying(
        app.catalog,
        onReader = { key ->
          room = Room.Quran
          pending = Route.Sura(key.chapter, key.verse.coerceAtLeast(1))
        },
        onClose = { nowPlaying = false },
        music =
          remember {
            MusicPlace(
              app.music,
              app.favorites,
              app.player,
              AppConfig.siteUrl,
              signedIn = { app.account.user.value != null },
              // From over any room: the player closes and the artist opens in Music.
              onArtist = { slug ->
                nowPlaying = false
                toRoom(Route.Artist(slug))
              },
            )
          },
      )
    }
    unrecorded?.let { item ->
      val verse = item.verse?.let { if (it.verse == 0) stringResource(R.string.its_basmalah) else it.toString() } ?: item.title
      AlertDialog(
        onDismissRequest = { unrecorded = null },
        title = { Text(stringResource(R.string.not_recorded)) },
        text = { Text(stringResource(R.string.not_recorded_verse, item.subtitle, verse)) },
        // Every verse the reciter has, to play together: a recitation in progress is vast and its
        // gaps are many, so one verse on at a time walks into the next gap.
        confirmButton = { TextButton(onClick = { unrecorded = null }) { Text(stringResource(R.string.ok)) } },
        dismissButton = {
          TextButton(onClick = {
            unrecorded = null
            browsing = true
          }) { Text(stringResource(R.string.browse_all)) }
        },
      )
    }
    // A reciter's own sheet, over whatever held the list of voices: the reader, the bar or Now Playing.
    val described by app.recitation.described.collectAsStateWithLifecycle()
    described?.let { (reciter, sura) ->
      ReciterSheet(
        reciter,
        app.catalog,
        onPlay = { suras, chapter ->
          app.recitation.described.value = null
          // The reader opens where a recitation of its own starts, so the page follows from there.
          app.recitation.take(reciter, suras, chapter, sura)?.let { starts ->
            room = Room.Quran
            pending = Route.Sura(starts, 1)
          }
        },
        onClose = { app.recitation.described.value = null },
      )
    }
    if (browsing) {
      RecordedSheet(
        app.catalog,
        onRead = { chapter ->
          room = Room.Quran
          pending = Route.Sura(chapter, 1)
        },
        onClose = { browsing = false },
      )
    }

    if (settings) {
      SettingsSheet(
        onReset = {
          // As the iOS app's Reset: the sheet goes, and every room starts again from its front.
          settings = false
          nowPlaying = false
          app.reset()
          Room.entries.forEach { rooms.removeState(it.name) }
          fresh++
          room = Room.Explore
        },
        onClose = { settings = false },
        follow = follow,
      )
    }
  }
}

/** A short horizontal move between related pages. The title travels with its page.
 * The tab bar stays outside the stack and Navigation owns predictive Back.
 */
@Composable
private fun RoomStack(nav: NavHostController, startDestination: Any, content: NavGraphBuilder.() -> Unit) {
  val still = motionReduced()
  val duration = WSTokens.Motion.Duration.settle
  val curve = WSTokens.Motion.Curve.standard
  fun AnimatedContentTransitionScope<*>.arrive(direction: SlideDirection): EnterTransition =
    if (still) EnterTransition.None else
      slideIntoContainer(direction, tween(duration, easing = curve)) { it / 8 } +
        fadeIn(tween(duration, easing = curve))

  fun AnimatedContentTransitionScope<*>.leave(direction: SlideDirection): ExitTransition =
    if (still) ExitTransition.None else
      slideOutOfContainer(direction, tween(duration, easing = curve)) { it / 8 } +
        fadeOut(tween(duration, easing = curve))

  NavHost(
    navController = nav,
    startDestination = startDestination,
    enterTransition = { arrive(SlideDirection.Start) },
    exitTransition = { leave(SlideDirection.Start) },
    popEnterTransition = { arrive(SlideDirection.End) },
    popExitTransition = { leave(SlideDirection.End) },
    builder = content,
  )
}

/**
 * The Quran room: its screens on one stack with the front at its foot, so Back steps to where
 * the reader came from and, from a sura a link opened, to the front.
 */
@Composable
private fun QuranRoom(app: WikiSubmissionApp, pending: Route?, again: Int, onShown: () -> Unit) {
  val nav = rememberNavController()
  val context = LocalContext.current
  val frame = LocalFrame.current
  ToStartAgain(again) { nav.popBackStack(QuranFront, inclusive = false) }
  LaunchedEffect(pending) {
    pending?.let {
      nav.show(it)
      onShown()
    }
  }

  ProvideOpen(nav) {
  RoomStack(nav, startDestination = QuranFront) {
    composable<QuranFront> {
      EngagesPacks(app)
      QuranHome(
        app.catalog,
        app.quran,
        app.days,
        app.daily,
        app.bookmarks,
        app.recent,
        onOpen = { nav.show(Route.Sura(it.number)) },
        onVerse = { nav.show(Route.Sura(it.chapter, it.verse)) },
        onBookmarks = { nav.show(Route.Bookmarks) },
        onDocument = { nav.show(documentRoute(it)) },
        ordering = app.ordering,
        onDaily = { nav.show(Route.Daily()) },
        history = app.history,
        onVisit = { openVisit(it, app, nav, context) },
        onSearch = frame.runSearch,
        onHistory = { nav.show(Route.History()) },
        topics = app.topics,
        onTopic = { nav.show(Route.Topic(it)) },
        onTopics = { nav.show(Route.Topics) },
      )
    }
    quranStack(app, nav)
  }
  }
}

/**
 * The Explore room: its front, and the Quran's screens over it on its own stack, as the iOS app
 * opens what Explore leads to; the book's heading leads to the Quran tab itself.
 */
@Composable
private fun ExploreRoom(app: WikiSubmissionApp, again: Int, onQuran: () -> Unit) {
  val nav = rememberNavController()
  val context = LocalContext.current
  val frame = LocalFrame.current
  ToStartAgain(again) { nav.popBackStack(ExploreFront, inclusive = false) }
  ProvideOpen(nav) {
  RoomStack(nav, startDestination = ExploreFront) {
    composable<ExploreFront> {
      EngagesPacks(app)
      ExploreHome(
        app.catalog,
        app.quran,
        app.days,
        app.daily,
        app.bookmarks,
        app.recent,
        app.history,
        app.topics,
        app.ordering,
        app.library,
        app.communities,
        ExploreWays(
          onSura = { nav.show(Route.Sura(it)) },
          onVerse = { nav.show(Route.Sura(it.chapter, it.verse)) },
          onDocument = { nav.show(documentRoute(it)) },
          onBookmarks = { nav.show(Route.Bookmarks) },
          onDaily = { nav.show(Route.Daily()) },
          onVisit = { openVisit(it, app, nav, context) },
          onSearch = frame.runSearch,
          onHistory = { nav.show(Route.History()) },
          onTopic = { nav.show(Route.Topic(it)) },
          onTopics = { nav.show(Route.Topics) },
          onQuran = onQuran,
          onLibrary = { nav.show(Route.Library()) },
          onShelf = { section, series -> nav.show(Route.Library(section, series)) },
          onWork = { nav.show(Route.Work(it)) },
          onCommunities = { nav.show(Route.Communities) },
          onCommunity = { nav.show(Route.Community(it)) },
          onGroup = { nav.navigate(OnlineGroupPage(it)) },
          onChat = { nav.show(Route.Chat(it)) },
        ),
      )
    }
    quranStack(app, nav)
  }
  }
}

/**
 * The Quran's screens on a room's stack: History, the Daily reading, the reader, Bookmarks, the
 * appendices, a document and the subjects. The Quran tab and Explore each hold them, as the iOS
 * app opens them on whichever room's stack they were reached from.
 */
private fun androidx.navigation.NavGraphBuilder.quranStack(app: WikiSubmissionApp, nav: NavController) {
    composable<HistoryPage> { entry ->
      val context = LocalContext.current
      val frame = LocalFrame.current
      HistoryScreen(
        app.history,
        app.quran,
        app.catalog,
        searches = entry.toRoute<HistoryPage>().searches,
        onBack = { nav.popBackStack() },
        onOpen = { openVisit(it, app, nav, context) },
        onSearch = frame.runSearch,
        onChat = { nav.show(Route.Chat(conversation = it)) },
      )
    }
    composable<DailyPage> { entry ->
      val page = entry.toRoute<DailyPage>()
      DailyScreen(
        page.day.ifEmpty { null },
        app.daily,
        app.quran,
        app.catalog,
        app.bookmarks,
        onBack = { nav.popBackStack() },
        onVerse = { nav.show(Route.Sura(it.chapter, it.verse)) },
      )
    }
    composable<Reader> { entry ->
      val reader = entry.toRoute<Reader>()
      EngagesPacks(app)
      ReaderScreen(
        chapter = reader.chapter,
        verse = reader.verse.takeIf { it > 0 },
        quran = app.quran,
        catalog = app.catalog,
        bookmarks = app.bookmarks,
        recent = app.recent,
        onBack = { nav.popBackStack() },
        onSura = { nav.show(Route.Sura(it)) },
        onVerse = { nav.show(Route.Sura(it.chapter, it.verse)) },
      )
    }
    composable<BookmarkList> {
      BookmarksScreen(app.bookmarks, app.quran, app.catalog, onBack = { nav.popBackStack() }, onOpen = nav::show)
    }
    composable<AppendixList> {
      AppendicesScreen(app.catalog, onBack = { nav.popBackStack() }, onDocument = { nav.show(documentRoute(it)) })
    }
    documents(app, nav)
    topics(app, nav)
    chat(app, nav)
}

/** SubmissionAI's chat on a room's stack, a verse it cites opening its sheet over it. */
private fun androidx.navigation.NavGraphBuilder.chat(app: WikiSubmissionApp, nav: NavController) {
  composable<ChatPage> { entry ->
    val page = entry.toRoute<ChatPage>()
    VerseHost(app, nav) { onVerse ->
      ChatScreen(
        page.draft.ifEmpty { null },
        page.conversation.ifEmpty { null }?.let { runCatching { java.util.UUID.fromString(it) }.getOrNull() },
        scope = page.scope.ifEmpty { null },
        typing = page.typing,
        work = page.work.ifEmpty { null }?.let { org.wikisubmission.android.features.assistant.WorkScope(it, page.workTitle) },
        verse = VerseKey.parse(page.verse),
        sura = page.sura.takeIf { it in 1..114 },
        opening = androidx.compose.runtime.remember(page.opening) { org.wikisubmission.android.features.assistant.ChatOpenings.take(page.opening) },
        onBack = { nav.popBackStack() },
        onVerse = onVerse,
        onRoute = { nav.show(it) },
      )
    }
  }
  composable<ChatList> {
    org.wikisubmission.android.features.assistant.ChatsScreen(onBack = { nav.popBackStack() }, onOpen = { nav.show(Route.Chat(conversation = it)) })
  }
}

/** The document screen on a room's stack: one opened from another takes its place. */
private fun androidx.navigation.NavGraphBuilder.documents(app: WikiSubmissionApp, nav: NavController) {
  composable<Doc> { entry ->
    val doc = entry.toRoute<Doc>()
    DocumentScreen(
      key = doc.key,
      block = doc.block.takeIf { it >= 0 },
      catalog = app.catalog,
      bookmarks = app.bookmarks,
      onBack = { nav.popBackStack() },
      onDocument = { nav.show(documentRoute(it)) },
    )
  }
}

/** A visit opened where the reader left it; a work, which has no screen here, on the site. */
private fun openVisit(visit: Visit, app: WikiSubmissionApp, nav: NavController, context: Context) {
  visit.route(visit.verses(app.catalog))?.let { return nav.show(it) }
  context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(AppConfig.siteUrl.trimEnd('/') + visit.sitePath())))
}

/** The subjects' screens on a room's stack: the list, and a topic's page, one over another taking its place. */
private fun androidx.navigation.NavGraphBuilder.topics(app: WikiSubmissionApp, nav: NavController) {
  composable<TopicList> {
    TopicsScreen(
      app.topics,
      app.topicLayouts,
      onBack = { nav.popBackStack() },
      onTopic = { nav.show(Route.Topic(it)) },
      onAsk = { nav.show(Route.Chat(it)) },
    )
  }
  composable<TopicPage> { entry ->
    val context = LocalContext.current
    val open = LocalOpen.current
    TopicScreen(
      entry.toRoute<TopicPage>().slug,
      app.topics,
      app.quran,
      app.catalog,
      app.bookmarks,
      onBack = { nav.popBackStack() },
      onVerse = { nav.show(Route.Sura(it.chapter, it.verse)) },
      onSite = { path -> Route.of(path)?.let { route -> open?.invoke(route) ?: nav.show(route) } ?: context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(AppConfig.siteUrl.trimEnd('/') + path))) },
      onTopics = { nav.show(Route.Topics) },
      onAsk = { nav.show(Route.Chat()) },
    )
  }
  library(app, nav)
  communities(app, nav)
}

/**
 * A screen that shows what the packs carry: they are checked each time it comes onto the screen,
 * whatever the interval (`WikiSubmissionApp.packsEngaged`), as the iOS app's `readsPacks` asks.
 */
@Composable
private fun EngagesPacks(app: WikiSubmissionApp) {
  LaunchedEffect(Unit) { app.packsEngaged() }
}

/** The Library's screens on a room's stack: its front, a section, a work and a page of a long work. */
private fun NavGraphBuilder.library(app: WikiSubmissionApp, nav: NavController) {
  composable<LibraryPage> { entry ->
    val page = entry.toRoute<LibraryPage>()
    EngagesPacks(app)
    val onWork: (String) -> Unit = { nav.show(Route.Work(it)) }
    if (page.section.isEmpty()) {
      LibraryHome(app.library, onBack = { nav.popBackStack() }, onSection = { section, series -> nav.show(Route.Library(section, series)) }, onWork = onWork)
    } else {
      LibrarySectionScreen(app.library, page.section, page.series.ifEmpty { null }, onBack = { nav.popBackStack() }, onWork = onWork)
    }
  }
  composable<WorkPage> { entry ->
    val page = entry.toRoute<WorkPage>()
    EngagesPacks(app)
    val nowPlaying = LocalNowPlaying.current
    WorkScreen(
      app.library, app.player, app.bookmarks, page.slug,
      page = page.page.takeIf { it > 0 }, at = page.at.takeIf { it >= 0 }, part = page.part.takeIf { it >= 0 },
      onBack = { nav.popBackStack() },
      onVerse = { nav.show(Route.Sura(it.chapter, it.verse)) },
      onNowPlaying = nowPlaying,
      onSection = { section, series -> nav.show(Route.Library(section, series)) },
      onPage = { nav.navigate(WorkPartPage(page.slug, it.position)) },
    )
  }
  composable<WorkPartPage> { entry ->
    val page = entry.toRoute<WorkPartPage>()
    WorkPageScreen(app.library, page.slug, page.position, onBack = { nav.popBackStack() }, onVerse = { nav.show(Route.Sura(it.chapter, it.verse)) })
  }
}

/**
 * The communities' screens on a room's stack: every community, one community or the places of a
 * vicinity at the same address (`rememberIsVicinity`), and a group online. The verse their footnote cites opens in its
 * sheet over them.
 */
private fun NavGraphBuilder.communities(app: WikiSubmissionApp, nav: NavController) {
  val onOpen: (String) -> Unit = { nav.show(Route.Community(it)) }
  val onGroup: (String) -> Unit = { nav.navigate(OnlineGroupPage(it)) }
  composable<CommunityList> {
    VerseHost(app, nav) { onVerse -> CommunitiesHome(app.communities, app.communityLayouts, onBack = { nav.popBackStack() }, onOpen, onGroup, onVerse) }
  }
  composable<CommunityOne> { entry ->
    val id = entry.toRoute<CommunityOne>().id
    VerseHost(app, nav) { onVerse ->
      if (rememberIsVicinity(app.communities, id)) {
        VicinityPage(app.communities, id, onBack = { nav.popBackStack() }, onOpen, onVerse)
      } else {
        CommunityPage(app.communities, id, onBack = { nav.popBackStack() }, onOpen, onGroup, onVerse)
      }
    }
  }
  composable<OnlineGroupPage> { entry ->
    VerseHost(app, nav) { onVerse -> OnlineGroupScreen(app.communities, entry.toRoute<OnlineGroupPage>().id, onBack = { nav.popBackStack() }, onVerse) }
  }
}

/** A screen that cites a verse, with the verse's sheet over it while one is open. */
@Composable
private fun VerseHost(app: WikiSubmissionApp, nav: NavController, content: @Composable (onVerse: (VerseKey) -> Unit) -> Unit) {
  var cited by remember { mutableStateOf<VerseKey?>(null) }
  val kinds by app.communities.reference.collectAsStateWithLifecycle()
  CompositionLocalProvider(LocalCommunityKinds provides kinds.kinds) { content { cited = it } }
  cited?.let { key ->
    VerseSheet(key, held = null, inSura = null, app.quran, app.catalog, app.bookmarks, onRead = { cited = null; nav.show(Route.Sura(it.chapter, it.verse)) }, onClose = { cited = null })
  }
}

/** Opens Now Playing over every room, as the mini player does. */
private val LocalNowPlaying = staticCompositionLocalOf<() -> Unit> { {} }

/** The route a document's key names. */
private fun documentRoute(key: String): Route = Route.Document(BookDocument.appendixOf(key))

/** Opens a route in the room that holds it, when one does; false for a route of any stack. */
private val LocalToRoom = staticCompositionLocalOf<(Route) -> Boolean> { { false } }

/** Where a link inside a screen opens: in its own room where it has one, else on this room's stack. */
@Composable
private fun ProvideOpen(nav: NavController, content: @Composable () -> Unit) {
  val toRoom = LocalToRoom.current
  CompositionLocalProvider(LocalOpen provides { route: Route -> if (!toRoom(route)) nav.show(route) }) {
    org.wikisubmission.android.features.quran.RaisesBookmarks(content)
  }
}

/**
 * The Search room: the search at its foot and the reader over it, as the iOS app opens a result
 * on Search's own stack.
 */
@Composable
private fun SearchRoom(app: WikiSubmissionApp, again: Int, asked: String?, onAsked: () -> Unit) {
  val nav = rememberNavController()
  ToStartAgain(again) { nav.popBackStack(SearchFront, inclusive = false) }
  // A search asked from elsewhere runs on Search's front.
  LaunchedEffect(asked) { if (asked != null) nav.popBackStack(SearchFront, inclusive = false) }
  ProvideOpen(nav) {
  RoomStack(nav, startDestination = SearchFront) {
    composable<SearchFront> {
      // A verse the overview cites opens its sheet over Search.
      VerseHost(app, nav) { onCite ->
      SearchScreen(
        app.quran,
        app.catalog,
        app.history,
        ask = asked,
        onAsked = onAsked,
        onVerse = { nav.show(Route.Sura(it.chapter, it.verse)) },
        onSura = { nav.show(Route.Sura(it)) },
        topics = app.topics,
        onTopic = { nav.show(Route.Topic(it)) },
        onTopics = { nav.show(Route.Topics) },
        onCite = onCite,
      )
      }
    }
    composable<Reader> { entry ->
      val reader = entry.toRoute<Reader>()
      EngagesPacks(app)
      ReaderScreen(
        chapter = reader.chapter,
        verse = reader.verse.takeIf { it > 0 },
        quran = app.quran,
        catalog = app.catalog,
        bookmarks = app.bookmarks,
        recent = app.recent,
        onBack = { nav.popBackStack() },
        onSura = { nav.show(Route.Sura(it)) },
        onVerse = { nav.show(Route.Sura(it.chapter, it.verse)) },
      )
    }
    documents(app, nav)
    topics(app, nav)
    chat(app, nav)
  }
  }
}

/**
 * Shows a route from where the reader is. The front is the stack's foot, never pushed again. A
 * sura opened over a sura takes its place, so Back from a run of next suras or from a link leaves
 * the reader in one step. It takes the place as a new entry rather than the old one given new
 * arguments, which would keep the old sura's text and its landing.
 */
private fun NavController.show(route: Route) {
  when (route) {
    Route.Quran -> popBackStack(QuranFront, inclusive = false)
    is Route.Sura -> {
      val overSura = currentDestination?.hasRoute<Reader>() == true
      navigate(Reader(route.chapter, route.verse ?: 0)) { if (overSura) popUpTo<Reader> { inclusive = true } }
    }
    Route.Bookmarks -> navigate(BookmarkList) { launchSingleTop = true }
    Route.Appendices -> navigate(AppendixList) { launchSingleTop = true }
    is Route.History -> navigate(HistoryPage(route.searches)) { launchSingleTop = true }
    is Route.Daily -> {
      // A day opened over the Daily reading takes its place, so it lands on its own day.
      val overDaily = currentDestination?.hasRoute<DailyPage>() == true
      navigate(DailyPage(route.day.orEmpty())) { if (overDaily) popUpTo<DailyPage> { inclusive = true } }
    }
    is Route.Topic -> {
      val overTopic = currentDestination?.hasRoute<TopicPage>() == true
      navigate(TopicPage(route.slug)) { if (overTopic) popUpTo<TopicPage> { inclusive = true } }
    }
    Route.Topics -> navigate(TopicList) { launchSingleTop = true }
    is Route.Library -> navigate(LibraryPage(route.section.orEmpty(), route.series.orEmpty()))
    is Route.Work -> navigate(WorkPage(route.slug, route.page ?: -1, route.at ?: -1, route.part ?: -1))
    Route.Communities -> navigate(CommunityList) { launchSingleTop = true }
    is Route.Community -> navigate(CommunityOne(route.id))
    // A chat opened over the chat takes its place.
    is Route.Chat -> {
      val overChat = currentDestination?.hasRoute<ChatPage>() == true
      val page =
        ChatPage(
          route.draft.orEmpty(),
          route.conversation?.toString().orEmpty(),
          route.scope.orEmpty(),
          route.typing,
          route.work.orEmpty(),
          route.workTitle.orEmpty(),
          route.verse?.toString().orEmpty(),
          route.sura ?: 0,
          route.opening?.let(org.wikisubmission.android.features.assistant.ChatOpenings::hold).orEmpty(),
        )
      navigate(page) { if (overChat) popUpTo<ChatPage> { inclusive = true } }
    }
    Route.Chats -> navigate(ChatList) { launchSingleTop = true }
    is Route.Document -> {
      val overDocument = currentDestination?.hasRoute<Doc>() == true
      navigate(Doc(BookDocument.key(route.appendix), route.block ?: -1)) { if (overDocument) popUpTo<Doc> { inclusive = true } }
    }
    // Music's pages open in the Music room, never over the reader.
    else -> Unit
  }
}

/**
 * The Music room, as the iOS app's: Music's front, and Tracks, Artists, an artist, a genre and
 * Favorites over it. A link to a track plays it from every track with Now Playing open, as the
 * site's track page; one already in the player stays where it is.
 */
@Composable
private fun MusicRoom(app: WikiSubmissionApp, pending: Route?, again: Int, onShown: () -> Unit, onNowPlaying: () -> Unit) {
  val nav = rememberNavController()
  ToStartAgain(again) { nav.popBackStack(MusicFront, inclusive = false) }
  val place =
    remember(nav) {
      MusicPlace(
        app.music,
        app.favorites,
        app.player,
        AppConfig.siteUrl,
        signedIn = { app.account.user.value != null },
        onArtist = { slug ->
          val over = nav.currentDestination?.hasRoute<ArtistPage>() == true
          nav.navigate(ArtistPage(slug)) { if (over) popUpTo<ArtistPage> { inclusive = true } }
        },
        onGenre = { nav.navigate(GenrePage(it)) },
        onTracks = { nav.navigate(TrackList) { launchSingleTop = true } },
        onArtists = { nav.navigate(ArtistList) { launchSingleTop = true } },
        onFavorites = { nav.navigate(FavoriteList) { launchSingleTop = true } },
      )
    }
  // A link's track is read in a scope of its own: clearing `pending` ends the effect.
  val links = rememberCoroutineScope()
  LaunchedEffect(pending) {
    val route = pending ?: return@LaunchedEffect
    onShown()
    when (route) {
      Route.Music -> nav.popBackStack(MusicFront, inclusive = false)
      Route.Tracks -> place.onTracks()
      Route.Favorites -> place.onFavorites()
      is Route.Artist -> place.onArtist(route.slug)
      is Route.Genre -> place.onGenre(route.slug)
      is Route.Track -> links.launch {
        app.music.load()
        val all = (app.music.tracks.value as? Load.Ready)?.value ?: return@launch
        val listed = all.firstOrNull { it.answersTo(route.slug) }
        val track = listed ?: app.music.unlisted(route.slug) ?: return@launch
        if (app.player.now.value.current?.id != track.id) place.play(track, if (listed != null) all else listOf(track))
        if (app.player.now.value.current?.id == track.id) onNowPlaying()
      }
      else -> Unit
    }
  }
  CompositionLocalProvider(LocalMusic provides place) {
    RoomStack(nav, startDestination = MusicFront) {
      composable<MusicFront> { MusicHome() }
      composable<TrackList> { TracksScreen(onBack = { nav.popBackStack() }) }
      composable<ArtistList> { ArtistsScreen(onBack = { nav.popBackStack() }) }
      composable<FavoriteList> { FavoritesScreen(onBack = { nav.popBackStack() }) }
      composable<ArtistPage> { ArtistScreen(it.toRoute<ArtistPage>().slug, onBack = { nav.popBackStack() }) }
      composable<GenrePage> { GenreScreen(it.toRoute<GenrePage>().slug, onBack = { nav.popBackStack() }) }
    }
  }
}

/**
 * The Practices room, as the iOS app's: the prayer times at its front, Fasting and Prayer
 * direction over it, and a community or a verse opened on the room's own stack.
 */
@Composable
private fun PracticesRoom(app: WikiSubmissionApp, again: Int, fasting: Boolean, onShown: () -> Unit) {
  val nav = rememberNavController()
  ToStartAgain(again) { nav.popBackStack(PracticesFront, inclusive = false) }
  LaunchedEffect(fasting) {
    if (fasting) {
      nav.popBackStack(PracticesFront, inclusive = false)
      nav.navigate(FastingPage) { launchSingleTop = true }
      onShown()
    }
  }
  ProvideOpen(nav) {
    RoomStack(nav, startDestination = PracticesFront) {
      composable<PracticesFront> {
        PracticesHome(
          app.communities,
          PracticesWays(
            onFasting = { nav.navigate(FastingPage) { launchSingleTop = true } },
            onQibla = { nav.navigate(QiblaPage) { launchSingleTop = true } },
            onOpen = { nav.show(it) },
          ),
        )
      }
      composable<FastingPage> { FastingScreen(onBack = { nav.popBackStack() }) }
      composable<QiblaPage> { QiblaScreen(onBack = { nav.popBackStack() }) }
      quranStack(app, nav)
    }
  }
}

/**
 * Takes a room back to its start when its tab is chosen again (`again` counts it), not when the
 * room first comes into view with a count already standing.
 */
@Composable
private fun ToStartAgain(again: Int, toStart: () -> Unit) {
  var seen by remember { mutableIntStateOf(again) }
  LaunchedEffect(again) {
    if (again != seen) {
      seen = again
      toStart()
    }
  }
}
