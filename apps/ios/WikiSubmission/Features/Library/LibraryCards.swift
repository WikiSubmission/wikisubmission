import SwiftUI
import WSTokens

/// How a shelf draws a work, read from what the work is rather than named for a shelf, as the
/// site's `workLook` reads it (`docs/Features/submission-library.md`, Cards): scripture as a
/// poster, its words on the tone; a recording with a picture as its picture over its words; and
/// everything else, a book, a post, a paper, an issue, a talk with no picture, as a card of
/// words (`StoryCard`). Every look says the same two things, the title and one line, which
/// the shelf chooses on the dashboard (`Work.words`, `WorkExtras.lines`), and leaves the rest to
/// the card's long press (`WorkGlance`). Nothing stands for the kind: no glyph, no label the
/// words do not say.
enum WorkLook: CaseIterable {
  case poster, video, story

  static func of(_ work: Work, extras: WorkExtras) -> WorkLook {
    switch work.format {
    case "scripture": .poster
    case "recording" where extras.covers[work.id] != nil: .video
    default: .story
    }
  }

  /// The look a shelf draws every one of its works in: the one most of them take, so a row
  /// stands as one thing and a stray work of another kind takes the row's shape.
  static func of(_ works: [Work], extras: WorkExtras) -> WorkLook {
    var counts: [WorkLook: Int] = [:]
    for work in works { counts[of(work, extras: extras), default: 0] += 1 }
    return allCases.max { (counts[$0] ?? 0) < (counts[$1] ?? 0) } ?? .story
  }

  /// How many of them a width holds: scripture's posters as tiles, the rest nearly the width.
  var size: ShelfSize {
    switch self {
    case .poster: .tiles
    case .video, .story: .cards
    }
  }
}

/// A shelf's works as a row that scrolls sideways, each drawn by the shelf's look (`WorkLook`),
/// each opening its work; the cards rise in as they come. A long press shows what the card
/// leaves out over what to do with the work (`WorkGlance`, `WorkMenu`). What a work is about stands
/// at its card's foot (`WorkTopics`), as on the site: the card leaves the line room, and the pills
/// lie over it, since a button inside the card's own would never have the touch.
struct WorkShelf: View {
  let works: [Work]
  let extras: WorkExtras
  @Environment(Router.self) private var router

  var body: some View {
    let look = WorkLook.of(works, extras: extras)
    // A row stands one height, the tallest card's.
    Shelf(size: look.size, even: true) {
      ForEach(works) { work in
        let words = work.words(extras.line(for: work))
        let topics = extras.topics[work.id] ?? []
        Button { router.show(.work(work.slug)) } label: {
          switch look {
          case .poster: WorkTile(work: work, words: words, aspect: WSTokens.Aspect.cover, footed: !topics.isEmpty)
          case .video: VideoCard(words: words, picture: extras.covers[work.id], footed: !topics.isEmpty)
          case .story: StoryCard(words: words, footed: !topics.isEmpty)
          }
        }
        .cardLink()
        .contextMenu {
          WorkMenu(work: work)
        } preview: {
          WorkGlance(work: work, contents: extras.contents[work.id] ?? [])
        }
        .overlay(alignment: .bottomLeading) {
          if !topics.isEmpty {
            // A recording's card has no ground, so its topics stand at its edge as its words do.
            WorkTopics(topics: topics, onTile: look == .poster)
              .padding(look == .video ? 0 : WSTokens.Space.md)
          }
        }
        .shelfItem(look.size)
        .arrives()
      }
    }
  }
}

/// The topics a work is filed under, small pills on one line at its card's foot, each opening its
/// page: where they run past the card the line scrolls sideways and fades at its trailing edge.
struct WorkTopics: View {
  let topics: [LibraryAPI.WorkTopic]
  /// On a tile's tone the pills are its white held back, as its line is.
  var onTile = false
  @Environment(Router.self) private var router
  private static var fade: CGFloat { WSTokens.Space.lg }

