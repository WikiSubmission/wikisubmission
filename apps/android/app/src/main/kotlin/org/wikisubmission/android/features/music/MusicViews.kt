package org.wikisubmission.android.features.music

import android.content.Context
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.download
import org.wikisubmission.android.design.TileField
import org.wikisubmission.android.design.arrival
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.design.MenuWidth
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.Remote
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.SectionHeader
import org.wikisubmission.android.design.rememberRemoteImage
import org.wikisubmission.android.features.account.AvatarArt
import org.wikisubmission.android.features.account.AvatarTone
import org.wikisubmission.android.features.account.monogram
import org.wikisubmission.android.features.communities.shareLink
import org.wikisubmission.android.features.player.Player
import org.wikisubmission.android.features.player.PlayState
import org.wikisubmission.android.features.player.clock
import org.wikisubmission.tokens.LocalDarkAppearance
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** What Music's screens share: the catalog, the favorites, the one player, the site's address and the ways on. */
class MusicPlace(
  val catalog: MusicCatalog,
  val favorites: Favorites,
  val player: Player,
  val site: String,
  val signedIn: () -> Boolean,
  val onArtist: (String) -> Unit = {},
  val onGenre: (String) -> Unit = {},
  val onTracks: () -> Unit = {},
  val onArtists: () -> Unit = {},
  val onFavorites: () -> Unit = {},
) {
  /** Plays `track` from the list it was chosen in, the list on from it; `shuffle` sets shuffle, else it stays. */
  fun play(track: Track, list: List<Track>, shuffle: Boolean? = null) {
    val items = list.mapNotNull { it.item }
    val start = items.indexOfFirst { it.id == track.id }
    if (start < 0) return
    player.play(items, start, shuffle = shuffle)
  }
}

val LocalMusic = compositionLocalOf<MusicPlace> { error("Music is provided by its room") }

/** The id of the track in the player, for the rows that light it. */
@Composable
private fun playingId(): String? {
  val now by LocalMusic.current.player.now.collectAsStateWithLifecycle()
  return now.current?.id
}

@Composable
private fun playState(): PlayState {
  val now by LocalMusic.current.player.now.collectAsStateWithLifecycle()
  return now
}

/**
 * Artwork, the plain fill and nothing else while it loads, as the iOS app's `PictureFill`; where
 * there is none, or it failed, a tone read from the seed with its drifting dots and a note: the
 * same tone for the track on the site and in the app. What waits on the picture reads it first and
 * passes it (`picture`).
 */
@Composable
fun MediaArt(
  url: String?,
  seed: String,
  modifier: Modifier = Modifier,
  note: Dp? = null,
  moving: Boolean = true,
  picture: Remote = rememberRemoteImage(url).value,
) {
  val made = picture == Remote.Failed
  val tone = seedTone(seed)
  val shown = arrival(picture)
  Box(modifier.background((if (made) tone else WSTokens.Color.fill).color), contentAlignment = Alignment.Center) {
    if (made) TileField(tone, seed, Modifier.matchParentSize(), moving)
    (picture as? Remote.Loaded)?.let { Image(it.image, contentDescription = null, Modifier.fillMaxSize().alpha(shown), contentScale = ContentScale.Crop) }
    if (made && note != null) {
      Icon(painterResource(R.drawable.music_note), contentDescription = null, Modifier.size(note), tint = WSTokens.Color.accentInk.color)
    }
  }
}

/** A track's artwork at a row's size, inside its rim. */
@Composable
fun Artwork(track: Track, size: Dp = WSTokens.Space.hit) {
  val shape = RoundedCornerShape(WSTokens.Radius.control)
  MediaArt(
    track.artwork,
    track.id,
    Modifier.size(size).clip(shape).border(WSTokens.hairline, WSTokens.Color.hairline1.color, shape),
    note = size * NOTE_SHARE,
    // A row's small artwork stands still, as a list of moving squares would only be noise.
    moving = size > WSTokens.Space.hitLg,
  )
}

/**
 * A track in a list, as Apple Music lists one: artwork, its title (NEW by it for a week from
 * its release) with who it is by beneath, and its length; the track in the player is lit.
 * On an artist's page (`artist`) the line is the year and whoever else.
 */
