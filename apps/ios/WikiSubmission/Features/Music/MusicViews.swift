import SwiftUI
import WSTokens

/// The picture of a track, an artist or a verse, filling whatever holds it, which cuts it to its
/// shape: the plain fill while it loads and nothing else, no tone, note or shade, and the picture
/// fading in over it. The tone with its pixels (`TileField`), and a note where there is one, stand
/// only where there is no picture or it failed.
struct PictureFill: View {
  let url: URL?
  let tone: Color
  let seed: String
  /// The note's font over the stand-in; none where the stand-in is behind words.
  var note: Font?
  var moving = true
  /// Told as the picture shows (`true`) or its stand-in does (`false`), for words that wait on it.
  var settled: (Bool) -> Void = { _ in }

  var body: some View {
    RemoteImage(url: url, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
      ZStack {
        WSTokens.Color.fill
        if let image = phase.image {
          image.resizable().scaledToFill()
            .transition(.opacity)
            .onAppear { settled(true) }
        } else if url == nil || phase.error != nil {
          TileField(tone: tone, seed: seed, moving: moving)
            .overlay {
              if let note {
                Image(systemName: "music.note").font(note).foregroundStyle(WSTokens.Color.accentInk)
              }
            }
            .onAppear { settled(false) }
        }
      }
    }
  }
}

/// A track's artwork: its cover, else its first artist's picture, else a note on a tile's tone
/// over its pixels (`PictureFill`), still at a row's size, inside its rim (`artworkEdge`).
struct Artwork: View {
  let url: URL?
  var size: CGFloat = WSTokens.Space.hit
  var seed: String = ""

  var body: some View {
    Color.clear
      .frame(width: size, height: size)
      .overlay {
        PictureFill(
          url: url, tone: ChapterTile.tone(seed: seed), seed: seed,
          note: Font.system(size: size * 0.4, weight: .semibold), moving: size > WSTokens.Space.hitLg
        )
      }
      .artworkEdge(radius: WSTokens.Radius.control)
      .accessibilityHidden(true)
  }
}

/// A track in a list, as Apple Music lists one: artwork, its title (NEW by it for a week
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
      words
      // The words fill the row up to the length. A spacer here would cost them its own width and a
      // second gap, cutting a title short while room stands empty.
      .frame(maxWidth: .infinity, alignment: .leading)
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
      // Its own width always, so a long title never squeezes the length onto a figure a line.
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

  /// The title over who it is by, NEW beside the title where both fit whole; where the title
  /// needs the whole line, NEW leads the line beneath.
  @ViewBuilder private var words: some View {
    if track.isNew {
      ViewThatFits(in: .horizontal) {
        VStack(alignment: .leading, spacing: 2) {
          HStack(spacing: WSTokens.Space.xs) {
            title
            badge
          }
          // No width of its own to ask for, so the title alone decides which of the two fits.
          credit.frame(minWidth: 0, idealWidth: 0, maxWidth: .infinity, alignment: .leading)
        }
        VStack(alignment: .leading, spacing: 2) {
          title
          HStack(spacing: WSTokens.Space.xs) {
            badge
            credit
          }
        }
      }
    } else {
      VStack(alignment: .leading, spacing: 2) {
        title
        credit
      }
    }
  }

  private var title: some View {
    Text(track.title)
      .role(WSTokens.Role.label)
      .foregroundStyle(live ? WSTokens.Color.accent : WSTokens.Color.ink1)
      .lineLimit(1)
  }

  private var badge: some View {
    Text("NEW")
      .role(WSTokens.Role.caption, weight: .semibold)
      .foregroundStyle(WSTokens.Color.accentInk)
      .padding(.horizontal, WSTokens.Space.xs)
      .background(WSTokens.Color.tinted, in: Capsule())
      .fixedSize()
  }

  private var credit: some View {
    Text(line).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3).lineLimit(1)
  }

  private var line: String {
    guard let artist else { return track.credit }
    let others = track.artists.filter { $0.slug != artist.slug }
    return [track.year, others.isEmpty ? nil : "with \(Track.creditLine(others.map(\.name)))"].compactMap { $0 }.joined(separator: ", ")
  }
}

/// A track on a shelf: its artwork at the tile's width inside its rim (`artworkEdge`), its title
/// and who it is by beneath.
struct MediaTile: View {
  let track: Track
  @Environment(Player.self) private var player

  var body: some View {
    let live = player.current?.id == track.id
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      Color.clear
        .aspectRatio(WSTokens.Aspect.artwork, contentMode: .fit)
        .overlay {
          PictureFill(
            url: track.artwork, tone: ChapterTile.tone(seed: track.id), seed: track.id,
            note: Font.largeTitle.weight(.semibold)
          )
        }
        .artworkEdge(radius: WSTokens.Radius.card)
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

/// An artist on a shelf: their picture round, else the monogram the site draws for them
/// (`AvatarArt`), their name beneath, the way to their page.
struct ArtistTile: View {
  let artist: Artist
  private var size: CGFloat { WSTokens.Figure.card }

  var body: some View {
    VStack(spacing: WSTokens.Space.xs) {
      AvatarFace(
        url: artist.picture,
        style: AvatarStyle(tone: .picked(by: artist.name), letters: .one),
        letters: String(artist.name.prefix(1)).uppercased(),
        size: size
      )
      .clipShape(Circle())
      // A name of one word keeps to one line and reaches into the gap on either side: held to the
      // picture's width, a long one broke in the middle of the word.
      Text(artist.name)
        .role(WSTokens.Role.subhead)
        .foregroundStyle(WSTokens.Color.ink1)
        .lineLimit(artist.name.contains(" ") ? 2 : 1)
        .minimumScaleFactor(0.8)
        .multilineTextAlignment(.center)
        .padding(.horizontal, -WSTokens.Space.xs)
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

/// Tracks as a list, each a press that plays it from its start and the list on from it, the one
/// playing too, as Apple Music's rows do; the mini player pauses. Lazy, since all of Music is one.
struct TrackList: View {
  let tracks: [Track]
  var artist: Artist? = nil
  @Environment(Player.self) private var player

  var body: some View {
    LazyVStack(spacing: 0) {
      ForEach(tracks) { track in
        Button {
          Music.play(track, in: tracks, on: player)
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

/// What a track held, or its row's menu, offers, and Now Playing's More: to play it next, favorite
/// it, its artist's page, its download, and its address on the site.
struct TrackMenu: View {
  let track: Track
  /// How an artist's page is reached from outside Music's own stack: Now Playing closes first.
  var toArtist: ((String) -> Void)?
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
      // One artist needs no name, which a menu breaks over two lines with a hyphen.
      Button(track.artists.count == 1 ? "Go to artist" : "Go to \(artist.name)", systemImage: "music.mic") {
        if let toArtist { toArtist(artist.slug) } else { router.show(.artist(artist.slug)) }
      }
    }
    if let url = track.downloadURL { download(url) }
    ShareLink(item: track.siteURL, subject: Text("\(track.title) by \(track.credit)"))
  }

  /// Its recording fetched in the background and offered in the share sheet, as a Library file is
  /// (`Downloads`). The menu closes at a press, so it says how the last fetch went when opened again.
  @ViewBuilder
  private func download(_ url: URL) -> some View {
    switch Downloads.shared.states[url] {
    case .running: Button("Stop download", systemImage: "stop.circle") { Downloads.shared.press(url) }
    case .failed: Button("Try the download again", systemImage: "arrow.clockwise") { Downloads.shared.press(url) }
    default: Button("Download", systemImage: "arrow.down.circle") { Downloads.shared.press(url) }
    }
  }
}
