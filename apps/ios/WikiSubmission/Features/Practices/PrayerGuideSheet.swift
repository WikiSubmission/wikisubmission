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

/// The guide, a sheet at full height as a study is (docs/Rules/ios.md): the inline title, Close at
/// the leading end, the progress under the bar (a segment a part, its pages as dots beneath), one
/// page at a time that slides in from the way it was reached, and Back and Next at the foot, Next
/// leading. A verse cited in a page opens its own sheet over this one, and closing it returns to
/// the same page, as the site's guide does.
struct PrayerGuideSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(Router.self) private var router
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var at = 0
  /// Whether the last move went ahead, which side the next page slides in from.
  @State private var ahead = true
  @State private var verse: VerseKey?

  /// A page where it stands: its part, and its place within the part.
  private struct Placed: Identifiable {
    let part: Int
    let index: Int
    let page: PrayerGuide.Page
    var id: String { page.id }
  }

  private static let pages: [Placed] = {
    var all: [Placed] = []
    for (part, p) in PrayerGuide.parts.enumerated() {
      for (index, page) in p.pages.enumerated() {
        all.append(Placed(part: part, index: index, page: page))
      }
    }
    return all
  }()

  /// The first page of each part, where its segment goes.
  private static let starts: [Int] = {
    var firsts: [Int] = []
    var at = 0
    for part in PrayerGuide.parts {
      firsts.append(at)
      at += part.pages.count
    }
    return firsts
  }()

  private var current: Placed { Self.pages[at] }
  private var last: Bool { at == Self.pages.count - 1 }

  var body: some View {
    NavigationStack {
      VStack(spacing: 0) {
        progress
          .padding(.horizontal, WSTokens.Space.md)
          .padding(.bottom, WSTokens.Space.sm)
        ZStack {
          ScrollView {
            page(current)
              .padding(.horizontal, WSTokens.Space.md)
              .padding(.vertical, WSTokens.Space.md)
              .frame(maxWidth: WSTokens.Screen.sheet, alignment: .leading)
              .frame(maxWidth: .infinity)
          }
          .scrollIndicators(.hidden)
          .bareScrollEdges()
          // A page of its own: a new scroll, at its top, sliding in from the way it was reached.
          .id(at)
          .transition(turn)
        }
        .frame(maxHeight: .infinity)
        .clipped()
        foot
          .padding(.horizontal, WSTokens.Space.md)
          .padding(.vertical, WSTokens.Space.sm)
      }
      .navigationTitle(PrayerGuide.title)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button("Close") { dismiss() }
        }
      }
      .environment(\.openURL, OpenURLAction { url in
        guard let key = Self.verse(url) else { return .systemAction }
        verse = key
        return .handled
      })
      .pageBackground()
    }
    .presentationDetents([.large])
    .sheet(item: $verse) { key in
      NavigationStack { VerseSheet(key: key) }
    }
  }

  // MARK: Moving

  /// The incoming page slides a short way in from the side it was reached from and fades up; the
  /// outgoing one fades, so the two never cross. Under Reduce Motion, a fade alone.
  private var turn: AnyTransition {
    guard !reduceMotion else { return .opacity }
    let edge: Edge = ahead ? .trailing : .leading
    return .asymmetric(insertion: .push(from: edge), removal: .opacity)
  }

  private func go(_ page: Int) {
    let target = min(max(page, 0), Self.pages.count - 1)
    guard target != at else { return }
    ahead = target > at
    withAnimation(reduceMotion ? nil : WSTokens.Motion.Curve.settle(WSTokens.Motion.settle * 1.4)) {
      at = target
    }
  }

  // MARK: The progress

  /// A segment a part, filled as far as its pages are read, its short name beneath and a check
  /// once it is passed; a tap goes to its first page. Beneath, the part's pages as dots, the one
  /// open ringed, and where it stands in words.
  private var progress: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      HStack(alignment: .top, spacing: WSTokens.Space.xs) {
        ForEach(Array(PrayerGuide.parts.enumerated()), id: \.element.id) { index, part in
          segment(index, part: part)
        }
      }
      HStack(spacing: WSTokens.Space.xs) {
        ForEach(0..<PrayerGuide.parts[current.part].pages.count, id: \.self) { n in
          Circle()
            .fill(n <= current.index ? WSTokens.Color.accent : WSTokens.Color.fill2)
            .frame(width: WSTokens.Space.xs, height: WSTokens.Space.xs)
            .overlay {
              if n == current.index {
                Circle().strokeBorder(WSTokens.Color.accentOutline, lineWidth: WSTokens.hairline)
                  .padding(-WSTokens.Space.xs / 2)
              }
            }
        }
        Text(PrayerGuide.place(current.index + 1, of: PrayerGuide.parts[current.part].pages.count, in: PrayerGuide.parts[current.part].short))
          .role(WSTokens.Role.caption)
          .foregroundStyle(WSTokens.Color.ink3)
          .monospacedDigit()
          .padding(.leading, WSTokens.Space.xs)
          .contentTransition(.numericText())
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(PrayerGuide.place(current.index + 1, of: PrayerGuide.parts[current.part].pages.count, in: PrayerGuide.parts[current.part].short))
    }
  }

  private func segment(_ index: Int, part: PrayerGuide.Part) -> some View {
    let passed = index < current.part
    let here = index == current.part
    let run: CGFloat = passed ? 1 : here ? CGFloat(current.index + 1) / CGFloat(part.pages.count) : 0
    return Button { go(Self.starts[index]) } label: {
      VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
        GeometryReader { place in
          ZStack(alignment: .leading) {
            Capsule().fill(WSTokens.Color.fill2)
            Capsule().fill(WSTokens.Color.accent).frame(width: place.size.width * run)
          }
        }
        .frame(height: WSTokens.Space.xs / 1.5)
        HStack(spacing: 2) {
          if passed { Image(systemName: "checkmark") }
          Text(part.short).lineLimit(1).minimumScaleFactor(0.8)
        }
        .role(WSTokens.Role.caption, weight: here ? .semibold : nil)
        .foregroundStyle(here ? WSTokens.Color.accent : passed ? WSTokens.Color.ink2 : WSTokens.Color.ink3)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .frame(minHeight: WSTokens.Space.hitSm, alignment: .top)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .felt(.selection)
    .accessibilityLabel(part.title)
    .accessibilityValue(passed ? "Done" : here ? "Current" : "")
  }

  // MARK: A page

  @ViewBuilder
  private func page(_ placed: Placed) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
      HStack(alignment: .center, spacing: WSTokens.Space.md) {
        PrayerPicture(id: placed.page.id)
          .frame(width: WSTokens.Space.hitLg, height: WSTokens.Space.hitLg)
          .background(WSTokens.Color.fill, in: RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous))
          .foregroundStyle(WSTokens.Color.ink2)
          .accessibilityHidden(true)
        Text(placed.page.title)
          .role(WSTokens.Role.heading)
          .foregroundStyle(WSTokens.Color.ink1)
          .accessibilityAddTraits(.isHeader)
          .fixedSize(horizontal: false, vertical: true)
      }
      switch placed.page {
      case .step(let step): StepBody(step: step)
      case .units: UnitsBody()
      }
      if at == 0 {
        Button {
          dismiss()
          router.open(link: PrayerGuide.recordingWork)
        } label: {
          Label(PrayerGuide.whole, systemImage: "play.rectangle")
        }
        .role(WSTokens.Role.subhead)
        .foregroundStyle(WSTokens.Color.accent)
        .buttonStyle(.plain)
      }
    }
  }

  // MARK: The foot

  /// Back, quiet, and Next leading, the width shared; on the last page Done in Next's place.
  private var foot: some View {
    HStack(spacing: WSTokens.Space.sm) {
      Button { go(at - 1) } label: {
        Label(PrayerGuide.back, systemImage: "chevron.left").frame(maxWidth: .infinity)
      }
      .glassAction()
      .disabled(at == 0)
      if last {
        Button { dismiss() } label: {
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
          .tint(WSTokens.Color.accent)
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
/// system's symbols for the rest.
private struct PrayerPicture: View {
  let id: String

  var body: some View {
    if let posture = Posture(id: id) {
      posture
        .stroke(style: StrokeStyle(lineWidth: 1.6, lineCap: .round, lineJoin: .round))
        .aspectRatio(1, contentMode: .fit)
        .padding(WSTokens.Space.sm)
    } else {
      Image(systemName: Self.symbol[id] ?? "circle")
        .font(.title2)
    }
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
