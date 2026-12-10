package org.wikisubmission.android.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.navigation.NavController
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.Serializable
import org.wikisubmission.android.features.quran.BookmarksScreen
import org.wikisubmission.android.features.quran.QuranHome
import org.wikisubmission.android.features.quran.ReaderScreen

/** The screens as the system's navigation keeps them on its stack. A verse of 0 is none. */
@Serializable private data object QuranFront

@Serializable private data class Reader(val chapter: Int, val verse: Int = 0)

@Serializable private data object BookmarkList

/**
 * The app's screens on one stack with the Quran's front at its foot, so the system's Back steps
 * to where the reader came from and, from a sura a link opened, to the front before it leaves
 * the app. `links` are the places opened from outside.
 */
@Composable
fun AppRoot(app: WikiSubmissionApp, links: Flow<Route>) {
  val nav = rememberNavController()
  LaunchedEffect(nav) { links.collect(nav::show) }

  NavHost(nav, startDestination = QuranFront) {
    composable<QuranFront> {
      QuranHome(app.catalog, onOpen = { nav.show(Route.Sura(it.number)) }, onBookmarks = { nav.show(Route.Bookmarks) })
    }
    composable<Reader> { entry ->
      val reader = entry.toRoute<Reader>()
      ReaderScreen(
        chapter = reader.chapter,
        verse = reader.verse.takeIf { it > 0 },
        quran = app.quran,
        catalog = app.catalog,
        bookmarks = app.bookmarks,
        onBack = { nav.popBackStack() },
        onSura = { nav.show(Route.Sura(it)) },
      )
    }
    composable<BookmarkList> {
      BookmarksScreen(app.bookmarks, app.quran, app.catalog, onBack = { nav.popBackStack() }, onOpen = nav::show)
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
  }
}
