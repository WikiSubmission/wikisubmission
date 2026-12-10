import AVKit
import SwiftUI
import WSTokens

/// How to pray, among Practices' cards as the site sets it under its prayer times
/// (`apps/web/app/practices/prayer-guide.tsx`): a quiet card, headed as the modules are, that
/// opens the guide. No accent, so it stands back among the cards beside the live prayers.
struct PrayerGuideCard: View {
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        HStack(spacing: WSTokens.Space.xs) {
          Image(systemName: "figure.stand")
          Text(PrayerGuide.title).textCase(.uppercase)
          Spacer(minLength: 0)
          Image(systemName: "chevron.right")
        }
        .role(WSTokens.Role.caption, weight: .semibold)
        .foregroundStyle(WSTokens.Color.ink3)
        .accessibilityHidden(true)
        Text(PrayerGuide.line)
          .role(WSTokens.Role.label)
          .foregroundStyle(WSTokens.Color.ink1)
          .fixedSize(horizontal: false, vertical: true)
      }
      .padding(WSTokens.Space.md)
      .frame(maxWidth: .infinity, alignment: .leading)
      .glassSurface()
      .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    }
    .cardLink()
    .accessibilityElement(children: .combine)
    .accessibilityLabel(PrayerGuide.title)
    .accessibilityHint(PrayerGuide.line)
  }
}

/// The guide, a sheet at full height as a study is (docs/Rules/ios.md). It opens on its contents,
/// every step under its part as a grouped list, so the whole prayer is seen at once and any step
/// is one tap away. A step is pushed on the sheet's own stack, so the bar's way back returns to
/// the contents. A verse cited in a step opens its own sheet over this one, and closing it returns
/// to the same step, as the site's guide does.
struct PrayerGuideSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(Router.self) private var router
  @State private var verse: VerseKey?

  /// A page where it stands: its number in the whole guide, its part, and its place in the part.
  fileprivate struct Placed: Identifiable {
    let number: Int
    let part: Int
    let index: Int
    let page: PrayerGuide.Page
    var id: String { page.id }
  }

  fileprivate static let pages: [Placed] = {
    var all: [Placed] = []
    for (part, p) in PrayerGuide.parts.enumerated() {
      for (index, page) in p.pages.enumerated() {
        all.append(Placed(number: all.count, part: part, index: index, page: page))
      }
    }
    return all
  }()

  var body: some View {
    NavigationStack {
      PrayerGuideContents(
        close: { dismiss() },
        watch: {
          dismiss()
          router.open(link: PrayerGuide.recordingWork)
        }
      )
    }
    // Set on the stack, not on its root, so a step pushed on it catches a verse's link too.
    .environment(\.openURL, OpenURLAction { url in
      guard let key = Self.verse(url) else { return .systemAction }
      verse = key
      return .handled
    })
    .presentationDetents([.large])
    .sheet(item: $verse) { key in
      NavigationStack { VerseSheet(key: key) }
    }
  }

  // MARK: Citations

  /// A verse cited in a paragraph, "[2:144]", as a link the sheet catches (`verse(_:)`).
  nonisolated static func prose(_ text: String) -> AttributedString {
    var out = AttributedString()
    let ns = text as NSString
    guard let citation = try? NSRegularExpression(pattern: #"\[(\d+):(\d+)\]"#) else { return AttributedString(text) }
    var from = 0
    for match in citation.matches(in: text, range: NSRange(location: 0, length: ns.length)) {
      out += AttributedString(ns.substring(with: NSRange(location: from, length: match.range.location - from)))
      var link = AttributedString(ns.substring(with: match.range))
      let chapter = ns.substring(with: match.range(at: 1))
      let number = ns.substring(with: match.range(at: 2))
      link.link = URL(string: "\(scheme):\(chapter):\(number)")
      out += link
      from = match.range.location + match.range.length
    }
    out += AttributedString(ns.substring(from: from))
    return out
  }

  /// A link's own scheme, so a verse in the guide never leaves the app.
  nonisolated fileprivate static let scheme = "wsverse"

  nonisolated static func verse(_ url: URL) -> VerseKey? {
    guard url.scheme == scheme else { return nil }
    return VerseKey(String(url.absoluteString.dropFirst(scheme.count + 1)))
  }
}

