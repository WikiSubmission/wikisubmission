import SwiftUI
import WSTokens

/// Music, set as the Quran tab is (docs/Features/music.md), opening on the backdrop in the rose:
/// the featured tracks as cards that swipe, Favorites and Shuffle in glass beneath them; then
/// Genres as a row of glass and Artists as a row of pictures under a heading that is the way to all
/// of them; and last, since it is as long as the room, every track as a list, the newest first. The
/// search in its bar, its field standing under the title while it is open, finds tracks and
/// artists across the catalog by name, each word typed somewhere in them. One player serves the whole app, so a track plays on from room to
/// room. A link to a track opens here (`Router.pendingMusic`): the track in the player from every
/// track, Now Playing open, as the site's track page.
struct MusicHome: View {
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @State private var query = ""
  private let music = Music.shared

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
      // A new page for each change of the words, so it opens at its head.
      .id(words)
    }
    .pageBackground()
    .barSearch(text: $query, isOpen: Bindable(router).musicSearching, prompt: "Tracks and artists")
    .navigationTitle("Music")
    .task { await music.load() }
    // Read again each time the tab comes into view, so a track published since shows.
    .onAppear { Task { await music.engaged() } }
    .task(id: router.pendingMusic) { await takeLink() }
    .refreshable { await music.load(again: true) }
  }

  /// The page's sections, as the Quran tab's are, alternating between the page and the band: the
  /// head (`MusicHead`), the featured tracks as cards with Favorites and Shuffle beneath; then
  /// Genres (`GenreRow`) and Artists, a row each, Artists' heading the way to all of them; and
  /// every track, the newest first, as a list (`TrackList`).
  @ViewBuilder
  private func sections(_ all: [Track]) -> some View {
    let genres = music.genres(in: all)
    let artists = music.artists(in: all)
    MusicHead(featured: all.filter(\.featured), tracks: all)
      .pageSection(band: false)
    if !genres.isEmpty {
      MusicSection("Genres") { GenreRow(genres: genres) }
        .pageSection(band: true)
    }
    if !artists.isEmpty {
      MusicSection("Artists", more: { router.show(.artists) }) { ArtistShelf(artists: artists) }
        .pageSection(band: genres.isEmpty)
    }
    MusicSection("Tracks") { TrackList(tracks: all) }
      .pageSection(band: genres.isEmpty == artists.isEmpty)
  }

  /// A link to a track, once the catalog is read. A track already in the player, as one kept from
  /// the last launch, stays where it is, as on the site.
  private func takeLink() async {
    guard let route = router.pendingMusic else { return }
    await music.load()
    guard let all = music.tracks.value else { return }
    var found: (track: Track, list: [Track])?
    if case .track(let slug) = route {
      if let track = all.first(where: { $0.answers(to: slug) }) {
        found = (track, all)
      } else if let track = await music.unlisted(slug) {
        found = (track, [track])
      }
    }
    // Cleared only now: this task is keyed on it, and clearing it first would cancel the read.
    guard !Task.isCancelled else { return }
    router.pendingMusic = nil
    query = ""
    router.musicSearching = false
    guard let (track, list) = found else { return }
    if player.current?.id != track.id { Music.play(track, in: list, on: player) }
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
