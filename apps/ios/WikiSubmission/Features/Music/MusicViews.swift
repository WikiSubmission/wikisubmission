import SwiftUI
import WSTokens

/// A track's artwork: its cover, else its first artist's picture, else a note on a tile's tone
/// over its pixels (`TileField`), still at a row's size.
struct Artwork: View {
  let url: URL?
  var size: CGFloat = WSTokens.Space.hit
  var seed: String = ""

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous)
    Color.clear
      .frame(width: size, height: size)
      .background {
        if url == nil {
          TileField(tone: ChapterTile.tone(seed: seed), seed: seed, moving: size > WSTokens.Space.hitLg)
        } else {
          ChapterTile.tone(seed: seed)
        }
      }
      .overlay {
        RemoteImage(url: url, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
          if let image = phase.image { image.resizable().scaledToFill().transition(.opacity) }
        }
      }
      .overlay {
        if url == nil {
          Image(systemName: "music.note")
            .font(.system(size: size * 0.4, weight: .semibold))
            .foregroundStyle(WSTokens.Color.accentInk)
        }
      }
      .clipShape(shape)
      .accessibilityHidden(true)
  }
}

/// A track in a list, as Apple Music lists one: artwork, its title (NEW beside it for a week
/// from its release) with who it is by beneath, and its length held off the edge; the row is one
/// press that plays it and the list on, and the track in the player is live.
struct TrackRow: View {
  let track: Track
  /// On an artist's own page, the year and whoever else it is by.
  var artist: Artist? = nil
  /// Whether it keeps room at its end for the list's menu.
  var menu = false
  @Environment(Player.self) private var player

  private var live: Bool { player.current?.id == track.id }

  var body: some View {
    HStack(spacing: WSTokens.Space.md) {
      Artwork(url: track.artwork, seed: track.id)
      VStack(alignment: .leading, spacing: 2) {
        HStack(spacing: WSTokens.Space.xs) {
          Text(track.title)
            .role(WSTokens.Role.label)
            .foregroundStyle(live ? WSTokens.Color.accent : WSTokens.Color.ink1)
          if track.isNew {
            Text("NEW")
              .role(WSTokens.Role.caption, weight: .semibold)
              .foregroundStyle(WSTokens.Color.accentInk)
              .padding(.horizontal, WSTokens.Space.xs)
              .background(WSTokens.Color.tinted, in: Capsule())
              .fixedSize()
          }
        }
        Text(line).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
      }
      .lineLimit(1)
      // The words take the row's room before the spacer does, which would otherwise split what is
      // left with them and cut a title short beside NEW while room stands empty.
      .layoutPriority(1)
      Spacer(minLength: WSTokens.Space.sm)
      HStack(spacing: WSTokens.Space.xs) {
        if let duration = track.duration {
          Text(NowPlaying.clock(duration))
            .role(WSTokens.Role.subhead)
            .monospacedDigit()
            .foregroundStyle(live ? WSTokens.Color.accent : WSTokens.Color.ink3)
        }
        // Room for the list's menu, which lies over the row rather than in it so its press is
        // its own and not the row's.
        if menu { Color.clear.frame(width: WSTokens.Space.hitSm, height: 1) }
      }
      // Its own width always: with the words taking the row's room first, the length was
      // squeezed onto a figure a line.
      .fixedSize()
    }
    .padding(.vertical, WSTokens.Space.xs)
    .padding(.horizontal, WSTokens.Space.sm)
    .background(live ? WSTokens.Color.accentWash : .clear, in: RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous))
    .padding(.horizontal, -WSTokens.Space.sm)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(live ? .isSelected : [])
  }

  private var line: String {
    guard let artist else { return track.credit }
    let others = track.artists.filter { $0.slug != artist.slug }
    return [track.year, others.isEmpty ? nil : "with \(Track.creditLine(others.map(\.name)))"].compactMap { $0 }.joined(separator: ", ")
  }
}

/// A track on a shelf: its artwork at the tile's width, its title and who it is by beneath.
struct MediaTile: View {
  let track: Track
  @Environment(Player.self) private var player