// MARK: The contents

/// What the guide holds, as the system lists a book's chapters: a section a part, a row a step
/// with its picture, each opening the guide at that step; then the whole recording. A part of one
/// page stands without a heading, since its row already says its name.
private struct PrayerGuideContents: View {
  let close: () -> Void
  let watch: () -> Void

  var body: some View {
    List {
      ForEach(Array(PrayerGuide.parts.enumerated()), id: \.element.id) { index, part in
        Section {
          ForEach(PrayerGuideSheet.pages.filter { $0.part == index }) { placed in
            NavigationLink {
              PrayerGuideSteps(start: placed.number, close: close)
            } label: {
              Label {
                Text(placed.page.title).foregroundStyle(WSTokens.Color.ink1)
              } icon: {
                PrayerPicture(id: placed.page.id, side: WSTokens.Icon.lg)
                  .foregroundStyle(WSTokens.Color.ink1)
              }
            }
            .panelRows()
          }
        } header: {
          if part.pages.count > 1 { Text(part.title) }
        }
      }
      Section {
        Button(action: watch) {
          Label {
            Text(PrayerGuide.whole).foregroundStyle(WSTokens.Color.ink1)
          } icon: {
            Image(systemName: "play.rectangle").foregroundStyle(WSTokens.Color.accent)
          }
        }
        .panelRows()
      }
    }
    .listStyle(.insetGrouped)
    .groupedBackground()
    .navigationTitle(PrayerGuide.title)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .topBarLeading) {
        Button("Close", systemImage: "xmark") { close() }
      }
    }
  }
}

// MARK: The steps

/// The guide's steps one at a time, opened at the step chosen in the contents. The bar names the
/// part, and the step says where it stands in it; a step slides in from the way it was reached;
/// Previous and Next stand at the foot, Next leading, with Done in its place on the last step.
private struct PrayerGuideSteps: View {
  let close: () -> Void
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var at: Int
  /// Whether the last move went ahead, which side the next step slides in from.
  @State private var ahead = true

  init(start: Int, close: @escaping () -> Void) {
    self.close = close
    _at = State(initialValue: start)
  }

  private var current: PrayerGuideSheet.Placed { PrayerGuideSheet.pages[at] }
  private var part: PrayerGuide.Part { PrayerGuide.parts[current.part] }
  private var last: Bool { at == PrayerGuideSheet.pages.count - 1 }

