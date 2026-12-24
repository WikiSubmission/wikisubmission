import SwiftUI
import UIKit
import WSTokens

/// Quran Study's own look, apart from the WikiSubmission app's: a copied page. Everything stands
/// on paper; what is held up stands on a leaf, a lighter sheet with a rule round it; the leaf
/// that leads a screen is framed, an ink line round it and a gilt one inside, as a page's text
/// block is ruled. Words are ink, set in the serif. One red, the rubric a scribe marks with,
/// says where a thing stands, what was missed and what is chosen. Nothing is glass and nothing
/// casts a shadow. The values are the tokens' `study` group (`WSTokens.Study`).
typealias Tint = WSTokens.Study.Color
/// The hands the app writes in: its text roles.
typealias Script = WSTokens.Study.Role

extension View {
  /// The paper every screen stands on.
  func paperGround() -> some View {
    background(Tint.paper.ignoresSafeArea())
  }

  /// A leaf: the lighter sheet a thing is held up on, a rule round it. `framed` is the leaf
  /// that leads its screen (a card in hand, the sura being read): an ink line round it and a
  /// gilt one inside, which its words must stand clear of by a step of room or more.
  func leaf(framed: Bool = false) -> some View {
    modifier(Leaf(framed: framed))
  }
}

/// The shape of a leaf and of every control: nearly square, as cut paper is.
var leafShape: RoundedRectangle {
  RoundedRectangle(cornerRadius: WSTokens.Study.Radius.leaf, style: .continuous)
}

private struct Leaf: ViewModifier {
  let framed: Bool

  func body(content: Content) -> some View {
    content
      .background(Tint.leaf, in: leafShape)
      .overlay {
        leafShape.strokeBorder(framed ? Tint.ink1 : Tint.rule, lineWidth: WSTokens.hairline)
      }
      .overlay {
        if framed {
          Rectangle()
            .strokeBorder(Tint.gilt, lineWidth: WSTokens.hairline)
            .padding(WSTokens.Space.xs)
            .allowsHitTesting(false)
        }
      }
  }
}

/// A rule across the page, between one thing and the next: the color of old paper, or gilt
/// where it closes a leaf's own part.
struct Rule: View {
  var gilt = false

  var body: some View {
    Rectangle()
      .fill(gilt ? Tint.gilt : Tint.rule)
      .frame(height: WSTokens.hairline)
      .accessibilityHidden(true)
  }
}

/// A short stroke of the rubric, the mark between a word and what it means.
struct RubricDash: View {
  var body: some View {
    Rectangle()
      .fill(Tint.rubric)
      .frame(width: WSTokens.Space.lg, height: WSTokens.hairline)
      .accessibilityHidden(true)
  }
}

/// The action that leads: solid ink, its words in the paper's color.
struct InkButtonStyle: ButtonStyle {
  var small = false
  @Environment(\.isEnabled) private var enabled

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .role(small ? Script.note : Script.label, weight: .semibold)
      .foregroundStyle(Tint.onInk)
      .lineLimit(1)
      .padding(.horizontal, small ? WSTokens.Space.controlXSm : WSTokens.Space.controlX)
      .frame(minHeight: small ? WSTokens.Space.row : WSTokens.Space.hitLg)
      .background(Tint.ink1, in: leafShape)
      .contentShape(leafShape)
      .pressed(configuration.isPressed, enabled: enabled)
  }
}

/// Every other action: the leaf with an ink line round it, its words in ink.
struct RuledButtonStyle: ButtonStyle {
  var small = false
  @Environment(\.isEnabled) private var enabled

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .role(small ? Script.note : Script.label, weight: .semibold)
      .foregroundStyle(Tint.ink1)
      .lineLimit(1)
      .padding(.horizontal, small ? WSTokens.Space.controlXSm : WSTokens.Space.controlX)
      .frame(minHeight: small ? WSTokens.Space.row : WSTokens.Space.hitLg)
      .background(Tint.leaf, in: leafShape)
      .overlay { leafShape.strokeBorder(Tint.ink1, lineWidth: WSTokens.hairline) }
      .contentShape(leafShape)
      .pressed(configuration.isPressed, enabled: enabled)
  }
}