  var body: some View {
    let live = player.current?.id == track.id
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      Color.clear
        .aspectRatio(WSTokens.Aspect.artwork, contentMode: .fit)
        .background {
          if track.artwork == nil {
            TileField(tone: ChapterTile.tone(seed: track.id), seed: track.id)
          } else {
            ChapterTile.tone(seed: track.id)
          }
        }
        .overlay {
          RemoteImage(url: track.artwork, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
            if let image = phase.image { image.resizable().scaledToFill().transition(.opacity) }
          }
        }
        .overlay {
          if track.artwork == nil {
            Image(systemName: "music.note").font(.largeTitle.weight(.semibold)).foregroundStyle(WSTokens.Color.accentInk)
          }
        }
        .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
      Text(track.title).role(WSTokens.Role.label).foregroundStyle(live ? WSTokens.Color.accent : WSTokens.Color.ink1)
      Text(track.credit).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
    }
    .lineLimit(1)
    // The whole tile answers a tap, the room beside a short title too, as the artwork does.
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
  }
}

/// A genre on a shelf: a tile on the tone its id picks, over its pixels, its name and how many
/// tracks it holds beneath, the way to its page.
struct GenreTile: View {
  let genre: Track.Genre
  let tracks: Int

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      Color.clear
        .aspectRatio(WSTokens.Aspect.artwork, contentMode: .fit)
        .background { TileField(tone: ChapterTile.tone(seed: genre.id), seed: genre.id) }
        .overlay {
          Image(systemName: "music.note").font(.title.weight(.semibold)).foregroundStyle(WSTokens.Color.accentInk)
        }
        .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
      Text(genre.name).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
      Text(tracks == 1 ? "1 track" : "\(tracks) tracks").role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
    }
    .lineLimit(1)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
  }
}

/// An artist on a shelf: their picture round, else their initial on their tone (the one their
/// page's head takes), their name beneath, the way to their page.
struct ArtistTile: View {
  let artist: Artist
  private var size: CGFloat { WSTokens.Figure.card }

  var body: some View {
    VStack(spacing: WSTokens.Space.xs) {
      Circle()
        .fill(ChapterTile.tone(seed: artist.id))
        .frame(width: size, height: size)
        .overlay {
          RemoteImage(url: artist.picture, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
            if let image = phase.image { image.resizable().scaledToFill().transition(.opacity) }
          }
        }
        .overlay {
          if artist.picture == nil {
            Text(String(artist.name.prefix(1)))
              .font(.system(size: size * 0.42, weight: .semibold))
              .foregroundStyle(WSTokens.Color.accentInk)
          }
        }
        .clipShape(Circle())
      Text(artist.name).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink1).lineLimit(2).multilineTextAlignment(.center)
    }
    .frame(width: size)
    .contentShape(Rectangle())
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(artist.name)
    .accessibilityAddTraits(.isButton)
  }
}

/// A list's two actions, as Apple Music sets them and the site's `PlayActions` does, round glyphs
/// at a section's trailing end: Play from the first track, the one that leads, and Shuffle, the
/// list in a new order. While one of its tracks is in the player Play steps aside, since the mini
/// player already pauses and resumes it.
struct PlayActions: View {
  let tracks: [Track]
  @Environment(Player.self) private var player

  var body: some View {
    let playable = tracks.filter { $0.audioURL != nil }
    let here = tracks.contains { $0.id == player.current?.id }
    if let first = playable.first {
      HStack(spacing: WSTokens.Space.xs) {
        if !here {
          Button {
            Music.play(first, in: playable, shuffle: false, on: player)
          } label: {
            Image(systemName: "play.fill")
          }
          .primaryAction(size: .small)
          .accessibilityLabel("Play")
        }
        if playable.count > 1 {
          Button {
            Music.play(playable.randomElement() ?? first, in: playable, shuffle: true, on: player)
          } label: {
            Image(systemName: "shuffle")
          }
          .glassAction(size: .small)
          .accessibilityLabel("Shuffle")
        }
      }
    }
  }
}

/// A section of a Music page: its title with what stands at its trailing end (Play and Shuffle),
/// and what it holds. Where the section leads to more (`more`), the title itself is the way, a
/// chevron after it (`SectionHeader`).
struct MusicSection<Aside: View, Content: View>: View {
  let title: LocalizedStringKey
  var more: (() -> Void)?
  @ViewBuilder var aside: Aside
  @ViewBuilder var content: Content