@Composable
fun TrackRow(track: Track, artist: Artist? = null, menuRoom: Boolean = false) {
  val live = playingId() == track.id
  val shape = RoundedCornerShape(WSTokens.Radius.control)
  Row(
    Modifier.fillMaxWidth()
      .clip(shape)
      .background(if (live) WSTokens.Color.accentWash.color else Color.Transparent)
      .semantics(mergeDescendants = true) { selected = live }
      .padding(vertical = WSTokens.Space.xs),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Artwork(track)
    TrackWords(track, line(track, artist), live, Modifier.weight(1f))
    track.duration?.let { RoleText(clock(it), WSTokens.Role.subhead, tone = if (live) WSTokens.Color.accent else WSTokens.Color.ink3, maxLines = 1) }
    if (menuRoom) Spacer(Modifier.width(WSTokens.Space.hitSm))
  }
}

/**
 * The title over who it is by, NEW beside the title where both fit whole; where the title needs
 * the whole line, NEW leads the line beneath.
 */
@Composable
private fun TrackWords(track: Track, credit: String, live: Boolean, modifier: Modifier = Modifier) {
  val new = track.isNew()
  Layout(
    content = {
      RoleText(track.title, WSTokens.Role.label, tone = if (live) WSTokens.Color.accent else WSTokens.Color.ink1, maxLines = 1)
      RoleText(credit, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1)
      if (new) {
        RoleText(
          stringResource(R.string.new_badge),
          WSTokens.Role.caption,
          Modifier.clip(CircleShape).background(WSTokens.Color.tinted.color).padding(horizontal = WSTokens.Space.xs),
          tone = WSTokens.Color.accentInk,
          weight = FontWeight.SemiBold,
          maxLines = 1,
        )
      }
    },
    modifier = modifier,
  ) { measurables, constraints ->
    val width = constraints.maxWidth
    val gap = WSTokens.Space.xs.roundToPx()
    val between = (WSTokens.Space.xs / 3).roundToPx()
    val loose = constraints.copy(minWidth = 0, minHeight = 0)
    val badge = measurables.getOrNull(2)?.measure(loose)
    val taken = badge?.let { it.width + gap } ?: 0
    val beside = badge != null && measurables[0].maxIntrinsicWidth(constraints.maxHeight) + taken <= width
    val led = if (beside) 0 else taken
    val title = measurables[0].measure(loose)
    val line = measurables[1].measure(loose.copy(maxWidth = (width - led).coerceAtLeast(0)))
    val head = maxOf(title.height, if (beside) badge!!.height else 0)
    val foot = maxOf(line.height, if (beside) 0 else badge?.height ?: 0)
    layout(width, head + between + foot) {
      title.placeRelative(0, (head - title.height) / 2)
      line.placeRelative(led, head + between + (foot - line.height) / 2)
      badge?.let {
        if (beside) it.placeRelative(title.width + gap, (head - it.height) / 2)
        else it.placeRelative(0, head + between + (foot - it.height) / 2)
      }
    }
  }
}

@Composable
private fun line(track: Track, artist: Artist?): String {
  if (artist == null) return track.credit
  val others = track.artists.filter { it.slug != artist.slug }
  val with = if (others.isEmpty()) null else stringResource(R.string.with_artists, Track.creditLine(others.map { it.name }))
  return listOfNotNull(track.year, with).joinToString(", ")
}

/**
 * What a track held, or its row's menu, offers, as the iOS app's `TrackMenu`: Play Next, Favorite
 * or Remove, each artist's page, Download, and Share with its address on the site.
 */
@Composable
fun TrackMenu(track: Track, open: Boolean, onClose: () -> Unit, trailing: Boolean = false) {
  val music = LocalMusic.current
  val context = LocalContext.current
  val haptics = LocalHapticFeedback.current
  val favorites by music.favorites.list.collectAsStateWithLifecycle()
  val on = track.id in favorites
  val playing = playingId()
  val subject = stringResource(R.string.track_by, track.title, track.credit)
  Popover(open, onClose = onClose, width = MenuWidth, trailing = trailing) {
    if (playing != track.id) {
      track.item?.let { item ->
        MenuRow(stringResource(R.string.play_next), R.drawable.play_next_glyph, onClick = {
          onClose()
          music.player.playNext(item)
        })
      }
    }
    MenuRow(stringResource(if (on) R.string.remove_favorite else R.string.favorite), if (on) R.drawable.favorite else R.drawable.favorite_outline, onClick = {
      onClose()
      haptics.performHapticFeedback(if (on) HapticFeedbackType.SegmentTick else HapticFeedbackType.Confirm)
      music.favorites.set(track.id, !on)
    })
    for (artist in track.artists) {
      MenuRow(if (track.artists.size == 1) stringResource(R.string.go_to_the_artist) else stringResource(R.string.go_to_artist, artist.name), R.drawable.person, onClick = {
        onClose()
        music.onArtist(artist.slug)
      })
    }
    track.audio?.let { audio ->
      MenuRow(stringResource(R.string.download), R.drawable.download_glyph, onClick = {
        onClose()
        context.download(audio, track.title, track.fileName)
      })
    }
    MenuRow(stringResource(R.string.share), R.drawable.share, onClick = {
      onClose()
      context.shareLink(track.siteUrl(music.site), subject)
    })
  }
}