/// A round of the leaf with an ink line round it, for an action that is only a glyph.
struct SealButtonStyle: ButtonStyle {
  var small = false
  @Environment(\.isEnabled) private var enabled

  func makeBody(configuration: Configuration) -> some View {
    let side = small ? WSTokens.Space.row : WSTokens.Space.hit + WSTokens.Space.xs
    configuration.label
      .labelStyle(.iconOnly)
      .role(small ? Script.note : Script.label, weight: .semibold)
      .foregroundStyle(Tint.ink1)
      .frame(width: side, height: side)
      .background(Tint.leaf, in: Circle())
      .overlay { Circle().strokeBorder(Tint.ink1, lineWidth: WSTokens.hairline) }
      .contentShape(Circle())
      .pressed(configuration.isPressed, enabled: enabled)
  }
}

extension View {
  /// How every control of the app answers a press: it gives a little and darkens, and lets go
  /// at once. Disabled, it steps back.
  fileprivate func pressed(_ pressed: Bool, enabled: Bool) -> some View {
    scaleEffect(pressed ? WSTokens.Motion.pressScale : 1)
      .opacity(enabled ? (pressed ? WSTokens.Motion.pressOpacity : 1) : WSTokens.Opacity.disabled)
      .animation(pressed ? .none : .easeOut(duration: WSTokens.Motion.pressRelease), value: pressed)
  }

  /// The action that leads (`InkButtonStyle`), felt as it acts.
  func inkAction(small: Bool = false, feel: Haptics.Kind = .tap) -> some View {
    felt(feel).buttonStyle(InkButtonStyle(small: small))
  }

  /// An action that does not lead (`RuledButtonStyle`).
  func ruledAction(small: Bool = false) -> some View {
    felt(.press).buttonStyle(RuledButtonStyle(small: small))
  }

  /// An action that is only a glyph (`SealButtonStyle`).
  func sealAction(small: Bool = false) -> some View {
    felt(.press).buttonStyle(SealButtonStyle(small: small))
  }
}

/// A leaf that opens something, under a press: it gives a little, as a control does.
struct LeafPressStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.pressed(configuration.isPressed, enabled: true)
  }
}

/// A ledger's row under a press: it takes the rule's tone for as long as it is held.
struct RowPressStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .background(Tint.rule.opacity(configuration.isPressed ? 0.4 : 0))
      .animation(configuration.isPressed ? .none : .easeOut(duration: WSTokens.Motion.pressRelease), value: configuration.isPressed)
  }
}

extension View {
  /// A leaf that is a button (`LeafPressStyle`).
  func leafPress() -> some View { buttonStyle(LeafPressStyle()) }

  /// A ledger's row that is a button (`RowPressStyle`).
  func rowPress() -> some View { buttonStyle(RowPressStyle()) }
}

/// A verse's number as a copied Quran marks a verse: in a ring of gilt, the number in the
/// rubric.
struct VerseMark: View {
  let number: Int
  @ScaledMetric(relativeTo: .footnote) private var side = WSTokens.Space.hitSm

  var body: some View {
    Text(number, format: .number)
      .role(Script.small, weight: .semibold)
      .foregroundStyle(Tint.rubric)
      .monospacedDigit()
      .lineLimit(1)
      .minimumScaleFactor(0.6)
      .padding(.horizontal, WSTokens.Space.xs / 2)
      .frame(width: side, height: side)
      .background(Tint.leaf, in: Circle())
      .overlay { Circle().strokeBorder(Tint.gilt, lineWidth: WSTokens.hairline * 2) }
      .accessibilityLabel("Verse \(number)")
  }
}

/// A section's heading on a page: its title, and where the section leads to all of itself the
/// title is the way there, a chevron in the rubric after it.
struct SectionHead: View {
  let title: LocalizedStringKey
  var more: (() -> Void)?

  var body: some View {
    Group {
      if let more {
        Button(action: more) {
          HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.xs) {
            Text(title).role(Script.title).foregroundStyle(Tint.ink1)
            Image(systemName: "chevron.forward")
              .font(.subheadline.weight(.semibold))
              .foregroundStyle(Tint.rubric)
              .accessibilityHidden(true)
          }
          .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("Shows all")
      } else {
        Text(title).role(Script.title).foregroundStyle(Tint.ink1)
      }
    }
    .accessibilityAddTraits(.isHeader)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// A heading over a group of words with how many there are after it.
struct CountedHeading: View {
  let title: LocalizedStringKey
  let count: Int

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.xs) {
      Text(title).role(Script.heading).foregroundStyle(Tint.ink1)
      Text(count, format: .number).role(Script.note).foregroundStyle(Tint.ink3).monospacedDigit()
    }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isHeader)
  }
}

