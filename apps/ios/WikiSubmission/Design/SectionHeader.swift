import SwiftUI
import UIKit
import WSTokens

/// A section's heading over its row, as Apple Music heads its rows: the title, and where the
/// section leads to more, the title itself is the way, a chevron after it. One shape for every
/// room's sections, so a row that grows a "see all" needs no button of its own.
struct SectionHeader: View {
  let title: LocalizedStringKey
  /// Where the whole of the section is; none for a section that is all there.
  var more: (() -> Void)?
  /// A search of the section's whole, a glyph at the trailing end of the title.
  var search: (() -> Void)?
  /// The section's whole as a list, a glyph at the trailing end of the title, where `more` opens
  /// it as cards.
  var list: (() -> Void)?
  /// The suras' order, a menu before the list (`SuraOrderMenu`), glass as the list's button is.
  var order: Binding<SuraOrder>?
  /// A new draw of a section dealt at random, a glyph at the trailing end before the list's.
  var shuffle: (() -> Void)?

  var body: some View {
    HStack(spacing: WSTokens.Space.sm) {
      heading
      if trails {
        Spacer(minLength: WSTokens.Space.sm)
        // The glyphs keep closer to each other than to the title, so they read as one set.
        HStack(spacing: WSTokens.Space.xs) {
          if let order {
            SuraOrderMenu(order: order, glass: true)
          }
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
          if let search {
            Button("Search", systemImage: "magnifyingglass", action: search)
              .labelStyle(.iconOnly)
              .glassAction(size: .regular)
              .buttonBorderShape(.circle)
          }
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .pageMargins()
  }

  /// Whether a glyph stands at the trailing end.
  private var trails: Bool { search != nil || list != nil || order != nil || shuffle != nil }

  private var heading: some View {
    Group {
      if let more {
        Button(action: more) {
          HeadingChevron(Text(title), role: WSTokens.Role.title, chevron: .title3.weight(.semibold))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("Shows all")
      } else {
        Text(title).role(WSTokens.Role.title)
      }
    }
    .foregroundStyle(WSTokens.Color.ink1)
    .accessibilityAddTraits(.isHeader)
    .frame(maxWidth: trails ? nil : .infinity, alignment: .leading)
    .layoutPriority(1)
  }
}

/// The line under a title, saying what the page or the section is, as the site's `Lede`: the
/// heading's size at the light weight in the second ink, so it reads as the title's second line and
/// not as body copy.
struct Lede: View {
  let text: Text

  init(_ text: Text) { self.text = text }

  var body: some View {
    text
      .role(WSTokens.Role.heading, weight: .light)
      .foregroundStyle(WSTokens.Color.ink2)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// A heading and the chevron after it that says it leads to more, the chevron centered on the
/// heading's first line: on the middle between its capitals and its small letters, the line's
/// middle as the eye takes it, measured from the heading's own baseline at its scaled size, so a
/// heading's line height and a larger title never push the chevron off it.
struct HeadingChevron: View {
  let text: Text
  let role: WSTokens.TextRole
  let chevron: Font
  @ScaledMetric private var size: CGFloat

  init(_ text: Text, role: WSTokens.TextRole, chevron: Font) {
    self.text = text
    self.role = role
    self.chevron = chevron
    _size = ScaledMetric(wrappedValue: role.size, relativeTo: role.textStyle)
  }

  var body: some View {
    let face = UIFont.systemFont(ofSize: size, weight: .semibold)
    let middle = (face.capHeight + face.xHeight) / 4
    HStack(alignment: .headingLine, spacing: WSTokens.Space.xs) {
      text
        .role(role)
        .alignmentGuide(.headingLine) { $0[.firstTextBaseline] - middle }
      Image(systemName: "chevron.right")
        .font(chevron)
        .foregroundStyle(WSTokens.Color.ink2)
        .alignmentGuide(.headingLine) { $0[VerticalAlignment.center] }
        .accessibilityHidden(true)
    }
  }
}

extension VerticalAlignment {
  /// The middle of a heading's first line, which its chevron centers on (`HeadingChevron`).
  private enum HeadingLine: AlignmentID {
    static func defaultValue(in context: ViewDimensions) -> CGFloat { context[VerticalAlignment.center] }
  }

  static var headingLine: VerticalAlignment { VerticalAlignment(HeadingLine.self) }
}

/// A title that folds what stands beneath it, its chevron after its last word: pointing on while
/// folded, down once open. The deck's deeper questions, in the accent, as the site's folds. A
/// section's title is a `FoldTitle`.
struct FoldLabel: View {
  let title: Text
  let open: Bool
  var color: Color = WSTokens.Color.ink1
  let toggle: () -> Void

  var body: some View {
    Button(action: toggle) {
      Text("\(title) \(Image(systemName: open ? "chevron.down" : "chevron.right"))")
        .role(WSTokens.Role.label, weight: .semibold)
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .foregroundStyle(color)
        .frame(maxWidth: .infinity, minHeight: WSTokens.Space.hitSm, alignment: .leading)
        .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityValue(open ? Text("Expanded") : Text("Collapsed"))
  }
}
