import SwiftUI
import WSTokens

/// Many short choices laid as a wall of brick, the site's `Bricks`: dealt into a few rows, each
/// set in from the one above, the rows near one length (the longest chip first, each to the
/// shortest row so far, then each row in the order given), weighed by the chips' drawn widths
/// once they are laid out. A wall wider than its place drifts slowly on its own in an endless loop,
/// each row looping at its own length (drawn twice, so the seam never shows, and set in by its
/// course), so every gap is a chip's gap however the rows' lengths differ; faded over two
/// hits at both ends. A pull across stops it and the wall follows the hand; let go, it flings on
/// and eases to rest, waits a while, then drifts again from where it stands. Under Reduce Motion
/// it never drifts or flings, standing at its start, but a hand still moves it. A wall that fits
/// stands still and never fades, each row centered and none set in, since a row of a chip or two
/// set in reads as out of line. Each chip is a small glass button the wall draws itself, so a
/// touch that moved the wall is never taken as a press.
struct Bricks<Item: Hashable & Sendable, Chip: View>: View {
  let items: [Item]
  var rows = 3
  /// What a chip weighs, to deal the rows evenly: its words' length.
  let weight: (Item) -> Int
  /// What a press on a chip does.
  let pick: (Item) -> Void
  /// A chip's label.
  @ViewBuilder let chip: (Item) -> Chip
  /// The chips outlined, a hairline and the second ink with no glass: things to try, set apart
  /// from a row of the reader's own beside them (their chats), which stand on the glass.
  var outlined = false
  @Environment(\.decorativeMotion) private var decorativeMotion
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  /// Where the wall stood when the drift last picked up, and when it does: the drift is worked
  /// out from these alone, so drawing a frame never changes the view's state.
  @State private var base: CGFloat = 0
  /// Whether some of the wall is on screen: a wall below the fold draws no frames.
  @State private var onScreen = true
  @State private var resumes = Date.now
  /// The hand's pull while it holds the wall, and whether the hand is pulling across rather
  /// than scrolling the page up or down, decided once a pull has gone a few points.
  @State private var dragging: CGFloat = 0
  @State private var held = false
  @State private var across: Bool?
  /// The fling a hand left: how far it carries and when it began, eased out over `flings`.
  @State private var fling: CGFloat = 0
  @State private var flung = Date.distantPast
  /// When a pull last moved the wall: a chip's button lets go under the finger even after a
  /// pull, so a press so soon after one picks nothing.
  @State private var pulled = Date.distantPast
  /// Each chip's drawn width, once laid out, to deal the rows by.
  @State private var widths: [Item: CGFloat] = [:]

  /// How far each row sets in from the first, as courses of brick lie.
  private static var courses: [CGFloat] { [0, WSTokens.Space.lg, WSTokens.Space.md] }
  private static var fade: CGFloat { WSTokens.Space.hit * 2 }
  /// Points a second: slow enough to read a chip as it passes.
  private static var drift: CGFloat { 16 }
  /// How long a hand's push holds the drift before it picks up again.
  private static var rest: TimeInterval { 2.5 }
  /// How long a fling takes to ease to rest.
  private static var flings: TimeInterval { 0.6 }
  /// How far a pull goes before it is one, and its axis decided.
  private static var decides: CGFloat { 6 }
  /// How long after a pull a chip's press is still taken as its end.
  private static var settles: TimeInterval { 0.3 }

