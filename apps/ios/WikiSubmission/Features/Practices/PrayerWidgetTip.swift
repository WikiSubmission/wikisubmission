import SwiftUI
import TipKit
import WidgetKit
import WSTokens

/// The way to the Prayer times widget, at the foot of Practices for the kept city, while no
/// Prayer times widget is on a screen (`WidgetPlace.kind` among WidgetKit's current
/// configurations, read as Practices opens): it goes when one is added and comes back when the
/// last is removed. Closing it puts it away for good, which TipKit keeps across launches.
struct PrayerWidgetTip: Tip {
  /// A widget on a screen, as Practices last looked. A rule rather than an invalidation, which
  /// TipKit never undoes.
  @Parameter static var widgetOnScreen: Bool = false

  /// Its own id since the rule replaced the invalidation, so a tip invalidated before starts fresh.
  var id: String { "prayer-widget" }

  var rules: [Rule] {
    #Rule(Self.$widgetOnScreen) { $0 == false }
  }

  var title: Text { Text("Add the Prayer times widget") }

  var message: Text? {
    Text("Touch and hold the Home Screen, tap Edit, then Add Widget, and choose WikiSubmission.")
  }

  var image: Image? { Image(systemName: "widget.small.badge.plus") }

  /// Whether the tip should show, told as it changes: the widget looked for first, then as TipKit
  /// decides (shown, or closed by the person).
  @MainActor
  static func watch(_ show: @MainActor (Bool) -> Void) async {
    await look()
    for await shown in PrayerWidgetTip().shouldDisplayUpdates { show(shown) }
  }

  /// Looks again for the widget, as the app comes back from the Home Screen where it may have
  /// been added or removed.
  @MainActor
  static func look() async {
    widgetOnScreen = await widgetInstalled()
  }

  /// Whether a Prayer times widget is on the Home Screen or the Lock Screen.
  static func widgetInstalled() async -> Bool {
    await withCheckedContinuation { continuation in
      WidgetCenter.shared.getCurrentConfigurations { result in
        let kinds = (try? result.get())?.map(\.kind) ?? []
        continuation.resume(returning: kinds.contains(WidgetPlace.kind))
      }
    }
  }
}

/// The tip as one of the page's cards, drawn here rather than by `TipView`, which left room
/// beneath its words: headed as the day card is, a bulb and Tip in small capitals with the close
/// button at the trailing end; then the tip's title and its steps, and the widget glyph in the
/// second ink as a module's figure. TipKit still decides when it shows; closing it tells TipKit.
struct PrayerWidgetTipView: View {
  private let tip = PrayerWidgetTip()

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      HStack(spacing: WSTokens.Space.xs) {
        HStack(spacing: WSTokens.Space.xs) {
          Image(systemName: "lightbulb").foregroundStyle(WSTokens.Color.ink3).accessibilityHidden(true)
          Text("Tip").foregroundStyle(WSTokens.Color.ink2).textCase(.uppercase)
        }
        .role(WSTokens.Role.labelSm)
        .accessibilityAddTraits(.isHeader)
        Spacer(minLength: WSTokens.Space.sm)
        // Its target is hitSm square, but the header stays a label's height: the target
        // overlaps the card's padding rather than widening it.
        Button { tip.invalidate(reason: .tipClosed) } label: {
          Image(systemName: "xmark")
            .role(WSTokens.Role.labelSm, weight: .semibold)
            .foregroundStyle(WSTokens.Color.ink3)
            .frame(width: WSTokens.Space.hitSm, height: WSTokens.Space.hitSm)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.vertical, (WSTokens.Role.labelSm.lineHeight - WSTokens.Space.hitSm) / 2)
        .padding(.trailing, (WSTokens.Role.labelSm.lineHeight - WSTokens.Space.hitSm) / 2)
        .accessibilityLabel("Close")
      }
      HStack(alignment: .center, spacing: WSTokens.Space.md) {
        VStack(alignment: .leading, spacing: 2) {
          tip.title.role(WSTokens.Role.label, weight: .semibold).foregroundStyle(WSTokens.Color.ink1)
          tip.message?.role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .fixedSize(horizontal: false, vertical: true)
        tip.image?
          .symbolRenderingMode(.hierarchical)
          .role(WSTokens.Role.numeral, weight: .regular)
          .foregroundStyle(WSTokens.Color.ink2)
          .accessibilityHidden(true)
      }
      .accessibilityElement(children: .combine)
    }
    .padding(WSTokens.Space.md)
    .glassSurface()
  }
}