/** A track's press: a tap plays it from its start, the one playing too, as on iOS; held, it offers its menu. */
@Composable
private fun TrackPress(track: Track, list: List<Track>, content: @Composable () -> Unit) {
  val music = LocalMusic.current
  var menu by remember { mutableStateOf(false) }
  Box(
    Modifier.combinedClickable(
      role = Role.Button,
      onLongClick = { menu = true },
      onClick = { music.play(track, list) },
    ),
  ) {
    content()
    TrackMenu(track, menu, onClose = { menu = false })
  }
}

/** Genres as one row of glass, each the way to its page, as the iOS app's `GenreRow`. */
@Composable
fun GenreRow(genres: List<Genre>) {
  val music = LocalMusic.current
  Row(
    Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = WSTokens.Space.pageMargin),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    for (genre in genres) GlassAction(genre.name, null, { music.onGenre(genre.slug) })
  }
}

/** An artist: their picture round, on the plain fill while it loads, else the monogram the site draws for them (`AvatarArt`), their name beneath. */
@Composable
fun ArtistTile(artist: Artist, modifier: Modifier = Modifier) {
  val music = LocalMusic.current
  val size = WSTokens.Figure.card
  Column(
    modifier.width(size).clickable(role = Role.Button, onClickLabel = artist.name) { music.onArtist(artist.slug) },
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
  ) {
    Box(Modifier.size(size).clip(CircleShape), contentAlignment = Alignment.Center) {
      val image by rememberRemoteImage(artist.picture)
      val shown = arrival(image)
      when (val picture = image) {
        is Remote.Loaded -> Image(picture.image, contentDescription = null, Modifier.fillMaxSize().alpha(shown), contentScale = ContentScale.Crop)
        Remote.Loading -> Box(Modifier.fillMaxSize().background(WSTokens.Color.fill.color))
        Remote.Failed -> AvatarArt(AvatarTone.picked(artist.name), monogram(artist.name), size)
      }
    }
    // A name of one word keeps to one line and reaches into the gap on either side: held to the
    // picture's width, a long one broke in the middle of the word.
    RoleText(
      artist.name,
      WSTokens.Role.subhead,
      Modifier.requiredWidth(size + WSTokens.Space.xs * 2),
      align = TextAlign.Center,
      maxLines = if (' ' in artist.name) 2 else 1,
    )
  }
}

/** Artists as a row of their pictures. */
@Composable
fun ArtistShelf(artists: List<Artist>) {
  LazyRow(
    contentPadding = PaddingValues(horizontal = WSTokens.Space.pageMargin),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
  ) {
    items(artists, key = { it.id }) { ArtistTile(it) }
  }
}

/**
 * A list's two actions, as the iOS app's `PlayActions`: Play from the first track, the one that
 * leads, and Shuffle. While one of its tracks is in the player Play steps aside, since the mini
 * player already pauses and resumes it.
 */
@Composable
fun PlayActions(tracks: List<Track>) {
  val music = LocalMusic.current
  val playable = tracks.filter { it.audio != null }
  val first = playable.firstOrNull() ?: return
  val here = tracks.any { it.id == playingId() }
  Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
    if (!here) {
      Box(
        Modifier.size(WSTokens.Space.hitSm).clip(CircleShape).background(WSTokens.Color.tinted.color)
          .clickable(role = Role.Button, onClickLabel = stringResource(R.string.play)) { music.play(first, playable, shuffle = false) },
        contentAlignment = Alignment.Center,
      ) {
        Icon(painterResource(R.drawable.play_glyph), contentDescription = stringResource(R.string.play), Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.accentInk.color)
      }
    }
    if (playable.size > 1) {
      GlassAction(null, R.drawable.shuffle_glyph, { music.play(playable.random(), playable, shuffle = true) }, description = stringResource(R.string.shuffle))
    }
  }
}

