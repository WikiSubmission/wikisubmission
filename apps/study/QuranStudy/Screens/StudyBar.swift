import StudyKit
import SwiftUI
import WSTokens

/// The bar every study screen shares: the sura's name where the title stands, over where the
/// passage is, which opens every sura on a tap (`docs/Rules/ios.md`, The system carries
/// navigation), and the screen's options behind one menu.
private struct StudyBar<Options: View>: ViewModifier {
  @Environment(Study.self) private var study
  @State private var choosing = false
  @ViewBuilder var options: Options

  private var name: String {
    let name = study.chapter?.english ?? ""
    return name.isEmpty ? String(localized: "Sura \(study.passage.chapter)") : name
  }

  private var place: String {
    let passage = study.passage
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
            choosing = true
          } label: {
            VStack(spacing: 0) {
              Text(name).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
              Text(place).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink2).monospacedDigit()
            }
            .lineLimit(1)
            .contentShape(Rectangle())
          }
          .buttonStyle(.plain)
          .accessibilityHint("Chooses a sura")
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
      .sheet(isPresented: $choosing) {
        PassageSheet().environment(study)
      }
  }
}

extension View {
  /// The study screens' bar, with the screen's options in its menu.
  func studyBar<Options: View>(@ViewBuilder options: () -> Options) -> some View {
    modifier(StudyBar(options: options))
  }

  /// The study screens' bar where the screen has no options.
  func studyBar() -> some View {
    modifier(StudyBar { EmptyView() })
  }
}
