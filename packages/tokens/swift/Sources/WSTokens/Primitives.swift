// Hand-written. The smallest set of SwiftUI primitives that make the tokens usable on iOS:
// the press gesture, the two button styles, the card surface, and the page margin.
// Composed views live in the app.
import SwiftUI

/// One press gesture for every control. Snaps down instantly, eases back out.
/// A tap is too brief for an eased press-in to register, so the recovery is what is seen.
public struct PressableStyle: ButtonStyle {
  public init() {}
  public func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .scaleEffect(configuration.isPressed ? WSTokens.Motion.pressScale : 1)
      .opacity(configuration.isPressed ? WSTokens.Motion.pressOpacity : 1)
      .animation(
        configuration.isPressed ? .none : .easeOut(duration: WSTokens.Motion.pressRelease),
        value: configuration.isPressed
      )
  }
}

/// A button's box, the same as the web's (`packages/ui/src/button.tsx`), named as `controlSize`
/// names them: `regular` is 32 tall with 12 padding and is the default; `large` is 44 with 20, for
/// a hero action; `small` is 26 with 10, for an action inside a row. All set the label in `labelSm`.
public enum ButtonSize {
  case small, regular, large
  var height: CGFloat {
    switch self {
    case .small: return WSTokens.Space.hitXs
    case .regular: return WSTokens.Space.hitSm
    case .large: return WSTokens.Space.hit
    }
  }
  var padding: CGFloat {
    switch self {
    case .small: return WSTokens.Space.controlXXs
    case .regular: return WSTokens.Space.controlXSm
    case .large: return WSTokens.Space.controlX
    }
  }
}

/// The one action that leads: tinted glass, the accent frosted with a sheen and a light rim, its
/// label white in both appearances, as the web's `glass-tinted`. The label a weight step up, as the
/// heading's, on a capsule.
public struct PrimaryButtonStyle: ButtonStyle {
  public var size: ButtonSize
  public init(size: ButtonSize = .regular) { self.size = size }
  public func makeBody(configuration: Configuration) -> some View {
    let shape = Capsule()
    configuration.label
      .role(WSTokens.Role.labelSm, weight: WSTokens.Role.heading.weight)
      .foregroundStyle(WSTokens.Color.accentInk)
      .padding(.horizontal, size.padding)
      .frame(minHeight: size.height)
      .background {
        shape.fill(WSTokens.Color.tinted)
          .overlay(
            shape.fill(
              LinearGradient(
                colors: [WSTokens.Color.controlSheen, .clear],
                startPoint: .top,
                endPoint: .center
              )
            )
          )
      }
      .overlay(shape.strokeBorder(WSTokens.Color.tintedRim, lineWidth: WSTokens.hairline))
      .scaleEffect(configuration.isPressed ? WSTokens.Motion.pressScale : 1)
      .opacity(configuration.isPressed ? WSTokens.Motion.pressOpacity : 1)
      .animation(configuration.isPressed ? .none : .easeOut(duration: WSTokens.Motion.pressRelease), value: configuration.isPressed)
  }
}

