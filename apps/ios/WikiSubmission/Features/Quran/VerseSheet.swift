import Supabase
import SwiftUI
import WSTokens

/// A verse studied, in a sheet as Dictionary holds one entry (docs/Rules/ios.md): the bar names
/// it, and it opens straight on what to do with it (the actions as a wrapping row, since the
/// verse itself stands on the page beneath, its subtitle above it and its footnotes under its card
/// as the reader shows them), then its words, the verses SubmissionAI found bear on it (each opening a sheet of its own over this one) and its topics,
/// each a fold open by default. The site's verse sheet (`VerseStudy`), set for a phone.
struct VerseSheet: View {
  /// The verse studied, which the steps in the bar move along its sura in place.
  @State private var key: VerseKey
  /// The sura open beneath the sheet, which needs no way back to itself.
  var inSura: Int?
  /// Takes down the sheet this one was opened over, and so this one with it: a related verse's
  /// sheet that goes elsewhere (its sura, the chat, a topic) closes every verse sheet it stands on.
  var leave: (() -> Void)?
  @Environment(Router.self) private var router
  @Environment(Session.self) private var session
  @Environment(Player.self) private var player
  @Environment(\.dismiss) private var dismiss
  @State private var study: Loadable<Study> = .idle
  @State private var nested: VerseKey?
  @State private var copied = false
  /// The bookmarks, raised over the page once one is added here.
  @State private var bookmarking = false
  /// The verse as plain text, in a sheet over this one.
  @State private var shown: ShownText?
  /// The gloss of the word whose glance is open beneath, marked in the verse's English above.
  @State private var glanced: String?
  private let settings = ReaderSettings.shared
  private let catalog = Catalog.shared

  /// `seed` is the verse as the screen beneath already holds it (the reader's row): the sheet
  /// opens on it at once, its actions ready, and the rest settles in as it is read, rather than
  /// waiting on a star for every part.
  init(key: VerseKey, inSura: Int? = nil, leave: (() -> Void)? = nil, seed: Verse? = nil) {
    _key = State(initialValue: key)
    _study = State(initialValue: seed.map { .loaded(Study.only($0)) } ?? .idle)
    self.inSura = inSura
    self.leave = leave
  }

  struct Study {
    let verse: Verse
    /// The subtitle that stands before the verse, where one does.
    let subtitle: String?
    let footnotes: [String]
    let words: [WordRow.Word]
    let note: VerseNote?
    let related: [VerseNote]
    /// The related verses' own words, by key.
    let relatedTexts: [String: String]

    /// The verse alone, before its subtitle, footnotes, words and notes are read.
    static func only(_ verse: Verse) -> Study {
      Study(verse: verse, subtitle: nil, footnotes: [], words: [], note: nil, related: [], relatedTexts: [:])
    }
  }

