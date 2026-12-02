import SwiftUI
import WSTokens

/// How a shelf draws a work, read from what the work is rather than named for a shelf, as the
/// site's `workLook` reads it (`docs/Features/submission-library.md`, Cards): scripture as a
/// poster, its title and its author on the tone; a recording with a picture as its picture over
/// its words; an issue of a newsletter as its masthead, its issue and the articles it lists; and
/// everything else, a book, a post, a paper, a document, a talk with no picture, as a card of
/// words in the issue's manner (`StoryCard`). Nothing stands for the kind: no glyph, no label the
/// words do not say.
enum WorkLook: CaseIterable {
  case poster, video, issue, story

  static func of(_ work: Work, extras: WorkExtras) -> WorkLook {
    switch work.format {
    case "scripture": .poster
    case "recording" where extras.covers[work.id] != nil: .video
    case "newsletter": .issue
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

  /// How many of them a width holds: large, so a card holds its title and what the work is
  /// about; scripture's posters as tiles, the rest nearly the width.
  var size: ShelfSize {
    switch self {
    case .poster: .tiles
    case .video, .issue, .story: .cards
    }
  }
}

/// A shelf's works as a row that scrolls sideways, each drawn by the shelf's look (`WorkLook`),
/// each opening its work; the cards rise in as they come.
struct WorkShelf: View {
  let works: [Work]
  let extras: WorkExtras
  @Environment(Router.self) private var router

  var body: some View {
    let look = WorkLook.of(works, extras: extras)
    // A row stands one height, the tallest card's.
    Shelf(size: look.size, even: true) {
      ForEach(works) { work in
        Button { router.show(.work(work.slug)) } label: {
          switch look {
          case .poster: WorkTile(work: work, aspect: WSTokens.Aspect.cover)
          case .video: VideoCard(work: work, picture: extras.covers[work.id])
          case .issue: IssueCard(work: work, contents: extras.contents[work.id] ?? [])
          case .story: StoryCard(work: work)
          }
        }
        .cardLink()
        .shelfItem(look.size)
        .arrives()
      }
    }
  }
}

/// A shelf's name over its row, a step beneath a section's heading, the name the way to the whole
/// shelf with a chevron after it, as a section's heading leads to more.
struct ShelfHeader: View {
  let title: String
  /// A new draw of a shelf dealt at random, a glyph at the trailing end before the list's.
  var shuffle: (() -> Void)?
  /// The shelf's whole as a list, a glyph at the trailing end, as the Quran tab's headings have it
  /// (`SectionHeader`).
  var list: (() -> Void)?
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
      if let shuffle {
        Button("Shuffle", systemImage: "shuffle", action: shuffle)
          .labelStyle(.iconOnly)
          .glassAction(size: .regular)
          .buttonBorderShape(.circle)
      }
      if let list {
        Button("List", systemImage: "list.bullet", action: list)
          .labelStyle(.iconOnly)
          .glassAction(size: .regular)
          .buttonBorderShape(.circle)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .pageMargins()
  }
}

/// The most lines a card's words may take. Nothing is reserved: a row stands at its tallest card
/// (`Shelf`'s `even`), and a card with less to say keeps its words together at the top.
private enum WorkLines {
  /// A tile's title: room for three lines, and what the work is about beneath it, three more.
  static let tileTitle = 3
  static let tileAbout = 3
  /// An issue's title, where the masthead has said most of it.
  static let title = 2
  /// A card's title: up to three lines, with nothing kept for a shorter one, so what the work is
  /// about follows its title rather than a gap; the foot alone lines up across a row.
  static let cardTitle = 3
  /// Beneath a video's picture: enough for what a program or a sermon covers, which its title
  /// alone seldom says.
  static let aboutUnderPicture = 3
  /// What a card of words says the work is about, under its title: six lines, the room a phone's
  /// card stands in beside an issue's, whose masthead and articles fill it.
  static let about = 6
}

/// A work on a card of words, as an issue stands (`IssueCard`): what it is small at the top in the
/// third ink (Book, Article; a document says the shelf it is filed under, Research), its title in
/// up to three lines, what it is about in six right beneath it, and at the card's foot, level
/// across the row, quiet, its date, or who wrote it. A row stands at its tallest card.
struct StoryCard: View {
  let work: Work

  private var book: Bool { work.format == "book" }
  /// What it is: a book or an article by its kind, else the shelf it is filed under.
  private var source: String {
    book || work.format == "article" ? work.kind : (work.shelfTitle ?? work.credit)
  }
  /// The quiet foot: an article's date, else who wrote it where the top named the shelf.
  private var foot: String {
    // A book's foot is who wrote it, since its kind stands at the top.
    if book { return work.credit }
    if !work.date.isEmpty { return work.date }
    return work.credit == source ? "" : work.credit
  }

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        if !source.isEmpty {
          Text(source)
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink3)
            .lineLimit(1)
        }
        Text(work.title)
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .lineLimit(WorkLines.cardTitle)
          .multilineTextAlignment(.leading)
      }
      if let about = work.description, !about.isEmpty {
        Text(about)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
          .lineLimit(WorkLines.about)
          .multilineTextAlignment(.leading)
      }
      Spacer(minLength: 0)
      if !foot.isEmpty {
        Text(foot)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .lineLimit(1)
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .cardSurface()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([source, work.title, work.description ?? "", foot].filter { !$0.isEmpty }.joined(separator: ", "))
  }
}

