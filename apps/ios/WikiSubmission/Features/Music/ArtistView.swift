import SwiftUI
import WSTokens

/// An artist, as Apple Music sets an artist's page: their picture behind their name, Play and
/// Shuffle; Featured, their featured tracks; Tracks, each with the year and whoever else it is
/// by; About, their bio; and Collaborators, the artists they share tracks with.
struct ArtistView: View {
  let slug: String
  private let music = Music.shared
  /// Their picture shows, or the pixels that stand in for it, so the name over it may.
  @State private var settled = false

  var body: some View {
    LoadState(state: music.tracks, retry: { await music.load(again: true) }) { _ in
      if let artist = music.artist(slug) {
        let list = music.tracks(by: artist)
        ScrollView {
          VStack(alignment: .leading, spacing: WSTokens.Space.xl) {
            head(artist, list: list)
            let featured = list.filter(\.featured)
            if !featured.isEmpty {
              MusicSection("Featured") { FeaturedShelf(tracks: featured) }
            }
            MusicSection("Tracks") { TrackList(tracks: list, artist: artist) }
            if !artist.bio.isEmpty {
              MusicSection("About") {
                Text(artist.bio)
                  .role(WSTokens.Role.body)
                  .foregroundStyle(WSTokens.Color.ink1)
                  .pageMargins()
              }
            }
            let with = music.artists(in: list).filter { $0.slug != artist.slug }
            if !with.isEmpty {
              MusicSection("Collaborators") { ArtistShelf(artists: with) }
            }
          }
          .padding(.bottom, WSTokens.Space.xl)
        }
        .scrollIndicators(.hidden)
      } else {
        EmptyState("No such artist.").pageMargins().padding(.top, WSTokens.Space.md).frame(maxHeight: .infinity, alignment: .top)
      }
    }
    .pageBackground()
    .navigationTitle(music.artist(slug)?.name ?? "")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        if let artist = music.artist(slug) { ShareLink(item: artist.siteURL, subject: Text(verbatim: artist.name)) }
      }
    }
    .task { await music.load() }
  }

  /// Their picture whole, the name over it, Play and Shuffle beneath.
  private func head(_ artist: Artist, list: [Track]) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      Color.clear
        .squareFrame()
        .overlay {
          // With no picture, the drifting pixels every cover without one takes.
          PictureFill(url: artist.picture, tone: ChapterTile.tone(seed: artist.id), seed: artist.id) { _ in settled = true }
        }
        // The shade and the name come in with the picture, never over the plain fill.
        .overlay {
          LinearGradient(colors: [.clear, WSTokens.Color.scrim], startPoint: .center, endPoint: .bottom)
            .opacity(settled ? 1 : 0)
        }
        .overlay(alignment: .bottomLeading) {
          Text(artist.name)
            .role(WSTokens.Role.title)
            .foregroundStyle(WSTokens.Color.accentInk)
            .padding(WSTokens.Space.md)
            .opacity(settled ? 1 : 0)
        }
        .animation(.easeOut(duration: WSTokens.Motion.settle), value: settled)
        .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(artist.name)
      PlayActions(tracks: list)
    }
    .pageMargins()
    .padding(.top, WSTokens.Space.sm)
  }
}

/// One genre, laid out as all of Music is, as the site's genre page: its featured tracks as cards
/// with Shuffle beneath (`MusicHead`); Artists; and Tracks, the newest first, as a list.
struct GenreView: View {
  let slug: String
  private let music = Music.shared

