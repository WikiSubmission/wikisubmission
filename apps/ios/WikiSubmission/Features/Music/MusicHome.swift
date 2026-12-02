import SwiftUI
import WSTokens

/// Music, as Apple Music's browse page is set (docs/Rules/ios.md, docs/Features/music.md), opening
/// on the backdrop in the rose: one row that chips turn between Featured, a row of artwork, and
/// Genres, a row of tiles, each the way to its page; Favorites, the listener's own, as a row
/// under a heading that is the way to all of them; Artists as a row of pictures under a heading
/// that is the way to all of them; and Tracks, the newest first, with Play and Shuffle beside the
/// heading. A
/// search field under the title, as Apple Music's, finds tracks and artists across the catalog by
/// name, each word typed somewhere in them. One player serves the whole app, so a track plays on
/// from room to room. A link to a track opens here (`Router.pendingMusic`): the track in the
/// player from every track, Now Playing open, as the site's track page.
struct MusicHome: View {
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @State private var query = ""
  @State private var browse: Browse = .featured
  /// When a chip last switched the row, which the new row's tiles rise in from.
  @State private var switched: Arrival?
  private let music = Music.shared
  private let store = LocalStore.shared

  /// What the first row holds, chosen with its chips.
  enum Browse: Hashable { case featured, genres }

  var body: some View {
    LoadState(state: music.tracks, retry: { await music.load(again: true) }) { all in
      ScrollView {
        VStack(alignment: .leading, spacing: 0) {
          if !words.isEmpty {
            found(all)
          } else if all.isEmpty {
            EmptyState("Nothing is published yet.")
              .pageMargins()
              .padding(.top, WSTokens.Space.md)
          } else {
            sections(all)
          }
        }
        .padding(.bottom, WSTokens.Space.xl)
        .frame(maxWidth: .infinity, alignment: .leading)
        .drawnHead(.echo, hue: WSTokens.Color.tileRose)
      }
      .scrollIndicators(.hidden)
    }
    .pageBackground()
    .navigationTitle("Music")
    .appSearchable(text: $query, prompt: "Tracks and artists")
    .task { await music.load() }
    .task(id: router.pendingMusic) { await takeLink() }
    .refreshable { await music.load(again: true) }
  }

  /// The page's sections, those with something to show, alternating between the page and the
  /// band as the site's do.
  @ViewBuilder
  private func sections(_ all: [Track]) -> some View {
    let featured = all.filter(\.featured)
    let kept = store.contents.favoriteTracks.compactMap { id in all.first { $0.id == id } }
    let genres = music.genres(in: all)
    let artists = music.artists(in: all)
    // Whether each section stands, in the page's order; one's band is how many stand before it.
    let stands = [!featured.isEmpty || !genres.isEmpty, !kept.isEmpty, !artists.isEmpty]
    let band = { (index: Int) in stands.prefix(index).filter { $0 }.count % 2 == 1 }
    if !featured.isEmpty, !genres.isEmpty {
      // One row for both, so the genres cost the page no height of their own; the tiles are one
      // size, so the row changes without the page moving.
      VStack(alignment: .leading, spacing: WSTokens.Space.md) {
        RowChips(
          choices: [
            RowChoice(id: Browse.featured, title: String(localized: "Featured")),
            RowChoice(id: .genres, title: String(localized: "Genres")),
          ],
          chosen: browse
        ) { choice in
          switched = Arrival()
          withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { browse = choice }
        }
        SwitchedRow(choice: browse, arrival: switched) {
          switch browse {
          case .featured: FeaturedShelf(tracks: featured)
          case .genres: GenreShelf(genres: genres)
          }
        }
      }
      .pageSection(band: band(0))
    } else if !featured.isEmpty {
      MusicSection("Featured") { FeaturedShelf(tracks: featured) }
        .pageSection(band: band(0))
    } else if !genres.isEmpty {
      MusicSection("Genres") { GenreShelf(genres: genres) }
        .pageSection(band: band(0))
    }
    if !kept.isEmpty {
      MusicSection("Favorites", more: { router.show(.favorites) }) {
        FeaturedShelf(tracks: Array(kept.prefix(Self.favoritesShown)))
      }
      .pageSection(band: band(1))
    }
    if !artists.isEmpty {
      MusicSection("Artists", more: { router.show(.artists) }) { ArtistShelf(artists: artists) }
        .pageSection(band: band(2))
    }
    MusicSection("Tracks", aside: {
      PlayActions(tracks: all)
    }) {
      TrackList(tracks: all)
    }
    .pageSection(band: band(3))
  }

  /// How many favorites the row holds, as the site's; the rest are on their page.
  private static let favoritesShown = 12

  /// A link to a track, once the catalog is read. A track already in the player, as one kept from
  /// the last launch, stays where it is, as on the site.
  private func takeLink() async {
    guard let route = router.pendingMusic else { return }
    await music.load()
    guard let all = music.tracks.value else { return }
    router.pendingMusic = nil
    query = ""
    guard case .track(let slug) = route, let track = all.first(where: { $0.slug == slug }) else { return }
    if player.current?.id != track.id { Music.play(track, in: all, on: player) }
    if player.current?.id == track.id { player.showsNowPlaying = true }
  }

  private var words: [String] { query.split(whereSeparator: \.isWhitespace).map(String.init) }

  /// What the field finds: the artists whose name holds every word typed, then the tracks whose
  /// title, artists or genre do, as the page sets them.
  @ViewBuilder
  private func found(_ all: [Track]) -> some View {
    let artists = music.artists(in: all).filter { artist in words.allSatisfy { artist.name.localizedStandardContains($0) } }
    let tracks = all.filter { track in
      let text = [track.title, track.credit, track.genre?.name ?? ""].joined(separator: " ")
      return words.allSatisfy { text.localizedStandardContains($0) }
    }
    if artists.isEmpty, tracks.isEmpty {
      ContentUnavailableView.search(text: query)
        .padding(.top, WSTokens.Space.lg)
    } else {
      if !artists.isEmpty {
        MusicSection("Artists") { ArtistShelf(artists: artists) }
          .pageSection(band: false)
      }
      if !tracks.isEmpty {
        MusicSection("Tracks", aside: {
          PlayActions(tracks: tracks)
        }) {
          TrackList(tracks: tracks)
        }
        .pageSection(band: !artists.isEmpty)
      }
    }
  }
}

#Preview { NavigationStack { MusicHome() }.previewEnvironment() }
