import StudyKit
import SwiftUI
import WSTokens

/// The bar every study screen shares: the sura's name where the title stands, a chevron after it
/// since it opens every sura on a tap (`docs/Rules/ios.md`, The system carries navigation), over
/// where the passage is, and the screen's options behind one menu. Read's title stays out while
/// the sura's opening on the page says the same, and comes in with the verse the page stands on
/// once the opening has gone, as a large title gives way to the bar's.
private struct StudyBar<Options: View>: ViewModifier {
  @Environment(Study.self) private var study
  /// Whether the title stays out, the page saying it.
  let quiet: Bool
  /// Whether the title follows the verse in view.
  let follows: Bool
  @ViewBuilder var options: Options

  private var place: String {
    let passage = study.passage
    if follows, let verse = study.place?.verse {
      return String(localized: "Sura \(passage.chapter), verse \(verse)")
    }
    return study.isWholeSura
      ? String(localized: "Sura \(passage.chapter)")
      : String(localized: "Sura \(passage.chapter), verses \(passage.verses.lowerBound) to \(passage.verses.upperBound)")
  }

  func body(content: Content) -> some View {
    content
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .principal) {
          Button {
            study.choosing = true
          } label: {
            VStack(spacing: 0) {
              ChevronTitle(study.suraName).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
              Text(place).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink2).monospacedDigit()
                .contentTransition(.numericText())
            }
            .lineLimit(1)
            .contentShape(Rectangle())
          }
          .buttonStyle(.plain)
          .accessibilityHint("Chooses a sura")
          .opacity(quiet ? 0 : 1)
          .allowsHitTesting(!quiet)
          .accessibilityHidden(quiet)
          .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast), value: quiet)
        }
        if Options.self != EmptyView.self {
          ToolbarItem(placement: .topBarTrailing) {
            Menu {
              options
            } label: {
              Label("Options", systemImage: "ellipsis.circle")
            }
          }
        }
      }
  }
}

/// A title with its chevron after its last word, on its line (`docs/Rules/design-system.md`,
/// Chevrons and titles): pointing down in the third ink where the title opens a choice, as a
/// sura's name does, or forward in the second where it opens another screen.
struct ChevronTitle: View {
  let name: String
  var forward = false

  init(_ name: String, forward: Bool = false) {
    self.name = name
    self.forward = forward
  }

  var body: some View {
    (Text(name) + Text("\u{00A0}")
      + Text(Image(systemName: forward ? "chevron.forward" : "chevron.down"))
      .font(.footnote.weight(.semibold))
      .foregroundStyle(forward ? WSTokens.Color.ink2 : WSTokens.Color.ink3))
      .accessibilityLabel(name)
  }
}

extension View {
  /// The study screens' bar, with the screen's options in its menu.
  func studyBar<Options: View>(@ViewBuilder options: () -> Options) -> some View {
    modifier(StudyBar(quiet: false, follows: false, options: options))
  }

  /// The study screens' bar where the screen has no options.
  func studyBar() -> some View {
    modifier(StudyBar(quiet: false, follows: false) { EmptyView() })
  }

  /// Read's bar: its title out while the page's own opening is in view (`quiet`), and saying the
  /// verse the page stands on.
  func readBar(quiet: Bool) -> some View {
    modifier(StudyBar(quiet: quiet, follows: true) { EmptyView() })
  }
}