  var body: some View {
    GeometryReader { place in
      let overflows = span > place.size.width + 1
      // The clock runs whenever the wall can move, so following the hand and the fling after it
      // are drawn every frame rather than on each change of state: while it drifts, and under
      // Reduce Motion or at rest only while a hand holds it.
      let drifts = decorativeMotion && onScreen && !reduceMotion
      TimelineView(.animation(minimumInterval: 1.0 / 60, paused: scenePhase != .active || !overflows || !(drifts || held))) { context in
        Group {
          if overflows {
            looping(at: position(at: context.date), width: place.size.width)
          } else {
            wall()
              .fixedSize()
              .frame(width: place.size.width, alignment: .center)
          }
        }
        .clipped()
        .contentShape(Rectangle())
      }
      // Beside the chips' own taps, never instead of them: a pull of a few points, not a touch
      // landing, so a press reaches its chip (a pull from the first point held every chip's tap
      // on the phone). A pull across stops the wall and follows the hand; a pull up or down is
      // the page's and leaves the wall.
      .simultaneousGesture(
        DragGesture(minimumDistance: Self.decides)
          .onChanged { value in
            guard overflows else { return }
            pulled = .now
            if !held {
              base = position(at: .now)
              fling = 0
              resumes = .distantFuture
              held = true
              across = nil
            }
            let dx = value.translation.width
            let dy = value.translation.height
            if across == nil, abs(dx) >= Self.decides || abs(dy) >= Self.decides { across = abs(dx) > abs(dy) }
            if across == true { dragging = -dx }
          }
          .onEnded { value in
            guard held else { return }
            pulled = .now
            base += dragging
            dragging = 0
            held = false
            // The hand's speed carries on and eases out, as a scroll view lets go; under Reduce
            // Motion the wall stops where the hand leaves it.
            if across == true, !reduceMotion {
              fling = -(value.predictedEndTranslation.width - value.translation.width)
              flung = .now
            }
            across = nil
            resumes = Date.now.addingTimeInterval(Self.rest + (fling == 0 ? 0 : Self.flings))
          }
      )
      .mask {
        if overflows {
          // Never past half the width, so the stops stay in order while the wall is narrower than
          // its two fades (as it is before it is laid out).
          let edge = min(0.5, Self.fade / max(1, place.size.width))
          LinearGradient(
            stops: [
              .init(color: .clear, location: 0), .init(color: .black, location: edge),
              .init(color: .black, location: 1 - edge), .init(color: .clear, location: 1),
            ],
            startPoint: .leading, endPoint: .trailing
          )
        } else {
          Color.black
        }
      }
    }
    .frame(height: height)
    .tracksVisibility($onScreen)
  }

  /// Where the wall stands at `date`: where it was left, the fling easing out since the hand let
  /// go, what has drifted since the drift picked up again, and the hand's pull while it holds.
  /// Each row wraps it onto its own length (`looping`).
  private func position(at date: Date) -> CGFloat {
    let eased = Self.eased(min(1, max(0, date.timeIntervalSince(flung) / Self.flings)))
    let carried = held ? 0 : fling * eased
    let drifted = held || reduceMotion ? 0 : CGFloat(max(0, date.timeIntervalSince(resumes))) * Self.drift
    return base + carried + drifted + dragging
  }

  /// A scroll view's ease out: fast at first, settling to rest.
  private static func eased(_ t: Double) -> CGFloat { CGFloat(1 - pow(1 - t, 3)) }

  /// The widest row, set in by its course, once every chip is laid out: what decides whether the
  /// wall fits its place or loops.
  private var span: CGFloat {
    guard items.allSatisfy({ widths[$0] != nil }) else { return 0 }
    let rows = dealt
    return rows.indices.map { length(of: rows[$0], at: $0) }.max() ?? 0
  }

  /// `x` onto one turn of `period`.
  private static func wrap(_ x: CGFloat, _ period: CGFloat) -> CGFloat {
    guard period > 0 else { return 0 }
    return ((x.truncatingRemainder(dividingBy: period)) + period).truncatingRemainder(dividingBy: period)
  }

  /// The wall standing still, as it does when it fits: each row centered under the one above,
  /// none set in, since rows of a chip or two set in by their courses stood ragged and off
  /// center; the courses are the drifting wall's, where they keep the rows' seams apart.
  private func wall() -> some View {
    VStack(alignment: .center, spacing: WSTokens.Space.xs) {
      ForEach(Array(dealt.enumerated()), id: \.offset) { _, row in
        HStack(spacing: WSTokens.Space.xs) { chips(row) }
      }
    }
  }