  init(
    _ title: LocalizedStringKey, more: (() -> Void)? = nil,
    @ViewBuilder aside: () -> Aside = { EmptyView() }, @ViewBuilder content: () -> Content
  ) {
    self.title = title
    self.more = more
    self.aside = aside()
    self.content = content()
  }

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      if let more {
        SectionHeader(title: title, more: more)
      } else {
        HStack(alignment: .center) {
          Text(title).role(WSTokens.Role.title).foregroundStyle(WSTokens.Color.ink1).accessibilityAddTraits(.isHeader)
          Spacer(minLength: WSTokens.Space.sm)
          aside
        }
        .pageMargins()
      }
      content
    }
  }
}

/// The featured tracks, or an artist's, as a row of artwork. A track pressed plays on through the
/// row it was chosen from, as a playlist does, then stops or loops by the repeat.
struct FeaturedShelf: View {
  let tracks: [Track]
  @Environment(Player.self) private var player

  var body: some View {
    Shelf(size: .tiles) {
      ForEach(tracks) { track in
        Button { Music.play(track, in: tracks, on: player) } label: { MediaTile(track: track) }
          .cardLink()
          .shelfItem(.tiles)
          .contextMenu { TrackMenu(track: track) }
          .arrives()
      }
    }
  }
}

/// Genres as a row of tiles, each the way to its page.
struct GenreShelf: View {
  let genres: [GenreCount]
  @Environment(Router.self) private var router

  var body: some View {
    Shelf(size: .tiles) {
      ForEach(genres) { item in
        Button { router.show(.genre(item.genre.slug)) } label: { GenreTile(genre: item.genre, tracks: item.tracks) }
          .cardLink()
          .shelfItem(.tiles)
          .arrives()
      }
    }
  }
}

/// Artists as a row of their pictures.
struct ArtistShelf: View {
  let artists: [Artist]
  @Environment(Router.self) private var router

  var body: some View {
    ScrollView(.horizontal) {
      HStack(alignment: .top, spacing: WSTokens.Space.md) {
        ForEach(artists) { artist in
          Button { router.show(.artist(artist.slug)) } label: { ArtistTile(artist: artist) }
            .cardLink()
        }
      }
      .pageMargins()
    }
    .scrollIndicators(.hidden)
  }
}

/// Tracks as a list, each a press that plays it and the list on from it.
struct TrackList: View {
  let tracks: [Track]
  var artist: Artist? = nil
  @Environment(Player.self) private var player

  var body: some View {
    VStack(spacing: 0) {
      ForEach(tracks) { track in
        Button {
          if player.current?.id == track.id { player.toggle() } else { Music.play(track, in: tracks, on: player) }
        } label: {
          TrackRow(track: track, artist: artist, menu: true)
        }
        .buttonStyle(.plain)
        .contextMenu { TrackMenu(track: track) }
        .overlay(alignment: .trailing) {
          Menu { TrackMenu(track: track) } label: {
            Image(systemName: "ellipsis")
              .role(WSTokens.Role.subhead, weight: .semibold)
              .frame(width: WSTokens.Space.hitSm, height: WSTokens.Space.hit)
              .contentShape(Rectangle())
          }
          .foregroundStyle(WSTokens.Color.ink3)
          .accessibilityLabel("More for \(track.title)")
        }
        .overlay(alignment: .bottom) {
          if track.id != tracks.last?.id {
            Rectangle().fill(WSTokens.Color.hairline2).frame(height: WSTokens.hairline).padding(.leading, WSTokens.Space.hit + WSTokens.Space.md)
          }
        }
        .arrives()
      }
    }
    .pageMargins()
  }
}

/// What a track held, or its row's menu, offers: to play it next, favorite it, its artist's page,
/// and its address on the site.
struct TrackMenu: View {
  let track: Track
  @Environment(Session.self) private var session
  @Environment(Router.self) private var router
  @Environment(Player.self) private var player

  var body: some View {
    let on = Favorites.has(track.id)
    if player.current?.id != track.id, let item = Music.item(track) {
      Button("Play Next", systemImage: "text.line.first.and.arrowtriangle.forward") { player.playNext(item) }
    }
    Button(on ? "Remove from favorites" : "Favorite", systemImage: on ? "heart.slash" : "heart") {
      Favorites.set(track.id, on: !on, signedIn: session.user != nil)
    }
    ForEach(track.artists) { artist in
      Button("Go to \(artist.name)", systemImage: "music.mic") { router.show(.artist(artist.slug)) }
    }
    ShareLink(item: track.siteURL, subject: Text("\(track.title) by \(track.credit)"))
  }
}