/// A control that floats over the page, a picture or a bar: the glass with a hairline edge and
/// its highlight, the label in the first ink, on the same box as the primary, as the web's `glass`
/// button. `destructive` sets the label in the danger ink, for a loss; the accent never borders or
/// labels it. Pressed, the hover tone lies over the glass rather than replacing it.
public struct GlassButtonStyle: ButtonStyle {
  public var size: ButtonSize
  public var destructive: Bool
  var tint: SwiftUI.Color { destructive ? WSTokens.Color.danger : WSTokens.Color.ink1 }
  public init(size: ButtonSize = .regular, destructive: Bool = false) {
    self.size = size
    self.destructive = destructive
  }
  public func makeBody(configuration: Configuration) -> some View {
    let shape = Capsule()
    configuration.label
      // A weight step up, as the primary's is, so an action reads as one beside text.
      .role(WSTokens.Role.labelSm, weight: WSTokens.Role.heading.weight)
      .foregroundStyle(tint)
      .padding(.horizontal, size.padding)
      .frame(minHeight: size.height)
      .background {
        shape.fill(WSTokens.Color.glass)
          .overlay(shape.fill(configuration.isPressed ? WSTokens.Color.hover : .clear))
      }
      .overlay(shape.strokeBorder(WSTokens.Color.hairline1, lineWidth: WSTokens.hairline))
      .overlay(alignment: .top) {
        shape.strokeBorder(WSTokens.Color.glassHighlight, lineWidth: WSTokens.hairline)
          .mask(LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .center))
      }
      .scaleEffect(configuration.isPressed ? WSTokens.Motion.pressScale : 1)
      .opacity(configuration.isPressed ? WSTokens.Motion.pressOpacity : 1)
      .animation(configuration.isPressed ? .none : .easeOut(duration: WSTokens.Motion.pressRelease), value: configuration.isPressed)
  }
}

/// Every action that does not lead: the panel with its hairline, the label in the first ink, on the
/// same box as the primary, as the web's `bordered` button, the default. `destructive` sets the
/// label in the danger ink, for a loss.
public struct BorderedButtonStyle: ButtonStyle {
  public var size: ButtonSize
  public var destructive: Bool
  public init(size: ButtonSize = .regular, destructive: Bool = false) {
    self.size = size
    self.destructive = destructive
  }
  public func makeBody(configuration: Configuration) -> some View {
    let shape = Capsule()
    configuration.label
      .role(WSTokens.Role.labelSm)
      .foregroundStyle(destructive ? WSTokens.Color.danger : WSTokens.Color.ink1)
      .padding(.horizontal, size.padding)
      .frame(minHeight: size.height)
      .background {
        shape.fill(WSTokens.Color.panel)
          .overlay(shape.fill(configuration.isPressed ? WSTokens.Color.hover : .clear))
      }
      .overlay(shape.strokeBorder(WSTokens.Color.hairline1, lineWidth: WSTokens.hairline))
      .scaleEffect(configuration.isPressed ? WSTokens.Motion.pressScale : 1)
      .opacity(configuration.isPressed ? WSTokens.Motion.pressOpacity : 1)
      .animation(configuration.isPressed ? .none : .easeOut(duration: WSTokens.Motion.pressRelease), value: configuration.isPressed)
  }
}

public extension WSTokens {
  /// What the Quran face keeps above its letters and marks, in ems: it reserves 1.815 above the
  /// baseline, while its letters reach about 0.8 and its marks about 1.2 (1.4 stacked on a tall
  /// letter). Taken off the top of a block of Arabic, so the gap above it reads as the gap above
  /// anything else; nothing is clipped, a rare taller stack only reaching into the gap.
  static let quranUnusedAscent: CGFloat = 0.45
}

public extension View {
  func pressable() -> some View { buttonStyle(PressableStyle()) }

  /// The horizontal page margin. The only way an edge is applied.
  func pageGutter(_ margin: CGFloat = WSTokens.Space.pageMargin) -> some View {
    padding(.horizontal, margin)
  }
}

/// The only container. A solid secondary surface with a top highlight and a hairline edge.
/// Never a shadow, never a ghost.
public struct CardSurface<Content: View>: View {
  var padding: CGFloat
  @ViewBuilder var content: Content

  public init(padding: CGFloat = WSTokens.Space.md, @ViewBuilder content: () -> Content) {
    self.padding = padding
    self.content = content()
  }

  public var body: some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    content
      .padding(padding)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(WSTokens.Color.card, in: shape)
      .overlay(shape.strokeBorder(WSTokens.Color.hairline1, lineWidth: WSTokens.hairline))
      .overlay(alignment: .top) {
        shape.strokeBorder(WSTokens.Color.glassHighlight, lineWidth: WSTokens.hairline)
          .mask(LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .center))
      }
  }
}