  var body: some View {
    ZStack {
      ScrollView {
        page(current)
          .padding(.horizontal, WSTokens.Space.sheetMargin)
          .padding(.vertical, WSTokens.Space.md)
          .frame(maxWidth: WSTokens.Screen.sheet, alignment: .leading)
          .frame(maxWidth: .infinity)
      }
      // A step of its own: a new scroll, at its top, sliding in from the way it was reached.
      .id(at)
      .transition(turn)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .clipped()
    .pageBackground()
    .navigationTitle(part.title)
    .navigationBarTitleDisplayMode(.inline)
    .safeAreaInset(edge: .bottom, spacing: 0) { foot }
  }

  // MARK: Moving

  /// The incoming step slides a short way in from the side it was reached from and fades up; the
  /// outgoing one fades, so the two never cross. Under Reduce Motion, a fade alone.
  private var turn: AnyTransition {
    guard !reduceMotion else { return .opacity }
    let edge: Edge = ahead ? .trailing : .leading
    return .asymmetric(insertion: .push(from: edge), removal: .opacity)
  }

  private func go(_ page: Int) {
    let target = min(max(page, 0), PrayerGuideSheet.pages.count - 1)
    guard target != at else { return }
    ahead = target > at
    withAnimation(reduceMotion ? nil : WSTokens.Motion.Curve.settle(WSTokens.Motion.settle * 1.4)) {
      at = target
    }
  }

  // MARK: A step

  /// Where the step stands in its part, its picture bare beside its title, then what it holds. A
  /// part of one page says no place.
  private func page(_ placed: PrayerGuideSheet.Placed) -> some View {
    let count = PrayerGuide.parts[placed.part].pages.count
    return VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        if count > 1 {
          Text(PrayerGuide.place(placed.index + 1, of: count))
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink3)
            .monospacedDigit()
        }
        HStack(alignment: .center, spacing: WSTokens.Space.md) {
          PrayerPicture(id: placed.page.id, side: WSTokens.Space.xl)
            .foregroundStyle(WSTokens.Color.ink2)
            .accessibilityHidden(true)
          Text(placed.page.title)
            .role(WSTokens.Role.heading)
            .foregroundStyle(WSTokens.Color.ink1)
            .accessibilityAddTraits(.isHeader)
            .fixedSize(horizontal: false, vertical: true)
        }
      }
      switch placed.page {
      case .step(let step): StepBody(step: step)
      case .units: UnitsBody()
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  // MARK: The foot

  /// Previous, quiet, and Next leading, the width shared, on the bar a study's foot stands on; on
  /// the last step Done in Next's place, which closes the guide.
  private var foot: some View {
    HStack(spacing: WSTokens.Space.sm) {
      Button { go(at - 1) } label: {
        Label(PrayerGuide.previous, systemImage: "chevron.left").frame(maxWidth: .infinity)
      }
      .glassAction()
      .disabled(at == 0)
      if last {
        Button(action: close) {
          Text(PrayerGuide.done).frame(maxWidth: .infinity)
        }
        .primaryAction(feel: .success)
      } else {
        Button { go(at + 1) } label: {
          HStack(spacing: WSTokens.Space.xs) {
            Text(PrayerGuide.next)
            Image(systemName: "chevron.right")
          }
          .frame(maxWidth: .infinity)
        }
        .primaryAction()
      }
    }
    .padding(.horizontal, WSTokens.Space.sheetMargin)
    .padding(.vertical, WSTokens.Space.md)
    .dockSurface()
  }
}

// MARK: A step

/// A step's words, its numbered list, what is said in it and its clip. What is said stands as the
/// site's scripture passages: the words as they sound in the second ink, then where it is a verse
/// the meaning in the voice for scripture and the verse beneath as a link, parted by hairlines.
/// Words that are no verse keep the meaning in the second ink, since the voice is for scripture.
private struct StepBody: View {
  let step: PrayerGuide.Step

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      ForEach(step.body, id: \.self) { paragraph in
        Text(PrayerGuideSheet.prose(paragraph))
          .role(WSTokens.Role.body)
          .foregroundStyle(WSTokens.Color.ink1)
          .linkInk()
          .fixedSize(horizontal: false, vertical: true)
      }
      if !step.list.isEmpty {
        VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
          ForEach(Array(step.list.enumerated()), id: \.offset) { n, item in
            HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
              Text("\(n + 1).").monospacedDigit().foregroundStyle(WSTokens.Color.ink3)
              Text(item).foregroundStyle(WSTokens.Color.ink1).fixedSize(horizontal: false, vertical: true)
            }
            .role(WSTokens.Role.body)
          }
        }
      }
      if !step.say.isEmpty {
        VStack(alignment: .leading, spacing: 0) {
          ForEach(Array(step.say.enumerated()), id: \.element) { n, saying in
            if n > 0 {
              Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline)
            }
            said(saying)
              .padding(.top, n == 0 ? 0 : WSTokens.Space.md)
              .padding(.bottom, WSTokens.Space.md)
          }
        }
      }
      if let clip = step.clip {
        ClipPlayer(clip: clip)
      }
    }
  }

  private func said(_ saying: PrayerGuide.Saying) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      Text(saying.words)
        .role(WSTokens.Role.label)
        .foregroundStyle(saying.verse == nil ? WSTokens.Color.ink1 : WSTokens.Color.ink2)
      if let verse = saying.verse {
        Text(saying.meaning)
          .role(WSTokens.Role.quote)
          .foregroundStyle(WSTokens.Color.ink1)
        Link("Quran \(verse.description)", destination: URL(string: "\(PrayerGuideSheet.scheme):\(verse.description)")!)
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.accent)
      } else {
        Text(saying.meaning)
          .role(WSTokens.Role.body)
          .foregroundStyle(WSTokens.Color.ink2)
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// How many units each prayer has: a row a prayer, its count at the trailing end, and its clip
/// where the recording shows it whole; then the note on the count.
private struct UnitsBody: View {
  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      ForEach(PrayerGuide.units, id: \.prayer) { row in
        VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
          HStack {
            Text(row.prayer).foregroundStyle(WSTokens.Color.ink1)
            Spacer()
            Text("\(row.units) units").monospacedDigit().foregroundStyle(WSTokens.Color.ink2)
          }
          .role(WSTokens.Role.label)
          if let clip = row.clip {
            ClipPlayer(clip: clip)
          } else {
            Text(PrayerGuide.unitsSame).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
          }
        }
      }
      Text(PrayerGuide.unitsNote)
        .role(WSTokens.Role.caption)
        .foregroundStyle(WSTokens.Color.ink3)
        .fixedSize(horizontal: false, vertical: true)
    }
  }
}