/// Where a verse or a word stands, in the rubric, as a scribe numbers in red.
struct Address: View {
  let text: String

  init(_ text: String) { self.text = text }

  var body: some View {
    Text(verbatim: text)
      .role(Script.small, weight: .semibold)
      .foregroundStyle(Tint.rubric)
      .monospacedDigit()
  }
}

/// What a place says when it holds nothing, or when something could not be had: one line in
/// the slanted hand under a stroke of the rubric, and beneath it, where there is one, the way
/// to fill it, always the small ruled button.
struct Note<Action: View>: View {
  let text: LocalizedStringKey
  @ViewBuilder var action: Action

  init(_ text: LocalizedStringKey, @ViewBuilder action: () -> Action = { EmptyView() }) {
    self.text = text
    self.action = action()
  }

  var body: some View {
    VStack(spacing: WSTokens.Space.md) {
      RubricDash()
      Text(text)
        .role(Script.lead)
        .foregroundStyle(Tint.ink2)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
      action
    }
    .frame(maxWidth: .infinity)
    .padding(.vertical, WSTokens.Space.lg)
  }
}

/// A choice between a few lists that share a screen, as headings side by side: the one chosen
/// in ink over a stroke of the rubric, the others in the third ink, each with how many it holds
/// where it holds any.
struct Switcher<ID: Hashable>: View {
  struct Choice: Identifiable {
    let id: ID
    let title: String
    var count: Int?
  }

  let choices: [Choice]
  let chosen: ID
  let choose: (ID) -> Void

  var body: some View {
    HStack(alignment: .top, spacing: WSTokens.Space.lg) {
      ForEach(choices) { choice in
        let on = choice.id == chosen
        Button {
          choose(choice.id)
        } label: {
          VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
            HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.xs) {
              Text(choice.title).role(Script.heading).foregroundStyle(on ? Tint.ink1 : Tint.ink3)
              if let count = choice.count {
                Text(count, format: .number).role(Script.small).foregroundStyle(Tint.ink3).monospacedDigit()
              }
            }
            Rectangle()
              .fill(on ? Tint.rubric : .clear)
              .frame(height: WSTokens.hairline * 2)
          }
          .fixedSize()
          .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
      }
      Spacer(minLength: 0)
    }
    .haptic(.selection, trigger: chosen)
  }
}

/// A row's chevron, where a row leads on: small, in the third ink.
struct RowChevron: View {
  var body: some View {
    Image(systemName: "chevron.forward")
      .font(.footnote.weight(.semibold))
      .foregroundStyle(Tint.ink3)
      .accessibilityHidden(true)
  }
}

/// How far through a thing a person is, as a line of ink along a rule.
struct Meter: View {
  let share: Double

  var body: some View {
    Rectangle()
      .fill(Tint.rule)
      .frame(height: WSTokens.hairline * 3)
      .overlay(alignment: .leading) {
        GeometryReader { space in
          Rectangle().fill(Tint.ink1).frame(width: space.size.width * min(1, max(0, share)))
        }
      }
      .accessibilityHidden(true)
  }
}

/// The system's own chrome in the app's hand: a bar's titles and the tabs' names in the serif,
/// at the sizes the system gives them.
@MainActor
enum Manuscript {
  static func dress() {
    let bar = UINavigationBar.appearance()
    bar.largeTitleTextAttributes = [.font: serif(.largeTitle, bold: true)]
    bar.titleTextAttributes = [.font: serif(.headline, bold: true)]
    // The tabs' names in the same hand, at every layout a tab bar takes.
    let item = UITabBarItemAppearance()
    let name: [NSAttributedString.Key: Any] = [.font: serif(.caption1, bold: true)]
    item.normal.titleTextAttributes = name
    item.selected.titleTextAttributes = name
    let tabs = UITabBarAppearance()
    tabs.stackedLayoutAppearance = item
    tabs.inlineLayoutAppearance = item
    tabs.compactInlineLayoutAppearance = item
    UITabBar.appearance().standardAppearance = tabs
    UITabBar.appearance().scrollEdgeAppearance = tabs
  }

