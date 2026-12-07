import Supabase
import SwiftUI
import WSTokens

/// A root as the site's root study reads it (`quran_root`): the lexicon's senses, each once in its
/// order, and its forms over the numbered verses, the most used first.
struct RootStudy: Hashable {
  let root: String
  let senses: [String]
  let forms: [Form]

  /// Words in the numbered verses that use the root, every form counted.
  var words: Int { forms.reduce(0) { $0 + $1.words } }

  /// One form of the root: the word with its vowel marks folded away, which narrows the verses,
  /// how it is usually written, and how often.
  struct Form: Decodable, Hashable, Identifiable {
    let form: String
    let spelling: String
    let gloss: String
    let words: Int
    let verses: Int
    let meanings: String?
    var id: String { form }
  }

  /// The lexicon's text as a list of senses, each once, in order, as `senses` in `packages/quran`.
  static func senses(_ meanings: String?) -> [String] {
    var seen = Set<String>()
    var out: [String] = []
    for part in (meanings ?? "").split(separator: ";") {
      let sense = part.split(whereSeparator: \.isWhitespace).joined(separator: " ")
      guard !sense.isEmpty, seen.insert(sense.lowercased()).inserted else { continue }
      out.append(sense)
    }
    return out
  }

  /// A gloss without the punctuation its sentence gave it, as `cleanGloss` in `packages/quran`:
  /// the parentheses stay, since they mark words the Arabic implies.
  static func cleanGloss(_ gloss: String) -> String {
    gloss.trimmingCharacters(in: .whitespaces)
      .replacingOccurrences(of: #"[\s,.;:!?-]+$"#, with: "", options: .regularExpression)
  }
}

/// A numbered verse that uses a root (`quran_root_verses`): the root's words in it by place, the
/// verse in one translation as stored, and the verse's every word, so a page of verses arrives
/// whole and is drawn word by word without another read. A database a migration behind sends no
/// verse words; the verse is then drawn without them. Every row carries how many verses match.
struct RootVerse: Decodable, Hashable, Identifiable {
  let chapterNumber: Int
  let verseNumber: Int
  let wordIndexes: [Int]
  let glosses: [String]
  let body: String?
  let total: Int
  let verseArabic: [String]?
  let verseTransliterated: [String]?
  let verseGlosses: [String?]?
  let verseRoots: [String?]?
  let verseGists: [String?]?

  var key: VerseKey { VerseKey(chapter: chapterNumber, verse: verseNumber) }
  var id: String { key.description }

  /// The verse's words as the reader's word by word takes them.
  var words: [WordRow.Word] {
    (verseArabic ?? []).enumerated().map { i, arabic in
      WordRow.Word(
        index: i + 1, arabic: arabic,
        transliterated: verseTransliterated?[safe: i] ?? "",
        gloss: (verseGlosses?[safe: i] ?? nil).map(RootStudy.cleanGloss),
        root: (verseRoots?[safe: i] ?? nil).flatMap { $0.isEmpty ? nil : $0 },
        gist: (verseGists?[safe: i] ?? nil).flatMap { $0.isEmpty ? nil : $0 }
      )
    }
  }

  /// The root's glosses as words to mark in the English, as the site marks them: their bracketed
  /// helpers dropped, since "(of)" is the translator's and not the verse's.
  var marks: [String] { glosses.flatMap(glossTerms) }

  enum CodingKeys: String, CodingKey {
    case glosses, body, total
    case chapterNumber = "chapter_number"
    case verseNumber = "verse_number"
    case wordIndexes = "word_indexes"
    case verseArabic = "verse_arabic"
    case verseTransliterated = "verse_transliterated"
    case verseGlosses = "verse_glosses"
    case verseRoots = "verse_roots"
    case verseGists = "verse_gists"
  }
}

extension QuranAPI {
  /// A root's verses load this many at a time, as the site's do (`ROOT_VERSES_PAGE`).
  static let rootPage = 40

  /// A root's senses and forms; nil when no word has it. No pack carries the roots: a root
  /// studied before is kept and opens with no connection (`Kept`), its verses as far as they
  /// were read.
  static func root(_ root: String) async throws -> RootStudy? {
    let forms = try await Kept.read([RootStudy.Form].self, "root-\(root)") {
      try await Backend.client
        .rpc("quran_root", params: ["p_root": AnyJSON.string(root)])
        .execute().data
    }
    guard !forms.isEmpty else { return nil }
    return RootStudy(
      root: root,
      senses: RootStudy.senses(forms.first { $0.meanings?.isEmpty == false }?.meanings),
      forms: forms
    )
  }

