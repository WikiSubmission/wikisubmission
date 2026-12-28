import AppIntents
import SwiftUI
import WidgetKit
import WSTokens

/// The day's verse on the Home Screen and the Lock Screen, as the Quran tab's card has it: the
/// day's theme over the verse, whole where it fits, in the book's serif, its citation at the
/// foot, and at the head's trailing end Another verse, which draws one from the whole book in its
/// place for the day (`AnotherVerseIntent`). The verses are what the app shared last
/// (`WidgetVerseStore`); a day the app has not been opened on shows one drawn for the day from
/// the pool, as the tab does for a day with no verse. A tap opens the verse in its sura.
struct VerseOfTheDayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: WidgetVerseStore.kind, provider: VerseProvider()) { entry in
      VerseWidgetView(entry: entry)
    }
    .configurationDisplayName("Verse of the day")
    .description("A verse each day, and another at a tap.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
  }
}

/// A moment of the widget: the verse it shows, nil while the app has shared none, and its theme
/// where it is the day's own or "Another verse" where one was drawn, which VoiceOver says.
struct VerseEntry: TimelineEntry {
  let date: Date
  let verse: WidgetVerse?
  let theme: String
  /// The words are in a translation written right to left (`Quotation.rightToLeft`).
  var rightToLeft = false
  /// The verse's sura painted, decoded for the widget (`VerseCover`); nil where none is made.
  var cover: UIImage? = nil
}

/// The long side a painting is decoded at: the widest a medium widget stands, three times over.
private let coverPixels = 1100

/// An entry now, standing until the day turns in UTC, when the day's verse changes, or until the
/// app writes new verses or a draw asks for a redraw.
struct VerseProvider: TimelineProvider {
  func placeholder(in context: Context) -> VerseEntry {
    VerseEntry(date: .now, verse: .sample, theme: "Verse of the day")
  }

  func getSnapshot(in context: Context, completion: @escaping (VerseEntry) -> Void) {
    // The gallery shows a verse before the app has shared any, so the widget is seen as it will be.
    let entry = Self.entry(now: .now)
    completion(Self.painted(entry.verse == nil && context.isPreview ? VerseEntry(date: .now, verse: .sample, theme: "Verse of the day") : entry))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<VerseEntry>) -> Void) {
    let now = Date.now
    completion(Timeline(entries: [Self.painted(Self.entry(now: now))], policy: .after(WidgetVerseStore.nextDay(after: now))))
  }

  /// The entry with its sura's painting, where one is made.
  static func painted(_ entry: VerseEntry) -> VerseEntry {
    var entry = entry
    entry.cover = entry.verse.flatMap { VerseCover.image(sura: $0.sura, pixels: coverPixels) }
    return entry
  }

  /// The verse to show now: one drawn today in place of the day's; else the day's own where the
  /// app shared today's; else one picked for the day from the pool.
  static func entry(now: Date) -> VerseEntry {
    guard let kept = WidgetVerseStore.read() else { return VerseEntry(date: now, verse: nil, theme: "") }
    let today = WidgetVerseStore.today(now)
    let rightToLeft = Quotation.rightToLeft.contains(kept.translation)
    if let key = WidgetVerseStore.drawn(on: today), let drawn = (kept.pool + [kept.today].compactMap { $0 }).first(where: { $0.key == key }) {
      return VerseEntry(date: now, verse: drawn, theme: String(localized: "Another verse"), rightToLeft: rightToLeft)
    }
    if kept.date == today, let verse = kept.today {
      return VerseEntry(date: now, verse: verse, theme: kept.theme ?? String(localized: "Verse of the day"), rightToLeft: rightToLeft)
    }
    return VerseEntry(date: now, verse: WidgetVerseStore.dayPick(from: kept.pool, on: now), theme: String(localized: "Verse of the day"), rightToLeft: rightToLeft)
  }
}

/// Another verse: one drawn from the pool the app shared, never the one showing, kept for the day
/// so the widget holds it through its redraws and opens on the day's verse again tomorrow.
struct AnotherVerseIntent: AppIntent {
  static let title: LocalizedStringResource = "Another verse"
  static let description: IntentDescription? = IntentDescription("Draws another verse from the whole Quran.")

  func perform() async throws -> some IntentResult {
    let now = Date.now
    let today = WidgetVerseStore.today(now)
    guard let kept = WidgetVerseStore.read() else { return .result() }
    let showing = VerseProvider.entry(now: now).verse?.key
    let choices = kept.pool.filter { $0.key != showing }
    if let next = choices.randomElement() { WidgetVerseStore.draw(next.key, on: today) }
    return .result()
  }
}