  var body: some View {
    ViewThatFits(in: .horizontal) {
      pills.fixedSize().frame(maxWidth: .infinity, alignment: .leading)
      ScrollView(.horizontal) {
        // Past the fade, so the last pill comes clear of it at the line's end.
        pills.padding(.trailing, Self.fade)
      }
      .scrollIndicators(.hidden)
      .bareScrollEdges()
      .mask {
        HStack(spacing: 0) {
          Rectangle()
          LinearGradient(colors: [.black, .clear], startPoint: .leading, endPoint: .trailing)
            .frame(width: Self.fade)
        }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel("Topics")
  }

  private var pills: some View {
    HStack(spacing: WSTokens.Space.xs) {
      ForEach(topics) { topic in
        Button { router.show(.topic(topic.slug)) } label: {
          // The room around the pill is the finger's.
          TagPill(tag: topic.title, onTile: onTile)
            .padding(.vertical, WSTokens.Space.xs)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
      }
    }
    .lineLimit(1)
  }

  /// The room a card leaves at its foot for the line: a pill's own height at the reader's text size.
  static var room: some View {
    TagPill(tag: " ").padding(.vertical, WSTokens.Space.xs).hidden()
  }
}

/// A shelf's name over its row, a step beneath a section's heading, the name the way to the whole
/// shelf with a chevron after it, as a section's heading leads to more.
struct ShelfHeader: View {
  let title: String
  let more: () -> Void

  var body: some View {
    HStack(spacing: WSTokens.Space.sm) {
      Button(action: more) {
        HeadingChevron(Text(title), role: WSTokens.Role.heading, chevron: .subheadline.weight(.semibold))
          .foregroundStyle(WSTokens.Color.ink1)
          .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityAddTraits(.isHeader)
      .accessibilityHint("Shows all")
      Spacer(minLength: WSTokens.Space.sm)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .pageMargins()
  }
}

/// What a card says: its line and its title (`Work.words`).
typealias WorkWords = (line: String, title: String)

/// A work on a card of words: its title in up to three lines, and its line quiet at the card's
/// foot, level across the row; a shelf set to the title alone has no line. A row stands at its
/// tallest card (`Shelf`'s `even`).
struct StoryCard: View {
  let words: WorkWords
  /// Leaves room at the foot for the work's topics (`WorkTopics.room`).
  var footed = false

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      Text(words.title)
        .role(WSTokens.Role.heading)
        .foregroundStyle(WSTokens.Color.ink1)
        .lineLimit(3)
        .multilineTextAlignment(.leading)
      Spacer(minLength: 0)
      // The topics stand close under the line, with no step of the card's between them.
      if footed || !words.line.isEmpty {
        VStack(alignment: .leading, spacing: 0) {
          if !words.line.isEmpty {
            Text(words.line)
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink3)
              .lineLimit(1)
          }
          if footed { WorkTopics.room }
        }
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .cardSurface()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([words.title, words.line].filter { !$0.isEmpty }.joined(separator: ", "))
  }
}

/// A work as a tile on its section's tone with the drifting pixels behind its words
/// (`TileField`, the ground the site's Library tiles and music's covers without a picture take):
/// its title at the top leading corner with room for three lines, in one ink, and its line at
/// the bottom trailing corner in the white held back. Scripture stands at a poster's shape (3:4).
struct WorkTile: View {
  let work: Work
  let words: WorkWords
  let aspect: CGFloat
  /// Leaves room at the foot for the work's topics (`WorkTopics.room`), its line over them.
  var footed = false

  private var tone: Color { LibrarySection.tone(for: work.sectionSlug ?? "") }

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    Color.clear
      .aspectRatio(aspect, contentMode: .fit)
      .background { TileField(tone: tone, seed: work.id) }
      .overlay(alignment: .topLeading) {
        Text(words.title)
          .role(WSTokens.Role.heading)
          .lineLimit(3)
          .multilineTextAlignment(.leading)
          .padding(WSTokens.Space.md)
          // Room at the foot for the line, so a long title never runs into it.
          .padding(.bottom, WSTokens.Space.lg)
      }
      .overlay(alignment: .bottomTrailing) {
        // The tile's white is its only ink, so its second is the white held back.
        VStack(alignment: .trailing, spacing: 0) {
          Text(words.line)
            .role(WSTokens.Role.subhead)
            .opacity(0.78)
            .lineLimit(1)
            .multilineTextAlignment(.trailing)
          if footed { WorkTopics.room }
        }
        .padding(WSTokens.Space.md)
      }
      .foregroundStyle(WSTokens.Color.accentInk)
      .clipShape(shape)
      .contentShape(shape)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel([words.title, words.line].filter { !$0.isEmpty }.joined(separator: ", "))
  }
}

/// A recording as its video's thumbnail at 16:9, as Apple TV sets a row of episodes: the picture,
/// then its title in up to three lines and its line right beneath: under a picture the row is
/// read by its pictures, and a line held to a stretched card's foot stood apart from its title.
struct VideoCard: View {
  let words: WorkWords
  let picture: URL?
  /// Leaves room at the foot for the work's topics (`WorkTopics.room`).
  var footed = false

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      Color.clear
        .aspectRatio(WSTokens.Aspect.video, contentMode: .fit)
        .background(WSTokens.Color.fill)
        .overlay {
          // The thumbnail's 4:3 frame filled to 16:9 leaves its letterbox bars outside.
          RemoteImage(url: picture, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
            if let image = phase.image { image.resizable().scaledToFill().transition(.opacity) }
          }
        }
        .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
      VStack(alignment: .leading, spacing: 0) {
        VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
          Text(words.title)
            .role(WSTokens.Role.label)
            .foregroundStyle(WSTokens.Color.ink1)
            .lineLimit(3)
            .multilineTextAlignment(.leading)
          if !words.line.isEmpty {
            Text(words.line)
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink3)
              .lineLimit(1)
          }
        }
        if footed { WorkTopics.room }
      }
    }
    .contentShape(Rectangle())
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([words.title, words.line].filter { !$0.isEmpty }.joined(separator: ", "))
  }
}

