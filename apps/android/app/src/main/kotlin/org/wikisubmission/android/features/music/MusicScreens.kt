package org.wikisubmission.android.features.music

import org.wikisubmission.android.design.rememberRemoteImage
import org.wikisubmission.android.design.arrival
import androidx.compose.ui.draw.alpha
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.BarSearchField
import org.wikisubmission.android.features.communities.shareLink
import org.wikisubmission.android.design.BarSearchGlyph
import org.wikisubmission.android.design.rememberBarSearch
import org.wikisubmission.android.design.squareFrame
import org.wikisubmission.android.design.rememberHeaderScroll
import org.wikisubmission.android.design.drawnHead
import org.wikisubmission.android.design.Drawing
import org.wikisubmission.android.design.Backdrop
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.PageSection
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomBar
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** The catalog's tracks as a screen reads them, read once a launch, and again on Try again. */
@Composable
private fun Catalog(content: @Composable (List<Track>) -> Unit) {
  val music = LocalMusic.current
  val scope = rememberCoroutineScope()
  val tracks by music.catalog.tracks.collectAsStateWithLifecycle()
  LaunchedEffect(Unit) { music.catalog.load() }
  LoadView(tracks, retry = { scope.launch { music.catalog.load(again = true) } }) { content(it) }
}

/** A page's list under its bar, which it scrolls beneath, clear of the tab bar at its foot. */
@Composable
private fun Page(bars: PaddingValues, state: LazyListState = rememberLazyListState(), content: LazyListScope.() -> Unit) {
  val direction = LocalLayoutDirection.current
  LazyColumn(
    state = state,
    contentPadding = PaddingValues(
      start = bars.calculateStartPadding(direction),
      top = bars.calculateTopPadding(),
      end = bars.calculateEndPadding(direction),
      bottom = bars.calculateBottomPadding() + WSTokens.Space.xl,
    ),
    content = content,
  )
}

@Composable
private fun Pushed(title: String, onBack: () -> Unit, address: String? = null, content: @Composable (PaddingValues) -> Unit) {
  val context = LocalContext.current
  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { RoleText(title, WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1) },
        // An artist's or a genre's address on the site, shared as a community's page shares its own.
        actions = address?.let { { BarGlyph(R.drawable.share, stringResource(R.string.share)) { context.shareLink(it, title) } } },
      )
    },
    content = content,
  )
}

/** A line where a list stands empty. */
@Composable
private fun Quiet(text: String, tone: org.wikisubmission.tokens.Tone = WSTokens.Color.ink2) {
  RoleText(text, WSTokens.Role.body, Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.md), tone = tone)
}

/**
 * Music, as the iOS app's `MusicHome`: the featured tracks as cards with Favorites and Shuffle
 * beneath; Genres and Artists, a row each; and last, since it is as long as the room, every track
 * as a list, the newest first; the sections alternating between the page and the band. The search in its bar finds tracks and artists
 * across the catalog, each word typed somewhere in them.
 */
@Composable
fun MusicHome() {
  val music = LocalMusic.current
  val list = rememberLazyListState()
  val search = rememberBarSearch { list.requestScrollToItem(0) }
  val words = search.words
  val headerScroll = rememberHeaderScroll(list)
  // Read again each time the front comes onto the screen, so a track published since shows.
  LaunchedEffect(Unit) { music.catalog.engaged() }
  val drawn = words.isEmpty()
  RoomScaffold(
    bar = {
      RoomBar(
        stringResource(R.string.music),
        actions = if (search.open) null else ({ BarSearchGlyph(search, stringResource(R.string.search_music)) }),
        ground = !drawn || headerScroll.scrolled,
        below = if (!search.open) null else ({ BarSearchField(search, stringResource(R.string.tracks_and_artists)) }),
      )
    },
  ) { bars ->
    // The echo in the room's rose behind its opening, as the iOS app's `drawnHead`: reaching up
    // under the bar and the title, staying behind at half speed and fading as the room scrolls.
    if (drawn && headerScroll.visible) {
      Backdrop(
        Drawing.Echo,
        Modifier.fillMaxWidth().height(WSTokens.Figure.hero * 1.2f).drawnHead(bars.calculateTopPadding(), WSTokens.Figure.hero * 0.46f, headerScroll),
        hue = WSTokens.Color.tileRose,
        prominence = 1.5f,
      )
    }
    Catalog { all ->
      val genres by music.catalog.genres.collectAsStateWithLifecycle()
      val artists by music.catalog.artists.collectAsStateWithLifecycle()
      Page(bars, list) {
        when {
          words.isNotEmpty() -> found(all, words, music, search.query)
          all.isEmpty() -> item { Quiet(stringResource(R.string.nothing_published)) }
          else -> {
            val held = music.catalog.genres(all).takeIf { genres.isNotEmpty() }.orEmpty()
            val credited = music.catalog.artists(all).takeIf { artists.isNotEmpty() }.orEmpty()
            item(key = "head") { PageSection(band = false) { MusicHead(all.filter { it.featured }, all) } }
            if (held.isNotEmpty()) {
              item(key = "genres") { PageSection(band = true) { MusicSection(stringResource(R.string.genres)) { GenreRow(held) } } }
            }
            if (credited.isNotEmpty()) {
              item(key = "artists") {
                PageSection(band = held.isEmpty()) { MusicSection(stringResource(R.string.artists), more = music.onArtists) { ArtistShelf(credited) } }
              }
            }
            trackSection(all, band = held.isEmpty() == credited.isEmpty())
          }
        }
      }
    }
  }
}