  /// The wall in its loop: each row drawn twice a chip's gap apart and wrapped on its own length,
  /// set in by its course, so a short row never stretches its gaps to keep up with a long one.
  private func looping(at position: CGFloat, width: CGFloat) -> some View {
    let rows = dealt
    return VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
        let course = Self.courses[index % Self.courses.count]
        let period = length(of: row, at: index) - course + WSTokens.Space.xs
        // Built once per row and only moved each frame: the chips, glass and all, are laid out
        // again only when the row changes, so the drift costs a move rather than a rebuild.
        Laid(key: row) {
          HStack(spacing: WSTokens.Space.xs) {
            chips(row)
            chips(row).accessibilityHidden(true)
          }
        }
        .equatable()
        .fixedSize()
        .offset(x: -Self.wrap(position - course, period))
        .frame(width: width, alignment: .leading)
      }
    }
  }

  /// A row's chips: small glass buttons the wall presses itself, so a pull never picks one.
  @ViewBuilder
  private func chips(_ row: [Item]) -> some View {
    ForEach(row, id: \.self) { item in
      let button = Button { if Date.now.timeIntervalSince(pulled) > Self.settles { pick(item) } } label: {
        if outlined {
          chip(item)
            // At the glass chips' weight, so an outlined question reads as firmly as one on glass.
            .role(WSTokens.Role.subhead, weight: .semibold)
            .foregroundStyle(WSTokens.Color.ink2)
            .padding(.horizontal, WSTokens.Space.sm)
            .frame(minHeight: WSTokens.Space.hitSm)
            .overlay(Capsule().strokeBorder(WSTokens.Color.hairline2, lineWidth: WSTokens.hairline))
            .contentShape(Capsule())
        } else {
          chip(item)
        }
      }
      Group {
        if outlined { button.buttonStyle(.plain) } else { button.glassAction(size: .small) }
      }
      .lineLimit(1)
      .fixedSize()
      .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { widths[item] = $0 }
    }
  }

  /// A row's drawn length: its inset, its chips and the gaps between them.
  private func length(of row: [Item], at index: Int) -> CGFloat {
    let chips = row.reduce(CGFloat(0)) { $0 + (widths[$1] ?? 0) }
    return Self.courses[index % Self.courses.count] + chips + WSTokens.Space.xs * CGFloat(max(0, row.count - 1))
  }

  /// The wall's height: its rows of small controls and the gaps between.
  private var height: CGFloat {
    let count = CGFloat(min(rows, items.count))
    return count * WSTokens.Space.hitSm + max(0, count - 1) * WSTokens.Space.xs
  }

  private var dealt: [[Item]] {
    let count = min(rows, items.count)
    guard count > 0 else { return [] }
    var rowsOut = Array(repeating: [Int](), count: count)
    // By the chips' drawn widths and each row's inset once every chip is laid out; before, by
    // their words.
    let measured = items.allSatisfy { widths[$0] != nil }
    var lengths: [CGFloat] = (0..<count).map { measured ? Self.courses[$0 % Self.courses.count] : 0 }
    let weights: [CGFloat] = items.map {
      measured ? (widths[$0] ?? 0) + WSTokens.Space.xs : CGFloat(weight($0) + 6)
    }
    for i in items.indices.sorted(by: { weights[$0] > weights[$1] }) {
      let r = lengths.indices.min { lengths[$0] < lengths[$1] } ?? 0
      rowsOut[r].append(i)
      lengths[r] += weights[i]
    }
    return rowsOut.map { $0.sorted().map { items[$0] } }
  }

  /// A row's chips, kept as they were while the row is the same: SwiftUI compares the row alone
  /// and skips building them again, so each frame of the drift only moves the row. The comparison
  /// reads only the row's items, which cross threads safely, so it needs no main actor.
  private struct Laid<Content: View>: View, Equatable {
    nonisolated let key: [Item]
    @ViewBuilder let content: () -> Content

    nonisolated static func == (a: Self, b: Self) -> Bool { a.key == b.key }

    var body: some View { content() }
  }
}
