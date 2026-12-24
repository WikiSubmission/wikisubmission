import StudyKit
import SwiftUI
import WSTokens

/// A root's letters in the Quran's face, read from the right. The face keeps room over and under
/// its line for the marks a word carries; a root's bare letters carry none, so the line stands
/// in a little more than the letters' own height, the letters at its middle, and what is set
/// beside or under it sits close and level.
struct RootLetters: View {
  let root: StudyRoot
  /// Its size as a share of the reading Arabic's.
  var scale: CGFloat = 1
  @ScaledMetric(relativeTo: .title2) private var unit: CGFloat = 1

  /// How far under the middle of the face's line bare letters sit, as a share of their size:
  /// the line reaches 1.8 over its baseline and 0.6 under, the letters about 0.75 and 0.35.
  private static let low: CGFloat = 0.39

  var body: some View {
    let size = WSTokens.Role.arabic.size * scale
    Text(root.letters)
      .font(.custom(WSTokens.quranFace, size: size, relativeTo: .title2))
      .foregroundStyle(Tint.ink1)
      .lineLimit(1)
      .minimumScaleFactor(0.5)
      .fixedSize(horizontal: false, vertical: true)
      .offset(y: -size * unit * Self.low)
      .frame(height: size * unit * 1.4)
      .environment(\.layoutDirection, .rightToLeft)
      .accessibilityLabel("Root \(root.letters)")
  }
}

/// A root's page: its letters large over how many words of the Quran come from it, then every
/// one of those words as a ledger under its sura's name in the rubric, in the Quran's order,
/// each raising its sheet. The bar names the root by the meaning most of its words carry.
struct RootScreen: View {
  let root: StudyRoot
  @Environment(Study.self) private var study
  /// The root's words, nil until they are read.
  @State private var words: [StudyWord]?

  private struct Sura: Identifiable {
    let number: Int
    let words: [StudyWord]
    var id: Int { number }
  }

  private var suras: [Sura] {
    Dictionary(grouping: words ?? [], by: \.key.chapter)
      .map { Sura(number: $0.key, words: $0.value) }
      .sorted { $0.number < $1.number }
  }

  var body: some View {
    let suras = suras
    ScrollView {
      LazyVStack(alignment: .leading, spacing: WSTokens.Space.lg) {
        VStack(spacing: WSTokens.Space.sm) {
          RootLetters(root: root, scale: 2.5)
          RubricDash()
          Text(suras.isEmpty ? String(localized: "\(root.uses) words") : String(localized: "\(root.uses) words in \(suras.count) suras"))
            .role(Script.said)
            .foregroundStyle(Tint.ink2)
            .monospacedDigit()
            .contentTransition(.opacity)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, WSTokens.Space.md)
        .accessibilityElement(children: .combine)
        ForEach(suras) { sura in
          VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
            Text(name(sura.number))
              .role(Script.heading)
              .foregroundStyle(Tint.ink1)
              .accessibilityAddTraits(.isHeader)
            WordRows(words: sura.words, place: { String(localized: "\($0.key.verse)") }) { study.word = $0 }
          }
        }
      }
      .frame(maxWidth: WSTokens.Screen.reading)
      .frame(maxWidth: .infinity)
      .pageMargins()
      .padding(.bottom, WSTokens.Space.lg)
    }
    .paperGround()
    .navigationTitle(root.gloss.isEmpty ? String(localized: "Root") : root.gloss)
    .navigationBarTitleDisplayMode(.inline)
    .task(id: root) { words = await study.words(of: root) }
  }

  private func name(_ number: Int) -> String {
    let name = study.chapters.first { $0.number == number }?.english ?? ""
    return name.isEmpty ? String(localized: "Sura \(number)") : name
  }
}

/// Every root of the Quran's words as a ledger, the most used first, found by the meaning its
/// words carry: the meaning over the count of its words, its letters at the trailing edge. A
/// row opens the root's page.
struct RootsScreen: View {
  @Environment(Study.self) private var study
  @State private var search = ""

  private var found: [StudyRoot] {
    let typed = search.trimmingCharacters(in: .whitespaces)
    guard !typed.isEmpty else { return study.roots }
    return study.roots.filter { $0.gloss.localizedStandardContains(typed) || $0.letters.contains(typed) }
  }

  var body: some View {
    let found = found
    ScrollView {
      LazyVStack(spacing: 0) {
        ForEach(found) { root in
          NavigationLink(value: root) {
            HStack(spacing: WSTokens.Space.sm) {
              VStack(alignment: .leading, spacing: 2) {
                Text(root.gloss.isEmpty ? String(localized: "Root") : root.gloss)
                  .role(Script.label)
                  .foregroundStyle(Tint.ink1)
                  .multilineTextAlignment(.leading)
                Text("\(root.uses) words")
                  .role(Script.small)
                  .foregroundStyle(Tint.ink3)
                  .monospacedDigit()
              }
              Spacer(minLength: WSTokens.Space.sm)
              RootLetters(root: root)
              RowChevron()
            }
            .padding(.vertical, WSTokens.Space.sm)
            .contentShape(Rectangle())
            .accessibilityElement(children: .combine)
          }
          .buttonStyle(.plain)
          Rule()
        }
      }
      .frame(maxWidth: WSTokens.Screen.reading)
      .frame(maxWidth: .infinity)
      .pageMargins()
      .padding(.bottom, WSTokens.Space.lg)
    }
    .paperGround()
    .overlay {
      if found.isEmpty, !study.roots.isEmpty { ContentUnavailableView.search(text: search) }
    }
    .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Meaning")
    .navigationTitle("Roots")
    .navigationBarTitleDisplayMode(.inline)
  }
}