  /// The numbered verses using a root in book order, a page at a time, `form` narrowing to one
  /// of its forms.
  static func rootVerses(_ root: String, form: String?, in translation: Translation, skip: Int) async throws -> [RootVerse] {
    var params: [String: AnyJSON] = [
      "p_root": .string(root),
      "p_translation": .string(translation.rawValue),
      "p_skip": .integer(skip),
      "p_max_rows": .integer(rootPage),
    ]
    if let form { params["p_form"] = .string(form) }
    let asked = params
    return try await Kept.read([RootVerse].self, "root-verses-\(root)-\(form ?? "")-\(translation.rawValue)-\(skip)") {
      try await Backend.client.rpc("quran_root_verses", params: asked).execute().data
    }
  }
}

/// A root's own sheet, from a word's glance (`RootGlance`), as the site's root study reads it,
/// overview first as Apple's insights open: the root's letters large over its first senses, its
/// figures (words, verses, forms), and the word it was opened from, which opens its verse. Then
/// the lexicon's senses; then every numbered verse that uses the root in book order, each the
/// reader's own card word by word with the root's words washed and its glosses marked in English,
/// a page at a time, under the forms as a row of chips pinned over them (Every form first, then
/// the most used), a choice narrowing them. Each heading pins as the sheet scrolls; a verse opens
/// its own sheet over this.
/// Read from the network: the phone's copy of the book holds the words but not the forms.
struct RootSheet: View {
  let root: String
  /// The word the sheet was opened from, and its verse, where they are known.
  var word: WordRow.Word?
  var key: VerseKey?
  @Environment(\.dismiss) private var dismiss
  @Environment(\.pageMargin) private var margin
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @State private var study: Loadable<RootStudy> = .idle
  @State private var verses: [RootVerse] = []
  @State private var total = 0
  /// How many verses use the root in any form, kept while a form narrows the list.
  @State private var everyVerse: Int?
  /// The form the verses are narrowed to, nil for every form.
  @State private var form: String?
  @State private var reading = false
  @State private var failed = false
  @State private var opened: VerseKey?
  private let settings = ReaderSettings.shared

  var body: some View {
    LoadState(state: study, retry: load) { study in
      ScrollViewReader { proxy in
        ScrollView {
          // No spacing of its own: a heading stands close over what it heads, and a section a
          // step from the next, each set below.
          LazyVStack(alignment: .leading, spacing: 0, pinnedViews: [.sectionHeaders]) {
            overview(study).padding(.bottom, WSTokens.Space.lg)
            if study.senses.count > 3 {
              Section {
                Text(study.senses.joined(separator: "; "))
                  .role(WSTokens.Role.body)
                  .foregroundStyle(WSTokens.Color.ink1)
                  .fixedSize(horizontal: false, vertical: true)
                  .selectable(true)
                  .padding(.bottom, WSTokens.Space.lg)
              } header: { heading(String(localized: "Meanings")) }
            }
            // The forms are the verses' filter, pinned over them as a search's sets are; with one
            // form there is nothing to choose, and the verses take a heading instead.
            // Room under the pinned row for its fade, so at rest it falls on the page, not a card.
            Section { list.padding(.top, WSTokens.Space.md) } header: {
              Group {
                if study.forms.count > 1 { forms(study, proxy: proxy) } else { heading(versesTitle(study)) }
              }
              .id(Self.versesID)
            }
          }
          .pageMargins()
          // Close under the bar: the root's face carries tall air of its own above the letters.
          .padding(.top, WSTokens.Space.xs)
          .padding(.bottom, WSTokens.Space.md)
        }
      }
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    .navigationTitle("Root")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .topBarLeading) {
        Button("Close", systemImage: "xmark") { dismiss() }
      }
    }
    .sheet(item: $opened) { key in
      NavigationStack { VerseSheet(key: key) }
        .environment(player).environment(router).environment(session)
        .presentationDetents([.medium, .large])
    }
    .task { await load() }
    // The verses read again from the first as the form changes; the head stays.
    .task(id: form) { await readVerses(from: 0) }
  }

  private static let versesID = "verses"

  // MARK: The overview