  /// The system's serif at a text style's own size.
  private static func serif(_ style: UIFont.TextStyle, bold: Bool) -> UIFont {
    let plain = UIFontDescriptor.preferredFontDescriptor(withTextStyle: style)
    let traits: UIFontDescriptor.SymbolicTraits = bold ? .traitBold : []
    let descriptor = plain.withDesign(.serif)?.withSymbolicTraits(traits) ?? plain
    return UIFont(descriptor: descriptor, size: 0)
  }
}

/// The line a page's head closes on: ink over gilt, as a page's text block is ruled off.
struct HeadRule: View {
  var body: some View {
    VStack(spacing: WSTokens.hairline * 2) {
      Rectangle().fill(Tint.ink1).frame(height: WSTokens.hairline * 2)
      Rectangle().fill(Tint.gilt).frame(height: WSTokens.hairline)
    }
    .accessibilityHidden(true)
  }
}

/// The head a tab's page opens on, in place of the system's bar: the title large with its first
/// letter in the rubric, as a scribe sets an initial; where the page stands under it, in the
/// rubric, where it stands anywhere; the page's actions as rounds at the trailing end; and the
/// head's rule under all of it. A title that opens a choice carries a chevron after its last
/// word and is the way to the choice.
struct PageHead<Actions: View>: View {
  let title: String
  var place: String?
  var choose: (() -> Void)?
  @ViewBuilder var actions: Actions

  init(_ title: String, place: String? = nil, choose: (() -> Void)? = nil, @ViewBuilder actions: () -> Actions = { EmptyView() }) {
    self.title = title
    self.place = place
    self.choose = choose
    self.actions = actions()
  }

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      VStack(alignment: .leading, spacing: 0) {
        HStack(alignment: .center, spacing: WSTokens.Space.sm) {
          if let choose {
            Button(action: choose) { words.contentShape(Rectangle()) }
              .buttonStyle(.plain)
              .accessibilityHint("Chooses a sura")
          } else {
            words
          }
          Spacer(minLength: 0)
          actions
        }
        // A round's height with or without one, so the title stands at one height on every tab.
        .frame(minHeight: WSTokens.Space.hit + WSTokens.Space.xs)
        if let place {
          Text(place)
            .role(Script.small, weight: .semibold)
            .foregroundStyle(Tint.rubric)
            .monospacedDigit()
            .contentTransition(.numericText())
        }
      }
      HeadRule()
    }
    .padding(.top, WSTokens.Space.sm)
  }

  private var words: some View {
    lettered
      .role(Script.display)
      .foregroundStyle(Tint.ink1)
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .accessibilityLabel(title)
      .accessibilityAddTraits(.isHeader)
  }

  /// The title with its initial in the rubric and, where it opens a choice, its chevron.
  private var lettered: Text {
    let whole = Text(lettered: title)
    guard choose != nil else { return whole }
    return whole + Text("\u{00A0}")
      + Text(Image(systemName: "chevron.down")).font(.title3.weight(.semibold)).foregroundStyle(Tint.ink3)
  }
}

extension Text {
  /// A title with its first letter in the rubric, as a scribe sets an initial.
  init(lettered title: String) {
    self = Text(String(title.prefix(1))).foregroundStyle(Tint.rubric) + Text(String(title.dropFirst()))
  }
}

extension View {
  /// A tab's own page: the system's bar away, since the page opens on its own head
  /// (`PageHead`), and the paper up behind the clock so nothing passes under it in view, with
  /// a short fade beneath so what scrolls up goes out softly and is not cut at a line.
  func tabPage() -> some View {
    toolbar(.hidden, for: .navigationBar)
      .safeAreaInset(edge: .top, spacing: 0) {
        Color.clear.frame(height: 0).frame(maxWidth: .infinity).background(Tint.paper)
      }
      .overlay(alignment: .top) {
        LinearGradient(colors: [Tint.paper, Tint.paper.opacity(0)], startPoint: .top, endPoint: .bottom)
          .frame(height: WSTokens.Space.md)
          .allowsHitTesting(false)
          .accessibilityHidden(true)
      }
  }
}