/// What a card's long press shows over its menu: the work's title, then what its card leaves
/// out, the work's kind, who made it and when (`Work.facts`), what it is about, and the articles
/// an issue lists (`WorkExtras.contents`). It reads nothing of the app's environment, since the
/// system draws a preview outside the screen that asked for it.
struct WorkGlance: View {
  let work: Work
  let contents: [String]

  var body: some View {
    let facts = work.facts
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      Text(work.title)
        .role(WSTokens.Role.heading)
        .foregroundStyle(WSTokens.Color.ink1)
        .multilineTextAlignment(.leading)
      if !facts.isEmpty {
        Text(facts.joined(separator: " · "))
          .role(WSTokens.Role.caption)
          .foregroundStyle(WSTokens.Color.ink3)
      }
      if let about = work.description, !about.isEmpty {
        Text(about)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
          .lineLimit(12)
          .multilineTextAlignment(.leading)
      }
      if !contents.isEmpty {
        VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
          ForEach(contents, id: \.self) { title in
            Text(title)
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink2)
              .lineLimit(1)
          }
        }
      }
    }
    .padding(WSTokens.Space.md)
    .frame(width: 300, alignment: .leading) // tokens-allow: a menu's width, as the system's own
    .background(WSTokens.Color.card)
  }
}

/// A work's long press, wherever its card stands: Share, its address on the site.
struct WorkMenu: View {
  let work: Work

  var body: some View {
    ShareLink(item: AppConfig.siteURL.appending(path: "library/work/\(work.slug)"), subject: Text(work.title)) {
      Label("Share", systemImage: "square.and.arrow.up")
    }
  }
}