/// A work as a tile on its section's tone with the drifting pixels behind its words
/// (`TileField`, the ground the site's Library tiles and music's covers without a picture take):
/// its title at the top leading corner with room for three lines, in one ink, what the work is
/// about beneath it in three lines where the Library says (its description), and who wrote it at the bottom
/// trailing corner in the white held back. No date. Scripture stands at a poster's shape (3:4).
struct WorkTile: View {
  let work: Work
  let aspect: CGFloat

  private var tone: Color { LibrarySection.tone(for: work.sectionSlug ?? "") }

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    Color.clear
      .aspectRatio(aspect, contentMode: .fit)
      .background { TileField(tone: tone, seed: work.id) }
      .overlay(alignment: .topLeading) {
        VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
          Text(work.title)
            .role(WSTokens.Role.heading)
            .lineLimit(WorkLines.tileTitle)
          if let about = work.description, !about.isEmpty {
            Text(about)
              .role(WSTokens.Role.body)
              .opacity(0.85)
              .lineLimit(WorkLines.tileAbout)
          }
        }
        .multilineTextAlignment(.leading)
        .padding(WSTokens.Space.md)
        // Room at the foot for the name, so a long title never runs into it.
        .padding(.bottom, WSTokens.Space.lg)
      }
      .overlay(alignment: .bottomTrailing) {
        // The tile's white is its only ink, so its second is the white held back.
        Text(work.credit)
          .role(WSTokens.Role.subhead)
          .opacity(0.78)
          .lineLimit(1)
          .multilineTextAlignment(.trailing)
          .padding(WSTokens.Space.md)
      }
      .foregroundStyle(WSTokens.Color.accentInk)
      .clipShape(shape)
      .contentShape(shape)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("\(work.title), \(work.credit)")
  }
}

/// A recording as its video's thumbnail at 16:9, as Apple TV sets a row of episodes: the picture,
/// then its title in up to three lines, what it is about in three, and its date, or who speaks
/// where it has none, right beneath: under a picture the row is read by its pictures, and a date
/// held to a stretched card's foot stood apart from its words.
struct VideoCard: View {
  let work: Work
  let picture: URL?

  private var meta: String { work.date.isEmpty ? work.credit : work.date }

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
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        Text(work.title)
          .role(WSTokens.Role.label)
          .foregroundStyle(WSTokens.Color.ink1)
          .lineLimit(WorkLines.cardTitle)
          .multilineTextAlignment(.leading)
        if let about = work.description, !about.isEmpty {
          Text(about)
            .role(WSTokens.Role.subhead)
            .foregroundStyle(WSTokens.Color.ink2)
            .lineLimit(WorkLines.aboutUnderPicture)
            .multilineTextAlignment(.leading)
        }
        Text(meta)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .lineLimit(1)
      }
    }
    .contentShape(Rectangle())
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([work.title, work.description ?? "", meta].filter { !$0.isEmpty }.joined(separator: ", "))
  }
}

/// An issue of a newsletter on a card: its masthead small over its issue as the title
/// ("Submitters Perspective" over "March 1990", `Work.issueParts`), then the articles it lists,
/// each a line, where the Library knows them (`WorkExtras.contents`), else what the issue is
/// about; and beneath, close, who published it as initials where that says more than the shelf
/// or the masthead already does ("ICS", `Work.shortCredit`), at the card's foot; no date, since
/// the issue is the date.
struct IssueCard: View {
  let work: Work
  let contents: [String]

  var body: some View {
    let parts = work.issueParts
    let byline = work.credit == work.shelfTitle || work.credit == parts.masthead ? "" : work.shortCredit
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        if !parts.masthead.isEmpty {
          Text(parts.masthead)
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink3)
            .lineLimit(1)
        }
        Text(parts.issue)
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .lineLimit(WorkLines.title)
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
      } else if let about = work.description, !about.isEmpty {
        Text(about)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink2)
          .lineLimit(4)
          .multilineTextAlignment(.leading)
      }
      Spacer(minLength: 0)
      if !byline.isEmpty {
        Text(byline)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .lineLimit(1)
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .cardSurface()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(([work.title] + contents + [byline]).filter { !$0.isEmpty }.joined(separator: ", "))
  }
}