  var body: some View {
    LoadState(state: music.tracks, retry: { await music.load(again: true) }) { all in
      if let genre {
        let list = all.filter { $0.genre?.id == genre.id }
        ScrollView {
          VStack(alignment: .leading, spacing: WSTokens.Space.xl) {
            MusicHead(featured: list.filter(\.featured), tracks: list, favorites: false)
            let artists = music.artists(in: list)
            if !artists.isEmpty {
              MusicSection("Artists") { ArtistShelf(artists: artists) }
            }
            MusicSection("Tracks") { TrackList(tracks: list) }
          }
          .padding(.vertical, WSTokens.Space.md)
        }
        .scrollIndicators(.hidden)
      } else {
        EmptyState("No such genre.").pageMargins().padding(.top, WSTokens.Space.md).frame(maxHeight: .infinity, alignment: .top)
      }
    }
    .pageBackground()
    .navigationTitle(genre?.name ?? "")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        if let genre { ShareLink(item: genre.siteURL, subject: Text(verbatim: genre.name)) }
      }
    }
    .task { await music.load() }
  }

  private var genre: Track.Genre? { music.genres.first { $0.slug == slug } }
}

/// The listener's favorites, the latest kept first, with Play and Shuffle: kept on the phone for a
/// guest, with the account once signed in (`Favorites`).
struct FavoritesView: View {
  @Environment(Session.self) private var session
  private let music = Music.shared
  private let store = LocalStore.shared

  var body: some View {
    LoadState(state: music.tracks, retry: { await music.load(again: true) }) { all in
      let list = store.contents.favoriteTracks.compactMap { id in all.first { $0.id == id } }
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.xl) {
          if list.isEmpty {
            Text("No favorites yet. A track held offers Favorite.")
              .role(WSTokens.Role.body)
              .foregroundStyle(WSTokens.Color.ink2)
              .pageMargins()
              .padding(.top, WSTokens.Space.lg)
          } else {
            MusicSection("Favorites", aside: { PlayActions(tracks: list) }) { TrackList(tracks: list) }
          }
          if session.user == nil {
            // A guest's favorites are kept on this phone; the account keeps them everywhere.
            Text("Signing in keeps your favorites on every device.")
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink3)
              .pageMargins()
          }
        }
        .padding(.vertical, WSTokens.Space.md)
      }
      .scrollIndicators(.hidden)
    }
    .pageBackground()
    .navigationTitle("Favorites")
    .navigationBarTitleDisplayMode(.inline)
    .task { await music.load() }
  }
}

#Preview { NavigationStack { FavoritesView() }.previewEnvironment() }

/// Every track, the newest first, as a list with Play and Shuffle: where a link to the site's
/// `/music/tracks` opens.
struct TracksView: View {
  private let music = Music.shared

  var body: some View {
    LoadState(state: music.tracks, retry: { await music.load(again: true) }) { all in
      ScrollView {
        MusicSection("Tracks", aside: { PlayActions(tracks: all) }) { TrackList(tracks: all) }
          .padding(.vertical, WSTokens.Space.md)
      }
      .scrollIndicators(.hidden)
    }
    .pageBackground()
    .navigationTitle("Tracks")
    .navigationBarTitleDisplayMode(.inline)
    .task { await music.load() }
  }
}

/// Every artist, as a grid of their pictures, each the way to its page.
struct ArtistsView: View {
  @Environment(Router.self) private var router
  private let music = Music.shared

  var body: some View {
    LoadState(state: music.tracks, retry: { await music.load(again: true) }) { all in
      ScrollView {
        LazyVGrid(
          columns: [GridItem(.adaptive(minimum: WSTokens.Figure.card), spacing: WSTokens.Space.md, alignment: .top)],
          spacing: WSTokens.Space.lg
        ) {
          ForEach(music.artists(in: all)) { artist in
            Button { router.show(.artist(artist.slug)) } label: { ArtistTile(artist: artist) }
              .cardLink()
          }
        }
        .pageMargins()
        .padding(.vertical, WSTokens.Space.md)
      }
      .scrollIndicators(.hidden)
    }
    .pageBackground()
    .navigationTitle("Artists")
    .navigationBarTitleDisplayMode(.inline)
    .task { await music.load() }
  }
}

#Preview { NavigationStack { ArtistsView() }.previewEnvironment() }
