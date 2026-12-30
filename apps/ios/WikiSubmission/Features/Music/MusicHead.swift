import SwiftUI
import WSTokens

/// The head of a Music page, its row of cards as the Quran tab's (`TodayRow`): under the title Featured, the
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
/// unshaded, with a note at its top trailing corner. While its artwork loads the card is the plain
/// fill, with no shade and no words, which come in with the picture (`PictureFill`). The title and who it is by, under a clear
/// capsule reading Playing while it plays; otherwise none, since every card here is featured.
/// The card itself is the press, with no Play of its own: it plays the featured tracks on from
/// it, the one already playing from its start again, as the site's card does; held, it offers the
/// track's menu (`TrackMenu`).
struct FeaturedCard: View {
  let track: Track
  let list: [Track]
  @Environment(Player.self) private var player
  /// The artwork shows; one the phone already holds does from the first, with no fade.
  @State private var shown: Bool
  @State private var failed = false

  init(track: Track, list: [Track]) {
    self.track = track
    self.list = list
    _shown = State(initialValue: track.artwork.flatMap(RemoteImages.held) != nil)
  }

  private var live: Bool { player.current?.id == track.id }
  /// It stands on its artwork, there or on its way; else on its tone.
  private var pictured: Bool { track.artwork != nil && !failed }

  var body: some View {
    let playing = live && player.isPlaying
    let waiting = pictured && !shown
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
    .opacity(waiting ? 0 : 1)
    .padding(WSTokens.Space.md + WSTokens.Space.xs)
    .frame(maxWidth: .infinity, alignment: .bottomLeading)
    .frame(maxHeight: .infinity, alignment: .bottomLeading)
    .aspectRatio(WSTokens.Aspect.artwork, contentMode: .fit)
    .background { art(waiting: waiting) }
    .animation(.easeOut(duration: WSTokens.Motion.settle), value: waiting)
    .overlay(alignment: .topTrailing) {
      if !pictured {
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
      Music.play(track, in: list, on: player)
    }
    .contextMenu { TrackMenu(track: track) }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
    .accessibilityHint("Plays")
  }

  /// The artwork filling the card, shaded toward its foot for the words; where it has none, the
  /// tone's pixels with no shade.
  private func art(waiting: Bool) -> some View {
    Color.clear
      .overlay {
        PictureFill(url: track.artwork, tone: ChapterTile.tone(seed: track.id), seed: track.id) { picture in
          shown = picture
          failed = !picture
        }
      }
      .overlay {
        if pictured { DailyArt.foot.opacity(waiting ? 0 : 1) }
      }
      .clipped()
      .accessibilityHidden(true)
  }
}

/// Genres as one row of glass, each the way to its page, as Favorites and Shuffle stand above them,
/// so the tracks beneath are never far down.
struct GenreRow: View {
  let genres: [Track.Genre]
  @Environment(Router.self) private var router

  var body: some View {
    BookRow(history: false) {
      ForEach(genres) { genre in
        Button { router.show(.genre(genre.slug)) } label: { Text(verbatim: genre.name) }
          .glassAction(size: .small)
      }
    }
  }
}