  var body: some View {
    LoadState(state: study, retry: load) { study in
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          actions(study)
          text(study)
          if !study.words.isEmpty {
            // Folded until asked for: the verse stands above it, and the words are a long read.
            Fold("Word by word", opensFolded: true) { WordsRow(words: study.words, key: key) { glanced = $0 } }
          }
          if let related = study.note?.related, !related.isEmpty {
            Fold("Related verses") {
              VStack(spacing: 0) {
                ForEach(related, id: \.self) { ref in
                  if let other = VerseKey(ref) {
                    Button { nested = other } label: {
                      HStack(spacing: WSTokens.Space.md) {
                        // The verse's own words as the verse, and beneath them, apart, what the
                        // notes say links it here, under the glyph that marks what is written
                        // about the Quran rather than in it.
                        VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
                          Text(ref).role(WSTokens.Role.label).monospacedDigit().foregroundStyle(WSTokens.Color.ink1)
                          if let words = study.relatedTexts[ref], !words.isEmpty {
                            Text(words).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink1)
                              .directed(settings.primary)
                          }
                          if settings.primary == .english, let gist = study.related.first(where: { $0.verseId == ref })?.gist {
                            Label {
                              Text(gist).role(WSTokens.Role.caption).italic().foregroundStyle(WSTokens.Color.ink2)
                            } icon: {
                              Image(systemName: "sparkles").role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
                            }
                            .labelStyle(.titleAndIcon)
                          }
                        }
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
                      }
                      .padding(.vertical, WSTokens.Space.sm)
                      .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                  }
                }
              }
            }
          }
          if let topics = study.note?.topics, !topics.isEmpty {
            Fold("Topics") {
              FlowLayout(spacing: WSTokens.Space.xs, lineSpacing: WSTokens.Space.xs) {
                ForEach(topics, id: \.self) { topic in
                  Button {
                    close()
                    router.search(topic)
                  } label: {
                    Text(topic).role(WSTokens.Role.labelSm)
                  }
                  .glassAction(size: .small)
                }
              }
            }
          }
        }
        .pageMargins()
        .padding(.vertical, WSTokens.Space.md)
      }
      .countsReading()
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    // The verse read, as history counts it, beside the sura beneath it; opened, it is a look at it
    // at once, however soon the sheet is closed.
    .readingVisit(.verse, key.description)
    .onAppear { VisitTracker.shared.noteVerse(key) }
    .onChange(of: key) { _, next in VisitTracker.shared.noteVerse(next) }
    .navigationTitle(key.description)
    .sheetSubtitle(catalog.chapter(key.chapter)?.title ?? "")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .topBarLeading) {
        Button("Close", systemImage: "xmark") { dismiss() }
      }
      // The verses either side, within the sura as the site's sheet steps, so a step never
      // leaves the sura the bar names.
      ToolbarItemGroup(placement: .topBarTrailing) {
        Button("Previous verse", systemImage: "chevron.up") { step(-1) }
          .disabled(key.verse <= 1)
        Button("Next verse", systemImage: "chevron.down") { step(1) }
          .disabled(key.verse >= verseCount)
      }
    }
    .sheet(item: $nested) { other in
      NavigationStack { VerseSheet(key: other, inSura: inSura, leave: close) }
        .environment(player).environment(router).environment(session)
        .presentationDetents([.medium, .large])
    }
    // A bookmark opened from here takes this sheet down with it.
    .bookmarksSheet(isPresented: $bookmarking, leave: close)
    .textSheet($shown)
    .task(id: key) { await load() }
  }

  /// The verse as the reader's own card sets it (`VerseRow`), beneath its actions and above its
  /// words, as it stands in Verses: the subtitle before it and its footnotes under the card, each as
  /// the reader's settings show them; the words have their own place further down the sheet.
  private func text(_ study: Study) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      if settings.subtitles, let subtitle = study.subtitle { SubtitleLine(text: subtitle) }
      VerseRow(
        verse: study.verse, footnotes: settings.footnotes ? study.footnotes : [],
        live: false, picked: false, about: {}, highlight: glossTerms(glanced)
      )
      // A footnote's references: a verse opens its own sheet over this one; an appendix or the
      // introduction takes the sheets down and opens where they were, as Read in Sura does.
      .modifier(CitationLinks(openVerse: { nested = $0 }, openDocument: { route in
        close()
        router.show(route)
      }))
    }
  }

  /// What to do with the verse, as a wrapping row: the way to the sura where it is not beneath,
  /// copy, share (the words Copy takes, nothing more), bookmark, recite (which opens the reader at
  /// the verse and plays), the words as plain text, and ask.
  private func actions(_ study: Study) -> some View {
    let words = VerseCopy.text(
      [study.verse], settings: settings,
      subtitles: study.subtitle.map { [key: $0] } ?? [:], footnotes: [key: study.footnotes]
    )
    return FlowLayout(spacing: WSTokens.Space.sm, lineSpacing: WSTokens.Space.sm) {
        if inSura != key.chapter {
          Button {
            close()
            router.show(.sura(key.chapter, verse: key.verse))
          } label: { Label("Read in Sura \(key.chapter)", systemImage: "book") }
            .glassAction(size: .regular)
        }
        Button {
          UIPasteboard.general.string = words
          copied = true
        } label: { Label(copied ? "Copied" : "Copy", systemImage: copied ? "checkmark" : "doc.on.doc") }
          .glassAction(size: .regular)
        ShareLink(item: words) { Label("Share", systemImage: "square.and.arrow.up") }
          .glassAction(size: .regular)
        Button {
          bookmarking = Bookmarks.toggle(.verse, key.description, signedIn: session.user != nil)
        } label: { Label(bookmarked ? "Remove bookmark" : "Bookmark", systemImage: bookmarked ? "bookmark.slash" : "bookmark") }
          .glassAction(size: .regular)
        if !catalog.reciters.isEmpty {
          Button {
            close()
            // Over its own sura the reader is already there and follows the recitation; from
            // anywhere else the sura opens at the verse.
            if inSura != key.chapter { router.show(.sura(key.chapter, verse: key.verse)) }
            Recitation.play(key.chapter, from: key.verse, on: player)
          } label: { Label("Recite", systemImage: "play") }
            .glassAction(size: .regular)
        }
        Button {
          shown = ShownText(title: key.description, text: words)
        } label: { Label("Text", systemImage: "doc.plaintext") }
          .glassAction(size: .regular)
        Button {
          close()
          router.show(.chat(draft: VerseCopy.question([key])))
        } label: { Label("Ask", systemImage: "sparkles") }
          .glassAction(size: .regular)
    }
  }

  private var bookmarked: Bool { Bookmarks.has(.verse, key.description) }

  private var verseCount: Int { catalog.chapter(key.chapter)?.verseCount ?? key.verse }

  /// Turns the sheet to the verse `by` away in the same sura, leaving what was done with the one
  /// before (a copy, a word glanced) behind.
  private func step(_ by: Int) {
    let next = key.verse + by
    guard next >= 1, next <= verseCount else { return }
    copied = false
    glanced = nil
    key = VerseKey(chapter: key.chapter, verse: next)
  }

  /// Closes the sheets of verses down to the page: the first sheet's own dismissal, which takes
  /// every sheet stacked over it along.
  private func close() {
    if let leave { leave() } else { dismiss() }
  }

  private func load() async {
    // What stands is kept while it is this verse (opened on the reader's row); another verse,
    // stepped to in the bar, waits on the star until its words are read.
    if study.value?.verse.key != key { study = .loading }
    do {
      let primary = settings.primary
      // The other translations the settings turn on come too, for what Copy and Text take.
      let translations = [primary] + settings.additional.compactMap { if case .translation(let t) = $0 { t } else { nil } }
      async let row = QuranAPI.verse(key, in: translations)
      async let notes = QuranAPI.footnotes(key, in: primary)
      async let heading = QuranAPI.subtitle(key, in: primary)
      async let words = QuranAPI.words(key.chapter, verse: key.verse)
      async let own = QuranAPI.notes([key.description])
      guard let first = try await row else {
        let count = catalog.chapter(key.chapter)?.verseCount ?? 0
        study = .failed(String(localized: "There is no verse \(key.description). Sura \(key.chapter) has \(count) verses."))
        return
      }
      let verse = Verse(
        chapterNumber: key.chapter, verseNumber: key.verse,
        arabic: first["arabic"]?.stringValue ?? "", transliterated: first["transliterated"]?.stringValue ?? "",
        texts: Dictionary(uniqueKeysWithValues: translations.map { ($0, first[$0.rawValue]?.stringValue ?? "") })
      )
      // The verse at once, as soon as it is read, its actions with it; the rest follows.
      if study.value?.verse.key != key { study = .loaded(Study.only(verse)) }
      let note = try? await own.first
      let refs = note?.related ?? []
      async let gists = primary == .english ? ((try? await QuranAPI.notes(refs)) ?? []) : []
      async let texts = QuranAPI.texts(refs, in: primary)
      let whole = Study(
        verse: verse,
        subtitle: (try? await heading) ?? nil,
        footnotes: try await notes,
        words: (try? await words.first?.words) ?? [],
        note: note, related: await gists, relatedTexts: await texts
      )
      // Settled into place beneath what already stands.
      withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { study = .loaded(whole) }
    } catch {
      // A sheet already standing on its verse keeps it; only one with nothing to show fails.
      if study.value?.verse.key != key {
        study = .failed(String(localized: "This verse could not be loaded just now."))
      }
    }
  }
}

/// A section that folds: its heading with a chevron at the trailing end, open by default, its
/// contents settling in and out.
private struct Fold<Content: View>: View {
  let title: LocalizedStringKey
  @ViewBuilder let content: Content
  @State private var open: Bool

  init(_ title: LocalizedStringKey, opensFolded: Bool = false, @ViewBuilder content: () -> Content) {
    self.title = title
    self.content = content()
    _open = State(initialValue: !opensFolded)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      Button {
        withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { open.toggle() }
      } label: {
        HStack(spacing: WSTokens.Space.xs) {
          Text(title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          Spacer(minLength: WSTokens.Space.sm)
          Image(systemName: "chevron.down")
            .font(.footnote.weight(.semibold))
            .foregroundStyle(WSTokens.Color.ink3)
            .rotationEffect(.degrees(open ? 0 : -90))
        }
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityAddTraits(.isHeader)
      .accessibilityValue(open ? "Expanded" : "Collapsed")
      if open { content.transition(.opacity) }
    }
    .clipped()
  }
}

#Preview {
  NavigationStack { VerseSheet(key: VerseKey(chapter: 2, verse: 255)) }.previewEnvironment()
}