/**
 * A section of a Music page, as the iOS app's `MusicSection`: its title, the way to all of it where
 * it leads to more, what stands at its trailing end, and what it holds.
 */
@Composable
fun MusicSection(title: String, more: (() -> Unit)? = null, aside: (@Composable () -> Unit)? = null, content: @Composable () -> Unit) {
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    SectionHeader(title, more = more, trailing = aside?.let { { it() } })
    content()
  }
}

/**
 * Tracks as a list, each a press that plays it and the list on from it, its menu at the trailing
 * end, as the iOS app's `TrackList`.
 */
@Composable
fun TrackList(tracks: List<Track>, artist: Artist? = null) {
  Column(Modifier.padding(horizontal = WSTokens.Space.pageMargin)) {
    for (track in tracks) ListedTrack(track, tracks, artist)
  }
}

/**
 * Tracks under their title as items of a page's own list, a row to an item, for a list as long as
 * all of Music, where only the rows on screen are drawn: on the band where `band` asks, as a
 * `PageSection` stands.
 */
fun LazyListScope.trackSection(tracks: List<Track>, band: Boolean, actions: Boolean = false) {
  @Composable
  fun ground() = if (band) Modifier.background(WSTokens.Color.band.color) else Modifier
  item(key = "tracks") {
    Box(ground().padding(top = WSTokens.Space.lg, bottom = WSTokens.Space.md)) {
      SectionHeader(stringResource(R.string.tracks), trailing = if (actions) ({ PlayActions(tracks) }) else null)
    }
  }
  items(tracks, key = { "track-${it.id}" }) { track ->
    Box(ground().padding(horizontal = WSTokens.Space.pageMargin)) { ListedTrack(track, tracks) }
  }
  item(key = "tracks-foot") { Spacer(ground().fillMaxWidth().height(WSTokens.Space.lg)) }
}

/** A track in a list: its row, its menu over the trailing end, and a hairline to the one after. */
@Composable
private fun ListedTrack(track: Track, tracks: List<Track>, artist: Artist? = null) {
  var menu by remember { mutableStateOf(false) }
  Box {
    TrackPress(track, tracks) { TrackRow(track, artist = artist, menuRoom = true) }
    Box(Modifier.align(Alignment.CenterEnd)) {
      Box(
        Modifier.size(WSTokens.Space.hitSm, WSTokens.Space.hit).clickable(role = Role.Button) { menu = true },
        contentAlignment = Alignment.Center,
      ) {
        Icon(painterResource(R.drawable.more_horiz), contentDescription = stringResource(R.string.more_for, track.title), Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
      }
      TrackMenu(track, menu, onClose = { menu = false }, trailing = true)
    }
    if (track.id != tracks.last().id) {
      Box(
        Modifier.align(Alignment.BottomStart).padding(start = WSTokens.Space.hit + WSTokens.Space.md)
          .fillMaxWidth().height(WSTokens.hairline).background(WSTokens.Color.hairline2.color),
      )
    }
  }
}

/** The featured tracks, or an artist's, as a row of artwork; a track pressed plays on through the row. */
@Composable
fun FeaturedShelf(tracks: List<Track>) {
  val live = playingId()
  LazyRow(
    contentPadding = PaddingValues(horizontal = WSTokens.Space.pageMargin),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
  ) {
    items(tracks, key = { it.id }) { track ->
      TrackPress(track, tracks) {
        Column(Modifier.width(WSTokens.Figure.section * TILE_SHARE), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
          val shape = RoundedCornerShape(WSTokens.Radius.card)
          MediaArt(
            track.artwork,
            track.id,
            Modifier.fillMaxWidth().aspectRatio(WSTokens.Aspect.artwork).clip(shape).border(WSTokens.hairline, WSTokens.Color.hairline1.color, shape),
            note = WSTokens.Space.xl,
          )
          RoleText(track.title, WSTokens.Role.label, tone = if (live == track.id) WSTokens.Color.accent else WSTokens.Color.ink1, maxLines = 1)
          RoleText(track.credit, WSTokens.Role.subhead, tone = WSTokens.Color.ink3, maxLines = 1)
        }
      }
    }
  }
}

/**
 * The head of a Music page, as the iOS app's `MusicHead`: under the title Featured, the featured
 * tracks as cards that swipe,
 * each the page's width less a step so the next shows at the edge; then Favorites (on all of Music)
 * and Shuffle in glass.
 */
@Composable
fun MusicHead(featured: List<Track>, tracks: List<Track>, favorites: Boolean = true) {
  val music = LocalMusic.current
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    if (featured.isNotEmpty()) {
      // Named as the sections beneath it are, in their title's type.
      SectionHeader(stringResource(R.string.featured))
      BoxWithConstraints(Modifier.fillMaxWidth()) {
        val width = maxWidth - WSTokens.Space.pageMargin * 2 - WSTokens.Space.lg
        val list = rememberLazyListState()
        LazyRow(
          state = list,
          contentPadding = PaddingValues(horizontal = WSTokens.Space.pageMargin),
          horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
        ) {
          items(featured, key = { it.id }) { FeaturedCard(it, featured, Modifier.width(width)) }
        }
      }
    }
    val playable = tracks.filter { it.audio != null }
    if (favorites || playable.size > 1) {
      Row(Modifier.padding(horizontal = WSTokens.Space.pageMargin), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        if (favorites) GlassAction(stringResource(R.string.favorites), R.drawable.favorite_outline, music.onFavorites)
        if (playable.size > 1) GlassAction(stringResource(R.string.shuffle), R.drawable.shuffle_glyph, { music.play(playable.random(), playable, shuffle = true) })
      }
    }
  }
}