/** What the field finds: the artists whose name holds every word typed, then the tracks whose title, artists or genre do. */
private fun LazyListScope.found(all: List<Track>, words: List<String>, music: MusicPlace, query: String) {
  fun holds(text: String) = words.all { text.contains(it, ignoreCase = true) }
  val artists = music.catalog.artists(all).filter { holds(it.name) }
  val tracks = all.filter { holds(listOf(it.title, it.credit, it.genre?.name.orEmpty()).joinToString(" ")) }
  if (artists.isEmpty() && tracks.isEmpty()) {
    item { NoResults(query) }
    return
  }
  if (artists.isNotEmpty()) {
    item(key = "found-artists") { PageSection(band = false) { MusicSection(stringResource(R.string.artists)) { ArtistShelf(artists) } } }
  }
  if (tracks.isNotEmpty()) {
    trackSection(tracks, band = artists.isNotEmpty(), actions = true)
  }
}

@Composable
private fun NoResults(query: String) {
  RoleText(
    stringResource(R.string.no_results_for, query),
    WSTokens.Role.body,
    Modifier.fillMaxWidth().padding(WSTokens.Space.lg),
    tone = WSTokens.Color.ink2,
    align = androidx.compose.ui.text.style.TextAlign.Center,
  )
}

/** Every track, the newest first, as a list with Play and Shuffle, as the iOS app's `TracksView`. */
@Composable
fun TracksScreen(onBack: () -> Unit) {
  Pushed(stringResource(R.string.tracks), onBack) { bars ->
    Catalog { all ->
      Page(bars) { trackSection(all, band = false, actions = true) }
    }
  }
}

/** Every artist, as a grid of their pictures, each the way to its page. */
@Composable
fun ArtistsScreen(onBack: () -> Unit) {
  val music = LocalMusic.current
  Pushed(stringResource(R.string.artists), onBack) { bars ->
    Catalog { all ->
      val direction = LocalLayoutDirection.current
      LazyVerticalGrid(
        GridCells.Adaptive(WSTokens.Figure.card),
        contentPadding = PaddingValues(
          start = bars.calculateStartPadding(direction) + WSTokens.Space.pageMargin,
          top = bars.calculateTopPadding() + WSTokens.Space.md,
          end = bars.calculateEndPadding(direction) + WSTokens.Space.pageMargin,
          bottom = bars.calculateBottomPadding() + WSTokens.Space.xl,
        ),
        horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
        verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
      ) {
        items(music.catalog.artists(all), key = { it.id }) { Box(contentAlignment = Alignment.TopCenter) { ArtistTile(it) } }
      }
    }
  }
}

/**
 * An artist, as the iOS app's `ArtistView`: their picture behind their name, Play and Shuffle;
 * Featured; Tracks, each with the year and whoever else; About, their bio; and Collaborators.
 */
