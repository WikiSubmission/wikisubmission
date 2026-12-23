import SwiftUI
import UIKit
import WSTokens

/// A day's painting, filling what it is given, shaded so white words read on it: toward its foot,
/// its head and foot, its head alone, evenly dark, or not at all; the fill while it loads. A day
/// with no sura to its name (one written before days had a cover or a passage) stands on a tile's
/// tone and geometry seeded by its date, as a sura's poster does before its painting is made, so
/// it never borrows another day's painting.
struct DailyArt: View {
  /// None while the day is still being read, or for a day with no sura of its own.
  let chapter: Int?
  /// The day's date, which picks the tile's tone where it has no painting; none while it is read.
  var seed: String?
  var pixels = 1200
  var shade: Shade = .foot

  enum Shade { case foot, both, head, none }

  @State private var image: UIImage?

  var body: some View {
    WSTokens.Color.fill
      .overlay {
        if let image {
          painting(image).transition(.opacity)
        } else if chapter == nil, let seed {
          TileBackdrop(tone: ChapterTile.tone(seed: seed), flip: true)
        }
      }
      .overlay { gradient }
      .clipped()
      .animation(.easeOut(duration: WSTokens.Motion.settle), value: image != nil)
      .task(id: chapter) {
        guard let chapter else {
          image = nil
          return
        }
        image = await Covers.image("sura-\(chapter)", pixels: pixels)
      }
      .accessibilityHidden(true)
  }

  /// The painting, and under words at its foot its colors held back and that foot out of focus,
  /// since it is as bright and as busy there as anywhere, as the site's day card (`day-cover.css`).
  @ViewBuilder
  private func painting(_ image: UIImage) -> some View {
    if shade == .foot {
      filled(image)
        .overlay {
          filled(image)
            .blur(radius: WSTokens.Space.md, opaque: true)
            .mask { LinearGradient(stops: [.init(color: .clear, location: 0.25), .init(color: .black, location: 0.7)], startPoint: .top, endPoint: .bottom) }
        }
        .saturation(0.8)
    } else {
      filled(image)
    }
  }

  /// The painting covering what it is given and no larger, so a mask falls where the card does.
  private func filled(_ image: UIImage) -> some View {
    Color.clear
      .overlay { Image(uiImage: image).resizable().scaledToFill() }
      .clipped()
  }

  /// The shade over a painting out of focus at its foot: a little everywhere, then steadily more.
  private static let settled = LinearGradient(
    stops: [
      .init(color: .black.opacity(0.12), location: 0),
      .init(color: .black.opacity(0.18), location: 0.25),
      .init(color: .black.opacity(0.42), location: 0.5),
      .init(color: .black.opacity(0.68), location: 0.75),
      .init(color: .black.opacity(0.82), location: 1),
    ],
    startPoint: .top, endPoint: .bottom
  )

  /// The shade toward the foot, under words set white over a track's artwork: Music's featured
  /// cards (`FeaturedCard`).
  static let foot = LinearGradient(
    stops: [
      .init(color: .clear, location: 0.3),
      .init(color: .black.opacity(0.35), location: 0.55),
      .init(color: .black.opacity(0.85), location: 1),
    ],
    startPoint: .top, endPoint: .bottom
  )

  @ViewBuilder
  private var gradient: some View {
    switch shade {
    case .foot:
      Self.settled
    case .both:
      // As a poster is shaded (`Poster`): its head for the title, its foot for what leads.
      LinearGradient(
        stops: [
          .init(color: .black.opacity(0.6), location: 0),
          .init(color: .clear, location: 0.38),
          .init(color: .clear, location: 0.5),
          .init(color: .black.opacity(0.75), location: 1),
        ],
        startPoint: .top, endPoint: .bottom
      )
    case .head:
      LinearGradient(
        stops: [
          .init(color: .black.opacity(0.5), location: 0),
          .init(color: .black.opacity(0.18), location: 0.5),
          .init(color: .black.opacity(0.05), location: 1),
        ],
        startPoint: .top, endPoint: .bottom
      )
    case .none:
      Color.clear
    }
  }
}

/// The day chosen, as a picture card the way Explore's communities stand (`CommunityCard`): its
/// painting shaded at its head and its foot, the kind of day in the quiet caption Practices heads
/// its modules with, the title in the title role and the passage beneath at the top leading
/// corner; at its foot Learn, which leads, with Flashcards beside it, each only where the day has it,
/// and for a day to come a line on when it opens. A day with no painting stands on its tile.
struct DailyCover: View {
  let day: QuranDay
  /// "Passage" or "Topic", and the date on another day than today, folded in by the caller.
  let kind: String
  let reference: String
  /// Whether the day is still to come, which says when it opens.
  var future = false
  var cards: (() -> Void)?
  var study: (() -> Void)?

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs / 2) {
        Text(verbatim: kind)
          .role(WSTokens.Role.caption, weight: .semibold)
          .textCase(.uppercase)
          .opacity(0.78)
          .lineLimit(1)
        Text(verbatim: day.theme)
          .role(WSTokens.Role.title)
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityAddTraits(.isHeader)
        if !reference.isEmpty {
          Text(verbatim: reference)
            .role(WSTokens.Role.subhead, weight: .light)
            .opacity(0.78)
        }
      }
      // The painting's room between the words and what leads, as the cover's shape gives it.
      Spacer(minLength: WSTokens.Figure.section)
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        actions
        if future {
          Text("Opens on \(DailyCalendar.long(day.date)).")
            .role(WSTokens.Role.caption)
            .opacity(0.72)
            .fixedSize(horizontal: false, vertical: true)
        }
      }
    }
    .foregroundStyle(WSTokens.Color.accentInk)
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background { DailyArt(chapter: day.chapter, seed: day.date, pixels: 1600, shade: .both) }
    .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .environment(\.colorScheme, .dark)
  }

  /// Learn leads, Flashcards beside it in the media glass; a day with a deck and no study leads
  /// with its Flashcards.
  @ViewBuilder
  private var actions: some View {
    if let study {
      HStack(spacing: WSTokens.Space.sm) {
        Button(action: study) {
          Label("Learn", systemImage: "book")
            .lineLimit(1)
            .frame(maxWidth: .infinity)
        }
        .primaryAction(size: .large, feel: .open)
        if let cards {
          Button(action: cards) { Label("Flashcards", systemImage: "rectangle.stack").lineLimit(1) }
            .mediaAction(size: .large)
        }
      }
    } else if let cards {
      Button(action: cards) {
        Label("Flashcards", systemImage: "rectangle.stack")
          .lineLimit(1)
          .frame(maxWidth: .infinity)
      }
      .primaryAction(size: .large, feel: .open)
    }
  }
}

