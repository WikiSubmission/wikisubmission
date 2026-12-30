import SwiftUI
import UIKit
import WSTokens

extension CoverThumb {
  /// A sura's painting at a row's size.
  init(chapter: Int, size: CGFloat = WSTokens.Space.hit, number: Int? = nil) {
    self.init(visual: "sura-\(chapter)", tone: ChapterTile.tone(chapter), size: size, number: number)
  }

  /// The introduction's or an appendix's, on appendix 4's waves in a tone by its number until it
  /// is made (the introduction plum), as the site draws them (`DOCUMENT_TILE`).
  init(document: BookDocument, size: CGFloat = WSTokens.Space.hit, aspect: CGFloat = 1, number: Int? = nil) {
    self.init(
      visual: document.key,
      tone: document.appendixNumber.map(ChapterTile.tone) ?? WSTokens.Color.tilePlum,
      pattern: .waves, flip: false, size: size, aspect: aspect, number: number
    )
  }
}

/// Every sura as a row on the book's shelf (`BookShelfRow`), four to a column on Explore and
/// five on the Quran tab, the columns scrolling sideways in order, as the site's shelf sets them.
/// The posters stand at the head of a sura's own page.
struct ChapterGrid: View {
  let chapters: [Chapter]
  var rows = 4
  @Environment(Router.self) private var router

  var body: some View {
    RowShelf(items: chapters, rows: rows, size: .tiles) { chapter in
      Button { router.show(.sura(chapter.chapterNumber)) } label: {
        BookShelfRow(title: chapter.title, meta: chapter.titleTransliterated) {
          CoverThumb(chapter: chapter.chapterNumber, number: chapter.chapterNumber)
        }
      }
      .buttonStyle(.plain)
      .shelfRowHover()
      .contextMenu { SuraMenu(chapter: chapter) }
    }
  }
}

/// The introduction and the appendices as wide, quiet cards in two rows, read down each column in
/// turn, the introduction over appendix 1, then 2 over 3, as the suras' columns read: each a card
/// of its words beside a small painting (`DocumentCard`), as the site's `DocumentShelf` sets them.
struct DocumentCards: View {
  let documents: [BookDocument]
  @Environment(Router.self) private var router

  var body: some View {
    RowShelf(items: documents, rows: 2, size: .cards, cards: true) { document in
      Button { router.show(document.route) } label: {
        DocumentCard(document: document)
      }
      .cardLink()
    }
  }
}

/// One document's card, on the card's glass: a small upright thumb of its painting with its number
/// on it, as a sura's row carries its own (`CoverThumb`), then its title in `label`, whole on two
/// lines at most, and its opening words in the third ink, two lines at most, quieter than the
/// title, so a reader sees what it argues before opening it. Every card keeps the room of two
/// lines of each, so a row's cards stand at one height whatever each says.
struct DocumentCard: View {
  let document: BookDocument

  var body: some View {
    HStack(alignment: .top, spacing: WSTokens.Space.sm) {
      CoverThumb(
        document: document, size: WSTokens.Space.hitLg, aspect: WSTokens.Aspect.cover,
        number: document.appendixNumber
      )
      ZStack(alignment: .topLeading) {
        // The tallest a card's words stand, kept beneath them, so every card is one height.
        VStack(spacing: WSTokens.Space.xs) {
          Text(verbatim: " ").role(WSTokens.Role.label).lineLimit(2, reservesSpace: true)
          Text(verbatim: " ").role(WSTokens.Role.subhead).lineLimit(2, reservesSpace: true)
        }
        .hidden()
        VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
          Text(document.title)
            .role(WSTokens.Role.label)
            .foregroundStyle(WSTokens.Color.ink1)
            .lineLimit(2)
            .multilineTextAlignment(.leading)
          if let preview = document.preview, !preview.isEmpty {
            Text(preview)
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink3)
              .lineLimit(2)
              .multilineTextAlignment(.leading)
          }
        }
      }
      .frame(maxWidth: .infinity, alignment: .topLeading)
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .topLeading)
    .cardSurface()
    .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isButton)
  }
}

/// A row on the book's shelves, as the site's `Row` with `artworkNumber`: the painting first, its
/// number on it, then the title in `label`, whole, and what is under it in `subhead`. One element
/// for VoiceOver, the number said from the painting's figure.
struct BookShelfRow<Thumb: View>: View {
  let title: String
  let meta: String?
  @ViewBuilder let thumb: Thumb

  var body: some View {
    HStack(spacing: WSTokens.Space.sm) {
      thumb
      VStack(alignment: .leading, spacing: 2) {
        Text(title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          .fixedSize(horizontal: false, vertical: true)
        if let meta, !meta.isEmpty {
          Text(meta).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3).lineLimit(1)
        }
      }
      Spacer(minLength: 0)
    }
    .padding(.horizontal, WSTokens.Space.xs)
    .padding(.vertical, WSTokens.Space.xs)
    .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous))
    .accessibilityElement(children: .combine)
  }
}

extension View {
  /// A pointer over a shelf's row (an iPad with a trackpad) lights it, as the site gives a
  /// pointed row a soft fill; touch is unchanged.
  func shelfRowHover() -> some View {
    contentShape(.hoverEffect, RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous))
      .hoverEffect(.highlight)
  }
}

/// Rows in columns that scroll sideways freely, a swipe stopping where it stops, filled a column
/// at a time in the order given, as the site's `Shelf` with `flow="column"`: `rows` to a column,
/// each column a share of the width by `size`.
/// Laid out whole (`even`): its titles wrap, so a lazy row measured only the columns it had drawn
/// and stood the shelf lower than its heading's gap.
struct RowShelf<Item: Identifiable, Row: View>: View {
  let items: [Item]
  var rows = 4
  var size: ShelfSize = .tiles
  /// Cards rather than rows: a column's cards stand a small gap apart, where rows stand flush,
  /// each padded to its own height (`BookShelfRow`, `TrackRow`). The shelf adds no padding of its
  /// own: laid over a row's, it stood the suras twice as far apart as the site's.
  var cards = false
  @ViewBuilder let row: (Item) -> Row

  var body: some View {
    let count = max(1, rows)
    let columns: [[Item]] = stride(from: 0, to: items.count, by: count).map {
      Array(items[$0..<min($0 + count, items.count)])
    }
    Shelf(size: size, even: true) {
      ForEach(columns.indices, id: \.self) { c in
        VStack(alignment: .leading, spacing: cards ? WSTokens.Space.sm : 0) {
          ForEach(columns[c]) { item in row(item) }
        }
        .shelfItem(size)
      }
    }
  }
}

extension Chapter {
  /// "Sura 2 · 286 verses · Revealed 87th", as Apple TV lists a title's facts.
  var facts: String {
    var parts = ["Sura \(chapterNumber)", "\(verseCount) verses"]
    if let order = revelationOrder, let nth = Chapter.ordinal.string(from: order as NSNumber) {
      parts.append("Revealed \(nth)")
    }
    return parts.joined(separator: " · ")
  }

  private static let ordinal: NumberFormatter = {
    let f = NumberFormatter()
    f.locale = Locale(identifier: "en_US")
    f.numberStyle = .ordinal
    return f
  }()

  /// Every sura, to choose one from where a sura's name stands.
  @MainActor static var choices: [Choice] {
    (Catalog.shared.chapters.value ?? []).map { Choice(id: "\($0.chapterNumber)", number: "\($0.chapterNumber)", name: $0.title) }
  }
}