  /// The root as the sheet's subject, its first senses in a line, its figures, and the word it was
  /// opened from.
  private func overview(_ study: RootStudy) -> some View {
    VStack(spacing: WSTokens.Space.md) {
      VStack(spacing: WSTokens.Space.xs) {
        // Twice the Arabic role, as the site sets the root in its display role: the subject.
        Text(study.root)
          .font(.custom(WSTokens.quranFace, size: WSTokens.Role.arabic.size * 2, relativeTo: .largeTitle))
          .foregroundStyle(WSTokens.Color.ink1)
          .environment(\.layoutDirection, .rightToLeft)
          .selectable(true)
        if !study.senses.isEmpty {
          Text(study.senses.prefix(3).joined(separator: "; "))
            .role(WSTokens.Role.lead)
            .foregroundStyle(WSTokens.Color.ink2)
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
            .selectable(true)
        }
      }
      .frame(maxWidth: .infinity)
      HStack(spacing: WSTokens.Space.sm) {
        figure(study.words, one: "word", many: "words")
        figure(everyVerse, one: "verse", many: "verses")
        figure(study.forms.count, one: "form", many: "forms")
      }
      if let word, let key { from(word, key) }
    }
  }

  /// One figure: the number large, what it counts beneath, on a card; a blank until it is counted.
  private func figure(_ value: Int?, one: LocalizedStringKey, many: LocalizedStringKey) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      Text(value.map { $0.formatted() } ?? " ")
        .role(WSTokens.Role.numeral)
        .monospacedDigit()
        .foregroundStyle(WSTokens.Color.ink1)
        .lineLimit(1)
        .minimumScaleFactor(0.5)
      Text(value == 1 ? one : many).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .glassSurface()
    .accessibilityElement(children: .combine)
  }

  /// The word the sheet was opened from: where it stands, its transliteration and gloss, and its
  /// Arabic, as a card that opens its verse.
  private func from(_ word: WordRow.Word, _ key: VerseKey) -> some View {
    Button {
      Haptics.play(.tap)
      opened = key
    } label: {
      HStack(spacing: WSTokens.Space.sm) {
        VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
          Text(key.verse == 0 ? "The Basmalah of Sura \(key.chapter), word \(word.index)" : "Verse \(key.description), word \(word.index)")
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink2)
          Text([word.transliterated, word.gloss].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", "))
            .role(WSTokens.Role.body, weight: .semibold)
            .foregroundStyle(WSTokens.Color.ink1)
            .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        Text(word.arabic).role(WSTokens.Role.arabic).foregroundStyle(WSTokens.Color.ink1)
      }
      .padding(WSTokens.Space.md)
      .frame(maxWidth: .infinity, alignment: .leading)
      .glassSurface()
      .contentShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    }
    .buttonStyle(.plain)
    .accessibilityHint("Opens the verse")
  }

  // MARK: Forms

  /// How far the forms' row fades out at its trailing edge, as a search's sets do.
  private static let fade = WSTokens.Space.xl

  /// The forms as one row of chips, within the page's margins and fading out at its trailing edge:
  /// Every form with the root's words, then each form the most used first, its spelling, its gloss
  /// and how many words, the one the verses keep to solid. On the page's ground (`PinnedGround`),
  /// so the verses beneath fade under it; a choice takes the sheet to the verses.
  private func forms(_ study: RootStudy, proxy: ScrollViewProxy) -> some View {
    ScrollView(.horizontal) {
      LazyHStack(spacing: WSTokens.Space.xs) {
        chip(nil, words: study.words, proxy: proxy) { Text("Every form") }
        ForEach(study.forms) { f in
          chip(f.form, words: f.words, proxy: proxy) {
            Text(f.spelling)
            Text(RootStudy.cleanGloss(f.gloss))
          }
          .accessibilityLabel("\(f.spelling), \(RootStudy.cleanGloss(f.gloss)), \(f.words) words")
        }
      }
      .padding(.trailing, Self.fade)
      .padding(.vertical, WSTokens.Space.xs)
    }
    .scrollIndicators(.hidden)
    .bareScrollEdges()
    .mask {
      HStack(spacing: 0) {
        Rectangle()
        LinearGradient(colors: [.black, .clear], startPoint: .leading, endPoint: .trailing)
          .frame(width: Self.fade)
      }
    }
    .padding(.bottom, WSTokens.Space.xs)
    .modifier(PinnedGround(margin: margin))
  }

  /// One form's chip: its words, then how many, as a search's sets carry their counts.
  private func chip<Label: View>(_ value: String?, words: Int, proxy: ScrollViewProxy, @ViewBuilder label: () -> Label) -> some View {
    Button {
      form = value
      withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.turn)) { proxy.scrollTo(Self.versesID, anchor: .top) }
    } label: {
      HStack(spacing: WSTokens.Space.xs) {
        label()
        Text(words.formatted()).monospacedDigit().opacity(0.7)
      }
    }
    .chip(selected: form == value)
    .accessibilityAddTraits(form == value ? .isSelected : [])
  }

  // MARK: Verses

  /// "1,382 verses", or "411 verses with قال, He said" while a form narrows them.
  private func versesTitle(_ study: RootStudy) -> String {
    guard !verses.isEmpty || total > 0 else { return String(localized: "Verses") }
    let count = total == 1 ? String(localized: "1 verse") : String(localized: "\(total.formatted()) verses")
    guard let form, let chosen = study.forms.first(where: { $0.form == form }) else { return count }
    return "\(count) \(String(localized: "with")) \(chosen.spelling), \(RootStudy.cleanGloss(chosen.gloss))"
  }

  /// The verses as the reader's cards, word by word, the root's words washed; then Show more.
  @ViewBuilder
  private var list: some View {
    if verses.isEmpty, reading {
      ThinkingStar(size: .large).frame(maxWidth: .infinity).padding(.vertical, WSTokens.Space.lg)
    } else if verses.isEmpty, failed {
      EmptyState("These verses could not be read just now.") {
        Button("Try again") { Task { await readVerses(from: 0) } }.glassAction(size: .small)
      }
    } else {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        ForEach(verses) { verse in
          VerseRow(
            verse: Verse(
              chapterNumber: verse.chapterNumber, verseNumber: verse.verseNumber,
              arabic: "", transliterated: "", texts: [settings.primary: verse.body ?? ""]
            ),
            words: verse.words,
            footnotes: [],
            live: false,
            picked: opened == verse.key,
            about: {
              Haptics.play(.tap)
              opened = verse.key
            },
            study: true,
            marked: Set(verse.wordIndexes),
            highlight: settings.primary == .english ? verse.marks : []
          )
        }
        if verses.count < total {
          Button {
            Task { await readVerses(from: verses.count) }
          } label: {
            Text("Show \(min(QuranAPI.rootPage, total - verses.count)) more")
          }
          .glassAction(size: .regular)
          .disabled(reading)
        }
      }
    }
  }

  /// A section's heading, pinned as the sheet scrolls, on the page's own ground (`PinnedGround`).
  private func heading(_ title: String) -> some View {
    Text(title)
      .role(WSTokens.Role.label)
      .foregroundStyle(WSTokens.Color.ink1)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.top, WSTokens.Space.xs)
      .padding(.bottom, WSTokens.Space.sm)
      .modifier(PinnedGround(margin: margin))
      .accessibilityAddTraits(.isHeader)
  }

  // MARK: Reading

  private func load() async {
    study = .loading
    do {
      if let found = try await QuranAPI.root(root) {
        study = .loaded(found)
      } else {
        study = .failed(String(localized: "No word in the numbered verses has this root."))
      }
    } catch {
      study = .failed(String(localized: "The root could not be read just now."))
    }
  }

  /// A page of verses from `skip`: from the first, the list starts over (a new form); after, the
  /// page is added to it.
  private func readVerses(from skip: Int) async {
    guard skip == 0 || !reading else { return }
    reading = true
    failed = false
    defer { reading = false }
    do {
      let page = try await QuranAPI.rootVerses(root, form: form, in: settings.primary, skip: skip)
      guard !Task.isCancelled else { return }
      if skip == 0 { verses = page } else { verses += page }
      total = page.first?.total ?? (skip == 0 ? 0 : total)
      if form == nil, skip == 0 { everyVerse = total }
    } catch {
      if !Task.isCancelled, skip == 0 { failed = true }
    }
  }
}

#Preview {
  NavigationStack { RootSheet(root: "ر ح م") }.previewEnvironment()
}

/// What pins over the root's verses stands on the page's own ground out to the screen's edges, so
/// nothing shows through it, and the ground eases out beneath it rather than ending on a line, so
/// a card scrolling under it fades away instead of being cut.
private struct PinnedGround: ViewModifier {
  let margin: CGFloat

  func body(content: Content) -> some View {
    content
      .background {
        WSTokens.Color.page.padding(.horizontal, -margin)
      }
      .overlay(alignment: .bottom) {
        LinearGradient(
          colors: [WSTokens.Color.page, WSTokens.Color.page.opacity(0)],
          startPoint: .top, endPoint: .bottom
        )
        .frame(height: WSTokens.Space.md)
        .padding(.horizontal, -margin)
        .offset(y: WSTokens.Space.md)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
      }
  }
}