/**
 * A featured track on its card, as the iOS app's `FeaturedCard`: its artwork fills the card, shaded
 * toward its foot; a card without artwork is its tone, unshaded, a note at its top trailing corner.
 * While its artwork loads the card is the plain fill, its shade and words coming in with the picture.
 * The title and who it is by, under a clear capsule reading Playing while it plays. The card plays
 * the featured tracks on from it, the one playing from its start again; held, it offers its menu.
 */
@Composable
private fun FeaturedCard(track: Track, list: List<Track>, modifier: Modifier) {
  val music = LocalMusic.current
  val now = playState()
  val live = now.current?.id == track.id
  val playing = live && now.playing
  var menu by remember { mutableStateOf(false) }
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  val ink = WSTokens.Color.accentInk
  val picture by rememberRemoteImage(track.artwork)
  val shown = arrival(picture)
  CompositionLocalProvider(LocalDarkAppearance provides true) {
    Box(
      modifier.aspectRatio(WSTokens.Aspect.artwork).clip(shape)
        .combinedClickable(role = Role.Button, onLongClick = { menu = true }, onClick = { music.play(track, list) }),
    ) {
      MediaArt(track.artwork, track.id, Modifier.matchParentSize(), picture = picture)
      if (picture != Remote.Failed) {
        Box(Modifier.matchParentSize().alpha(shown).background(Brush.verticalGradient(0.3f to Color.Transparent, 0.55f to Color.Black.copy(alpha = 0.35f), 1f to Color.Black.copy(alpha = 0.85f))))
      } else {
        Icon(
          painterResource(R.drawable.music_note),
          contentDescription = null,
          Modifier.align(Alignment.TopEnd).padding(WSTokens.Space.md + WSTokens.Space.xs).size(WSTokens.Icon.lg),
          tint = ink.color,
        )
      }
      Column(
        Modifier.align(Alignment.BottomStart).padding(WSTokens.Space.md + WSTokens.Space.xs).alpha(shown),
        verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
      ) {
        if (playing) {
          RoleText(
            stringResource(R.string.playing),
            WSTokens.Role.caption,
            Modifier.clip(CircleShape).background(Color.White.copy(alpha = CAPSULE)).padding(horizontal = WSTokens.Space.sm, vertical = WSTokens.Space.xs / 2),
            tone = ink,
            weight = FontWeight.SemiBold,
            maxLines = 1,
          )
        }
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2)) {
          RoleText(track.title, WSTokens.Role.title, Modifier.semantics { heading() }, tone = ink, maxLines = 2)
          RoleText(track.credit, WSTokens.Role.subhead, Modifier.alpha(HELD_BACK), tone = ink, maxLines = 1)
        }
      }
      TrackMenu(track, menu, onClose = { menu = false })
    }
  }
}

/** A tone's sheen, white held back, as the tiles take it. */

/** The note's share of a small artwork's side. */
private const val NOTE_SHARE = 0.4f

/** An artwork tile's width against the section figure, as the iOS app's tiles stand. */
private const val TILE_SHARE = 0.8f

private const val CAPSULE = 0.2f
private const val HELD_BACK = 0.78f