/// The Daily reading at the head of the Quran tab's row, as the site's Quran front shows it: the
/// day's painting fills the card, shaded toward its foot, and over the foot the kind of day in a
/// clear capsule, the title in the title role, the sura and passage. The whole card opens the
/// Daily reading; at its foot Learn leads, Flashcards (the deck on its cover) beside it in the
/// media glass, either only where the day has it. A day with no painting stands on its
/// tile. It fills the height of the row it stands in.
struct DailyCard: View {
  let day: QuranDay
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @Environment(Player.self) private var player
  @State private var studying: QuranDay?
  /// Flashcards pressed in the study, which opens the deck once the sheet is down.
  @State private var cardsAfterStudy = false

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      Text(day.kind == .passage ? "Passage" : "Topic")
        .role(WSTokens.Role.caption, weight: .semibold)
        .padding(.horizontal, WSTokens.Space.sm)
        .padding(.vertical, WSTokens.Space.xs / 2)
        .mediaGlass(in: Capsule())
      VStack(alignment: .leading, spacing: WSTokens.Space.xs / 2) {
        Text(verbatim: day.theme)
          .role(WSTokens.Role.title)
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityAddTraits(.isHeader)
        if let reference {
          Text(verbatim: reference)
            .role(WSTokens.Role.subhead)
            .opacity(0.78)
            .lineLimit(1)
        }
      }
      if day.hasCards || day.hasStudy {
        actions.padding(.top, WSTokens.Space.xs)
      }
    }
    .foregroundStyle(WSTokens.Color.accentInk)
    .padding(WSTokens.Space.md + WSTokens.Space.xs)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
    .background { DailyArt(chapter: day.chapter, seed: day.date, pixels: 1200, shade: .foot) }
    // The day, at the top trailing corner: the way to the calendar, said as today's date.
    .overlay(alignment: .topTrailing) {
      Button {
        Haptics.play(.open)
        router.show(.daily())
      } label: {
        Label(DailyCalendar.format(day.date, .dateTime.month(.wide).day()), systemImage: "calendar").lineLimit(1)
      }
      .mediaAction(size: .small)
      .accessibilityHint(Text("Opens the calendar"))
      .padding(WSTokens.Space.md)
    }
    .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .environment(\.colorScheme, .dark)
    .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    // The card opens the Daily reading; Learn and Flashcards, buttons of their own, take their own taps.
    .onTapGesture {
      Haptics.play(.open)
      router.show(.daily())
    }
    .accessibilityElement(children: .contain)
    .accessibilityAction(named: Text("Open Daily reading")) { router.show(.daily()) }
    .sheet(item: $studying, onDismiss: {
      guard cardsAfterStudy else { return }
      cardsAfterStudy = false
      router.deck = day
    }) { day in
      StudySheet(day: day, cards: day.hasCards ? {
        cardsAfterStudy = true
        studying = nil
      } : nil)
      .environment(session)
      .environment(player)
      .environment(router)
    }
  }

  /// "Sura 12 · 12:4 to 20", as the site's card says it: the title already names the day.
  private var reference: String? {
    guard let chapter = day.passage?.from.chapter ?? day.chapter else { return nil }
    return [String(localized: "Sura \(chapter)"), day.range].compactMap { $0 }.joined(separator: " · ")
  }

  /// Both at the large size, one height, side by side and each label whole: the row keeps its own
  /// width, and the row of cards gives the card the room (`TodayRow`) rather than cut a label.
  private var actions: some View {
    HStack(spacing: WSTokens.Space.sm) {
      if day.hasStudy {
        Button { studying = day } label: { Label("Learn", systemImage: "book").lineLimit(1) }
          .primaryAction(size: .large, feel: .open)
      }
      if day.hasCards {
        Button { router.deck = day } label: { Label("Flashcards", systemImage: "rectangle.stack").lineLimit(1) }
          .mediaAction(size: .large)
      }
    }
    .fixedSize(horizontal: true, vertical: false)
  }
}

/// A day as a line under its title: "Sura 12, Joseph · 12:4 to 20"; a topic without a passage
/// names its cover's sura alone; a day with neither, nothing.
@MainActor
enum DailyReference {
  static func of(_ day: QuranDay) -> String {
    guard let chapter = day.passage?.from.chapter ?? day.chapter else { return "" }
    let name = Catalog.shared.chapter(chapter).map { String(localized: "Sura \(chapter), \($0.title)") }
      ?? String(localized: "Sura \(chapter)")
    return [name, day.range].compactMap { $0 }.joined(separator: " · ")
  }
}