@Composable
fun ArtistScreen(slug: String, onBack: () -> Unit) {
  val music = LocalMusic.current
  val artists by music.catalog.artists.collectAsStateWithLifecycle()
  val artist = artists.firstOrNull { it.slug == slug }
  Pushed(artist?.name.orEmpty(), onBack, artist?.siteUrl(music.site)) { bars ->
    Catalog { all ->
      if (artist == null) {
        Page(bars) { item { Quiet(stringResource(R.string.no_such_artist)) } }
        return@Catalog
      }
      val list = all.filter { t -> t.artists.any { it.id == artist.id } }
      val featured = list.filter { it.featured }
      val with = music.catalog.artists(list).filter { it.slug != artist.slug }
      Page(bars) {
        item(key = "head") { ArtistHead(artist, list) }
        if (featured.isNotEmpty()) item(key = "featured") { Spaced { MusicSection(stringResource(R.string.featured)) { FeaturedShelf(featured) } } }
        item(key = "tracks") { Spaced { MusicSection(stringResource(R.string.tracks)) { TrackList(list, artist) } } }
        if (artist.bio.isNotBlank()) {
          item(key = "about") {
            Spaced {
              MusicSection(stringResource(R.string.about)) {
                RoleText(artist.bio, WSTokens.Role.body, Modifier.padding(horizontal = WSTokens.Space.pageMargin))
              }
            }
          }
        }
        if (with.isNotEmpty()) item(key = "with") { Spaced { MusicSection(stringResource(R.string.collaborators)) { ArtistShelf(with) } } }
      }
    }
  }
}

@Composable
private fun Spaced(content: @Composable () -> Unit) {
  Box(Modifier.padding(top = WSTokens.Space.xl)) { content() }
}

/** An artist's picture, whole, with their name over its foot, the name coming in with it, Play and Shuffle beneath. */
@Composable
private fun ArtistHead(artist: Artist, list: List<Track>) {
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  val picture by rememberRemoteImage(artist.picture)
  val shown = arrival(picture)
  Column(Modifier.padding(horizontal = WSTokens.Space.pageMargin).padding(top = WSTokens.Space.sm), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    CompositionLocalProvider(LocalDarkAppearance provides true) {
      Box(Modifier.squareFrame().clip(shape)) {
        MediaArt(artist.picture, artist.id, Modifier.matchParentSize(), picture = picture)
        Box(Modifier.matchParentSize().alpha(shown).background(Brush.verticalGradient(0.5f to Color.Transparent, 1f to WSTokens.Color.scrim.color)))
        RoleText(artist.name, WSTokens.Role.title, Modifier.align(Alignment.BottomStart).padding(WSTokens.Space.md).alpha(shown), tone = WSTokens.Color.accentInk)
      }
    }
    PlayActions(list)
  }
}

/** One genre, laid out as all of Music is: its featured cards with Shuffle beneath, Artists, and Tracks as a list. */
@Composable
fun GenreScreen(slug: String, onBack: () -> Unit) {
  val music = LocalMusic.current
  val genres by music.catalog.genres.collectAsStateWithLifecycle()
  val genre = genres.firstOrNull { it.slug == slug }
  Pushed(genre?.name.orEmpty(), onBack, genre?.siteUrl(music.site)) { bars ->
    Catalog { all ->
      if (genre == null) {
        Page(bars) { item { Quiet(stringResource(R.string.no_such_genre)) } }
        return@Catalog
      }
      val list = all.filter { it.genre?.id == genre.id }
      val artists = music.catalog.artists(list)
      Page(bars) {
        item(key = "head") { Box(Modifier.padding(top = WSTokens.Space.md)) { MusicHead(list.filter { it.featured }, list, favorites = false) } }
        if (artists.isNotEmpty()) item(key = "artists") { Spaced { MusicSection(stringResource(R.string.artists)) { ArtistShelf(artists) } } }
        trackSection(list, band = false)
      }
    }
  }
}

/** The listener's favorites, the latest kept first, with Play and Shuffle, as the iOS app's `FavoritesView`. */
@Composable
fun FavoritesScreen(onBack: () -> Unit) {
  val music = LocalMusic.current
  val kept by music.favorites.list.collectAsStateWithLifecycle()
  Pushed(stringResource(R.string.favorites), onBack) { bars ->
    Catalog { all ->
      val list = kept.mapNotNull { id -> all.firstOrNull { it.id == id } }
      Page(bars) {
        if (list.isEmpty()) {
          item { Box(Modifier.padding(top = WSTokens.Space.lg)) { Quiet(stringResource(R.string.no_favorites)) } }
        } else {
          item { Box(Modifier.padding(vertical = WSTokens.Space.md)) { MusicSection(stringResource(R.string.favorites), aside = { PlayActions(list) }) { TrackList(list) } } }
        }
        if (!music.signedIn()) {
          item {
            RoleText(
              stringResource(R.string.favorites_sign_in),
              WSTokens.Role.subhead,
              Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.md),
              tone = WSTokens.Color.ink3,
            )
          }
        }
      }
    }
  }
}