extension WidgetVerse {
  /// The verse the gallery and the previews show before the app has shared any.
  static let sample = WidgetVerse(
    key: "2:286",
    text: "GOD never burdens a soul beyond its means: to its credit is what it earns, and against it is what it commits.",
    citation: "The Heifer, 2:286"
  )

  /// A verse too long to stand whole, for the previews: the widget cuts it at its last line.
  static let long = WidgetVerse(
    key: "2:255",
    text: "GOD: there is no other god besides Him, the Living, the Eternal. Never a moment of unawareness or slumber overtakes Him. To Him belongs everything in the heavens and everything on earth. Who could intercede with Him, except in accordance with His will? He knows their past, and their future. No one attains any knowledge, except as He wills. His dominion encompasses the heavens and the earth, and ruling them never burdens Him. He is the Most High, the Great.",
    citation: "The Heifer, 2:255"
  )
}

/// One entry drawn for its family: the verse over its sura's painting, as the Quran's front
/// stands a sura on its cover, darkened at its head and foot so the words read on it, the
/// verse in the book's face taking the card, whole where it fits (`VerseWords`), and a strip at
/// the foot with the sura's name and the verse's key and Another verse at the trailing end. Where no painting is made,
/// the sura's tone. Where iOS draws the widget in one tone (tinted, clear and glass, and the
/// Lock Screen), no painting: the panel and the system's inks, as the Prayer times widget
/// stands. A draw crosses from the verse shown to the one drawn, as the card does. On the Lock
/// Screen the citation leads and the verse follows, two lines; a button has no place there.
struct VerseWidgetView: View {
  let entry: VerseEntry
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetRenderingMode) private var mode

  /// The painting shows in full color alone; the one-tone modes draw on the panel.
  private var painted: Bool { mode == .fullColor && family != .accessoryRectangular && entry.verse != nil }

  var body: some View {
    content
      .dynamicTypeSize(...DynamicTypeSize.large)
      .widgetURL(entry.verse.map { WidgetVerseStore.link($0.key) } ?? URL(string: "https://wikisubmission.org/quran")!)
      .containerBackground(for: .widget) {
        if family == .accessoryRectangular {
          Color.clear
        } else if painted, let verse = entry.verse {
          backdrop(verse)
        } else {
          WSTokens.Color.panel
        }
      }
  }

  /// The sura's painting filling the card, or its tone, under the shade that the Quran's front
  /// gives a cover its words stand on: dark at the head, clear through the middle, darker at
  /// the foot, where the strip stands.
  private func backdrop(_ verse: WidgetVerse) -> some View {
    ZStack {
      ChapterTone.tone(verse.sura)
      if let cover = entry.cover {
        Image(uiImage: cover).resizable().scaledToFill()
      }
      LinearGradient(
        stops: [
          .init(color: .black.opacity(0.55), location: 0),
          .init(color: .black.opacity(0.25), location: 0.5),
          .init(color: .black.opacity(0.7), location: 1),
        ],
        startPoint: .top,
        endPoint: .bottom
      )
    }
  }

  @ViewBuilder
  private var content: some View {
    // On a painting the inks are the white and the white held back; otherwise the widget's own.
    let ink = painted ? WidgetInk.onCover : WidgetInk(mode: mode)
    if let verse = entry.verse {
      if family == .accessoryRectangular {
        VStack(alignment: .leading, spacing: 2) {
          Text(verse.citation).role(WSTokens.Role.caption, weight: .semibold).widgetAccentable()
          Text(verse.text).role(WSTokens.Role.subhead).lineLimit(2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
      } else {
        VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
          // The verse and its citation change as one, crossing to the verse drawn.
          Group {
            VerseWords(text: verse.text, rightToLeft: entry.rightToLeft, small: family == .systemSmall, ink: ink)
              .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            HStack(alignment: .center, spacing: WSTokens.Space.sm) {
              // The sura's name in the first ink, its key in the second, as the prayer widget
              // sets its lead and the rest.
              (Text(verse.suraName).foregroundStyle(ink.primary) + Text(" ") + Text(verse.key).foregroundStyle(ink.secondary))
                .role(WSTokens.Role.caption)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
              Spacer(minLength: 0)
              Button(intent: AnotherVerseIntent()) {
                Image(systemName: "arrow.clockwise")
                  .font(.system(size: WSTokens.Role.caption.size, weight: .semibold))
                  .foregroundStyle(ink.primary)
                  .frame(width: WSTokens.Icon.lg, height: WSTokens.Icon.lg)
                  .background(ink.track, in: Circle())
              }
              .buttonStyle(.plain)
              .accessibilityLabel("Another verse")
            }
          }
          .id(verse.key)
          .transition(.opacity)
          .invalidatableContent()
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(entry.theme). \(verse.text) \(verse.citation)")
      }
    } else if family == .accessoryRectangular {
      Text("Open the Quran in WikiSubmission")
        .role(WSTokens.Role.labelSm)
        .frame(maxWidth: .infinity, alignment: .leading)
    } else {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        Image(systemName: "book.closed")
          .role(WSTokens.Role.heading)
          .foregroundStyle(ink.tertiary)
          .accessibilityHidden(true)
        Spacer(minLength: 0)
        Text("Open the Quran in WikiSubmission")
          .role(WSTokens.Role.subhead)
          .foregroundStyle(ink.secondary)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
  }
}

extension WidgetInk {
  /// The inks on a painting: the cover's white, the white held back for the second, and a wash
  /// of it for the button's disk, as a poster's words stand (`Poster`).
  static var onCover: WidgetInk {
    WidgetInk(
      mode: .fullColor,
      primary: AnyShapeStyle(WSTokens.Color.accentInk),
      secondary: AnyShapeStyle(WSTokens.Color.accentInk.opacity(0.85)),
      tertiary: AnyShapeStyle(WSTokens.Color.accentInk.opacity(0.7)),
      track: AnyShapeStyle(WSTokens.Color.accentInk.opacity(0.22))
    )
  }
}

/// The verse's words in the book's face, quoted, as large as the room lets them stand whole: at
/// the card's quote size, then the body's, then the subhead's, each at its role's leading and
/// only where every word fits. A verse too long for even that fills the room at the subhead's
/// size, drawn a little smaller first where that lets it in whole, and cut at the room's last
/// line past that. The small widget starts a size down, since its room is half the medium's.
private struct VerseWords: View {
  let text: String
  /// Set from the right, as the app sets a right to left translation.
  let rightToLeft: Bool
  let small: Bool
  let ink: WidgetInk

  var body: some View {
    if small {
      ViewThatFits(in: .vertical) {
        words(WSTokens.Role.body).fixedSize(horizontal: false, vertical: true)
        words(WSTokens.Role.subhead).fixedSize(horizontal: false, vertical: true)
        words(WSTokens.Role.subhead).minimumScaleFactor(0.8)
      }
    } else {
      ViewThatFits(in: .vertical) {
        words(WSTokens.Role.quote).fixedSize(horizontal: false, vertical: true)
        words(WSTokens.Role.body).fixedSize(horizontal: false, vertical: true)
        words(WSTokens.Role.subhead).fixedSize(horizontal: false, vertical: true)
        words(WSTokens.Role.subhead).minimumScaleFactor(0.8)
      }
    }
  }

  /// The words at a role's size and leading: the face's own line height is about a fifth over
  /// the size, and the role's leading adds the rest.
  private func words(_ role: WSTokens.TextRole) -> some View {
    Text(verbatim: Quotation.marks(text, rightToLeft: rightToLeft))
      .font(Font(rightToLeft ? BookFace.naskh(role.size) ?? BookFace.font(role.size) : BookFace.font(role.size)))
      .lineSpacing(rightToLeft ? 0 : max(0, role.lineHeight - role.size * 1.2))
      .modifier(NaskhLine(points: rightToLeft ? BookFace.naskhLine(role) : nil))
      .foregroundStyle(ink.primary)
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .environment(\.layoutDirection, rightToLeft ? .rightToLeft : .leftToRight)
  }
}

// MARK: Previews

#Preview("Small", as: .systemSmall) {
  VerseOfTheDayWidget()
} timeline: {
  VerseEntry(date: .now, verse: .sample, theme: "Mercy")
  VerseEntry(date: .now, verse: .long, theme: "Another verse")
  VerseEntry(date: .now, verse: nil, theme: "")
}

#Preview("Medium", as: .systemMedium) {
  VerseOfTheDayWidget()
} timeline: {
  VerseEntry(date: .now, verse: .sample, theme: "Mercy")
  VerseEntry(date: .now, verse: .long, theme: "Another verse")
}

#Preview("Rectangular", as: .accessoryRectangular) {
  VerseOfTheDayWidget()
} timeline: {
  VerseEntry(date: .now, verse: .sample, theme: "Mercy")
}