// MARK: A clip

/// A stretch of the recording, played where it stands in the system's player, loaded only once it
/// is asked for: it starts at the stretch and stops at its end (`forwardPlaybackEndTime`).
private struct ClipPlayer: View {
  let clip: PrayerGuide.Clip
  @State private var player: AVPlayer?

  private var length: String {
    let s = Int(max(0, clip.to - clip.from))
    return "\(s / 60):\(String(format: "%02d", s % 60))"
  }

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      if let player {
        SystemVideoPlayer(player: player)
          .aspectRatio(WSTokens.Aspect.video, contentMode: .fit)
          .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
        Button { stop() } label: {
          Text(PrayerGuide.hide)
        }
        .glassAction(size: .small)
      } else {
        Button { play() } label: {
          Label("\(PrayerGuide.watch) · \(length)", systemImage: "play.fill")
        }
        .glassAction(size: .small)
        .accessibilityLabel("\(PrayerGuide.watch), \(length)")
      }
    }
    .onDisappear { stop() }
  }

  private func play() {
    guard let url = PrayerGuide.recordingFile else { return }
    let item = AVPlayerItem(url: url)
    item.forwardPlaybackEndTime = CMTime(seconds: clip.to, preferredTimescale: 600)
    let next = AVPlayer(playerItem: item)
    next.seek(to: CMTime(seconds: clip.from, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
    next.play()
    player = next
  }

  private func stop() {
    player?.pause()
    player = nil
  }
}

// MARK: Pictures

/// Each page's picture, by the step's id as the site's are (`prayer-pictograms.tsx`): the prayer's
/// positions drawn from the side as the brochure draws them, in the symbols' own stroke, and the
/// system's symbols for the rest. Bare in the ink around it, in a square of the side given: a
/// row's glyph in the contents, larger beside a step's title.
private struct PrayerPicture: View {
  let id: String
  let side: CGFloat

  var body: some View {
    Group {
      if let posture = Posture(id: id) {
        // The site's stroke, 1.6 on its 24 square, at this square's scale.
        posture.stroke(style: StrokeStyle(lineWidth: side / 15, lineCap: .round, lineJoin: .round))
      } else {
        Image(systemName: Self.symbol[id] ?? "circle")
          .resizable()
          .scaledToFit()
          .padding(side / 8)
      }
    }
    .frame(width: side, height: side)
  }

  private static let symbol: [String: String] = [
    "why": "heart",
    "times": "clock",
    "ablution": "drop",
    "keeping": "drop",
    "direction": "location.north.line",
    "intention": "text.bubble",
    "key": "book",
    "next-unit": "arrow.counterclockwise",
    "units": "list.bullet",
    "god-alone": "info.circle",
    "tone": "waveform",
    "missed": "clock.arrow.circlepath",
    "group": "person.3",
    "friday": "calendar",
    "friday-sermons": "quote.bubble",
  ]
}

/// A position of the prayer as a line drawing on a 24 square, scaled to its frame: the head a
/// circle, the body and limbs as strokes, and the floor beneath where one is drawn.
private struct Posture: Shape {
  enum Kind { case standing, handsRaised, bowing, prostration, sitting, greeting }
  let kind: Kind

  init?(id: String) {
    switch id {
    case "what", "rising": kind = .standing
    case "opening": kind = .handsRaised
    case "bowing": kind = .bowing
    case "prostration": kind = .prostration
    case "witness": kind = .sitting
    case "greeting": kind = .greeting
    default: return nil
    }
  }

  func path(in rect: CGRect) -> Path {
    let unit = min(rect.width, rect.height) / 24
    let origin = CGPoint(x: rect.midX - 12 * unit, y: rect.midY - 12 * unit)
    func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: origin.x + x * unit, y: origin.y + y * unit) }
    var path = Path()
    func head(_ x: CGFloat, _ y: CGFloat) {
      path.addEllipse(in: CGRect(x: origin.x + (x - 2) * unit, y: origin.y + (y - 2) * unit, width: 4 * unit, height: 4 * unit))
    }
    func line(_ points: (CGFloat, CGFloat)...) {
      guard let first = points.first else { return }
      path.move(to: p(first.0, first.1))
      for point in points.dropFirst() { path.addLine(to: p(point.0, point.1)) }
    }
    func floor() { line((3, 21.5), (21, 21.5)) }
    switch kind {
    case .standing:
      head(12, 4)
      line((12, 6.5), (12, 14))
      line((12, 8.5), (9.5, 13.5))
      line((12, 8.5), (14.5, 13.5))
      line((12, 14), (10, 21))
      line((12, 14), (14, 21))
    case .handsRaised:
      head(12, 5)
      line((12, 7.5), (12, 14.5))
      line((12, 9.5), (8.5, 9), (8, 5))
      line((12, 9.5), (15.5, 9), (16, 5))
      line((12, 14.5), (10, 21))
      line((12, 14.5), (14, 21))
    case .bowing:
      head(18, 10.5)
      line((7.5, 21), (7.5, 11.5), (16, 11.5))
      line((14, 11.5), (8.5, 16))
      floor()
    case .prostration:
      head(18, 18.5)
      line((3.5, 21), (9.5, 21), (9, 13.5), (16, 17.5))
      line((14, 16.5), (15, 21))
      floor()
    case .sitting:
      head(9, 5)
      line((9, 7.5), (9, 16.5))
      line((9, 10), (13, 16))
      line((9, 16.5), (14.5, 21), (4.5, 21))
      floor()
    case .greeting:
      head(12, 6)
      line((12, 8.5), (12, 16.5))
      line((12, 11), (9, 16))
      line((12, 11), (15, 16))
      line((7.5, 21), (16.5, 21))
      path.move(to: p(6.5, 4.5))
      path.addQuadCurve(to: p(6.5, 8.5), control: p(5, 6.5))
      path.move(to: p(17.5, 4.5))
      path.addQuadCurve(to: p(17.5, 8.5), control: p(19, 6.5))
    }
    return path
  }
}
