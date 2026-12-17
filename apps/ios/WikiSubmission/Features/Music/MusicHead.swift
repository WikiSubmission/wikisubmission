import SwiftUI
import WSTokens

/// The head of a Music page, as the Quran tab opens (`QuranHead`): under the title Featured, the
/// featured tracks as a row of
/// cards that swipes, close together, each the width of the page less a little so the next shows
/// at the edge; then the ways in that need no choosing, in glass: Favorites, on all of Music, and
/// Shuffle, every track in an order of chance. The site's Music page opens the same (`MusicHead`).
struct MusicHead: View {
  let featured: [Track]
  let tracks: [Track]
  /// Whether Favorites stands: all of Music, not a genre's page.
  var favorites = true
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @Environment(\.pageMargin) private var margin
  @Environment(\.screenWidth) private var screenWidth

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      if !featured.isEmpty {
        // Named as the sections beneath it are, in their title's type.
        Text("Featured").role(WSTokens.Role.title).foregroundStyle(WSTokens.Color.ink1)
          .accessibilityAddTraits(.isHeader)
          .pageMargins()
        ScrollView(.horizontal) {
          HStack(spacing: WSTokens.Space.sm) {
            ForEach(featured) { track in
              FeaturedCard(track: track, list: featured)
                // Nearly the width on a phone held upright; wider screens set them as the site's
                // featured row does, three or four across (`tiles`).
                .containerRelativeFrame(.horizontal) { length, _ in
                  guard screenWidth != .narrow else { return length - WSTokens.Space.lg }
                  let share = ShelfSize.tiles.share(screenWidth)
                  return (length - WSTokens.Space.sm * (share.rounded(.up) - 1)) / share
                }
            }
          }
          .scrollTargetLayout()
        }
        .contentMargins(.horizontal, margin, for: .scrollContent)
        .scrollIndicators(.hidden)
        // The glass's lift is not cut at the row's edges.
        .scrollClipDisabled()
      }
      let playable = tracks.filter { $0.audioURL != nil }
      if favorites || playable.count > 1 {
        // A row that sits whole where it fits and scrolls where it does not, each label whole.
        BookRow(history: false) {
          if favorites {
            Button("Favorites", systemImage: "heart") { router.show(.favorites) }
              .glassAction(size: .small)
          }
          if playable.count > 1, let first = playable.randomElement() {
            Button("Shuffle", systemImage: "shuffle") {
              Music.play(first, in: playable, shuffle: true, on: player)
            }
            .glassAction(size: .small)
          }
        }
      }
    }
  }
}

/// A featured track on its card, as the Quran tab's day card stands (`DailyCard`): its artwork
/// fills the card, shaded toward its foot; a card without artwork is its tone over its pixels,
/// unshaded, with a note at its top trailing corner. The title and who it is by, under a clear
/// capsule reading Playing while it plays; otherwise none, since every card here is featured.
/// The card itself is the press, with no Play of its own: it plays the featured tracks on from
/// it, or plays and pauses the one already playing, as the site's card does; held, it offers the
/// track's menu (`TrackMenu`).
struct FeaturedCard: View {
  let track: Track
  let list: [Track]
  @Environment(Player.self) private var player

  private var live: Bool { player.current?.id == track.id }

  var body: some View {
    let playing = live && player.isPlaying
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      if playing {
        Text("Playing")
          .role(WSTokens.Role.caption, weight: .semibold)
          .padding(.horizontal, WSTokens.Space.sm)
          .padding(.vertical, WSTokens.Space.xs / 2)
          .mediaGlass(in: Capsule())
      }
      VStack(alignment: .leading, spacing: WSTokens.Space.xs / 2) {
        Text(verbatim: track.title)
          .role(WSTokens.Role.title)
          .lineLimit(2)
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityAddTraits(.isHeader)
        Text(verbatim: track.credit)
          .role(WSTokens.Role.subhead)
          .opacity(0.78)
          .lineLimit(1)
      }
    }
    .foregroundStyle(WSTokens.Color.accentInk)
    .padding(WSTokens.Space.md + WSTokens.Space.xs)
    .frame(maxWidth: .infinity, alignment: .bottomLeading)
    .frame(height: WSTokens.Figure.hero, alignment: .bottomLeading)
    .background { art }
    .overlay(alignment: .topTrailing) {
      if track.artwork == nil {
        Image(systemName: "music.note")
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.accentInk)
          .padding(WSTokens.Space.md + WSTokens.Space.xs)
          .accessibilityHidden(true)
      }
    }
    .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .environment(\.colorScheme, .dark)
    .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .onTapGesture {
      Haptics.play(.press)
      if live { player.toggle() } else { Music.play(track, in: list, on: player) }
    }
    .contextMenu { TrackMenu(track: track) }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
    .accessibilityHint(playing ? "Pauses" : "Plays")
  }

  /// The artwork filling the card over its tone, shaded toward its foot for the words; where it
  /// has none, the tone's pixels with no shade.
  private var art: some View {
    ChapterTile.tone(seed: track.id)
      .overlay {
        if track.artwork == nil { TileField(tone: ChapterTile.tone(seed: track.id), seed: track.id) }
      }
      .overlay {
        RemoteImage(url: track.artwork, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
          if let image = phase.image { image.resizable().scaledToFill().transition(.opacity) }
        }
      }
      .overlay {
        if track.artwork != nil { DailyArt.foot }
      }
      .clipped()
      .accessibilityHidden(true)
  }
}

/// Tracks as the Quran tab sets its suras (`ChapterGrid`): compact rows, six to a column,
/// filled a column at a time and scrolling a column at a time, the columns wide enough for a
/// title on one line, so every row is one height and the columns' rows stand level; each its
/// artwork, its title and who it is by; a press plays it and the list on from it, a press on the
/// one playing plays or pauses it, and a row held offers its menu (`TrackMenu`). The site's
/// `TrackShelf` is the same.
struct TrackShelf: View {
  let tracks: [Track]
  @Environment(Player.self) private var player

  var body: some View {
    RowShelf(items: tracks, rows: 6, size: .cards) { track in
      Button {
        if player.current?.id == track.id { player.toggle() } else { Music.play(track, in: tracks, on: player) }
      } label: {
        TrackRow(track: track, compact: true)
      }
      .buttonStyle(.plain)
      .contextMenu { TrackMenu(track: track) }
    }
  }
}

/// Genres as the tracks above them are set, in columns as wide: compact rows, four to a column,
/// each a small tile on its tone inside its rim (`artworkEdge`), its name and how many tracks it
/// holds, the way to its page.
struct GenreRows: View {
  let genres: [GenreCount]
  @Environment(Router.self) private var router

  var body: some View {
    RowShelf(items: genres, size: .cards) { item in
      Button { router.show(.genre(item.genre.slug)) } label: {
        HStack(spacing: WSTokens.Space.sm) {
          TileField(tone: ChapterTile.tone(seed: item.genre.id), seed: item.genre.id)
            .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
            .artworkEdge(radius: WSTokens.Radius.control)
            .accessibilityHidden(true)
          VStack(alignment: .leading, spacing: 2) {
            Text(item.genre.name).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
            Text(item.tracks == 1 ? "1 track" : "\(item.tracks) tracks")
              .role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
          }
          .lineLimit(1)
          Spacer(minLength: 0)
        }
        // A row's own height, as a track's row keeps its own (`RowShelf` adds none).
        .padding(.vertical, WSTokens.Space.xs)
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
    }
  }
}
