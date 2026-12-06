import SwiftUI
import WSTokens

/// A day's study (`quran_days.study`), a sheet that reads as a short piece: the day's title
/// inline with the passage beneath it and Close at the leading end; then the paragraph placing the
/// passage, where the study has one, and its paragraphs set as a topic's overview is, the verses
/// they name linked and the verses it leans on among them as the reader's own verse cards
/// (`StudyVerse`), each opening its sheet; then Read on, the day's own passage and the readings the
/// study sends a reader on to, each a sura's poster that closes the sheet and opens the sura at the
/// range, where the whole passage is read. At its foot Flashcards where the
/// day has a deck to go through, else Done.
struct StudySheet: View {
  let day: QuranDay
  /// Opens the day's deck once the sheet is down; none where there is no deck to open.
  var cards: (() -> Void)?
  @Environment(Session.self) private var session
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @Environment(\.dismiss) private var dismiss
  @State private var about: VerseKey?
  private let catalog = Catalog.shared

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.md) {
          // The day's painting leads the read, as it leads the day's card and its deck, so the
          // study stands as the day's own and not a page of prose.
          if day.chapter != nil {
            DailyArt(chapter: day.chapter, seed: day.date, pixels: 1200, shade: .none)
              .frame(height: WSTokens.Figure.section * 0.8)
              .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
              .padding(.bottom, WSTokens.Space.xs)
          }
          if let study = day.study {
            // One size throughout, the lead's at the regular weight, as a topic's account reads:
            // the paragraph placing the passage, then the rest, each verse they name a link that
            // opens the verse's sheet.
            if let context = study.context {
              AiBlocks(blocks: AiBlockText.set(context), role: WSTokens.Role.lead, weight: .regular)
            }
            ForEach(Array(study.paragraphs.enumerated()), id: \.offset) { index, paragraph in
              AiBlocks(blocks: AiBlockText.set(paragraph), role: WSTokens.Role.lead, weight: .regular)
              ForEach(study.quoted(after: index), id: \.self) { quote in
                if let key = VerseKey(quote.key) {
                  StudyVerse(key: key, quoted: quote.text) { about = $0 }
                }
              }
            }
          }
          if day.hasStudy { readOn }
        }
        .frame(maxWidth: WSTokens.Screen.reading, alignment: .leading)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, WSTokens.Space.sheetMargin)
        .padding(.vertical, WSTokens.Space.md)
        .modifier(CitationLinks(openVerse: { about = $0 }, openDocument: { route in
          dismiss()
          router.show(route)
        }))
      }
      .pageBackground()
      .navigationTitle(Text(verbatim: day.theme))
      .navigationBarTitleDisplayMode(.inline)
      .sheetSubtitle(DailyReference.of(day))
      .toolbar {
        ToolbarItem(placement: .topBarLeading) {
          Button("Close", systemImage: "xmark") { dismiss() }
        }
      }
      .safeAreaInset(edge: .bottom, spacing: 0) { foot }
    }
    .presentationDetents([.large])
    .sheet(item: $about) { key in
      NavigationStack { VerseSheet(key: key) }
        .environment(session)
        .environment(player)
        .environment(router)
    }
    .task { await catalog.load() }
  }

  // MARK: The piece

  // MARK: Read on

  /// The day's own passage, then the readings the study offers, each a sura's poster as the Quran's
  /// shelf of suras draws it, its range beneath the name and why to read it at the foot. A tap
  /// closes the sheet and opens the sura at the range's first verse.
  private var readOn: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline)
        .padding(.top, WSTokens.Space.sm)
      Text("Read on")
        .role(WSTokens.Role.label, weight: .semibold)
        .foregroundStyle(WSTokens.Color.ink1)
        .accessibilityAddTraits(.isHeader)
      Shelf {
        ForEach(day.readOn) { card in
          Button { open(card) } label: { poster(card) }
            .cardLink()
            .shelfItem()
        }
      }
      // The sheet's own margin already holds the row; the shelf adds none of its own.
      .environment(\.pageMargin, 0)
    }
  }

  private func poster(_ card: DailyReadOn) -> some View {
    let name = catalog.chapter(card.chapter)?.title ?? String(localized: "Sura \(card.chapter)")
    let range = card.range ?? String(localized: "Sura \(card.chapter)")
    let why = card.why ?? (card.from == nil
      ? String(localized: "The day's sura, in the reader")
      : String(localized: "The day's passage, in the reader"))
    return Poster(
      visual: "sura-\(card.chapter)", tone: ChapterTile.tone(card.chapter),
      title: name, subtitle: range, foot: why,
      label: Text(verbatim: "\(name), \(range). \(why)"),
      aspect: WSTokens.Aspect.chapter
    )
  }

  private func open(_ card: DailyReadOn) {
    dismiss()
    router.show(.sura(card.chapter, verse: card.from?.verse))
  }

  // MARK: The foot

  private var foot: some View {
    Group {
      if let cards {
        Button(action: cards) {
          Label("Flashcards", systemImage: "rectangle.stack").frame(maxWidth: .infinity)
        }
        .primaryAction(size: .large, feel: .open)
      } else {
        Button { dismiss() } label: { Text("Done").frame(maxWidth: .infinity) }
          .glassAction(size: .large)
      }
    }
    .padding(.horizontal, WSTokens.Space.sheetMargin)
    .padding(.vertical, WSTokens.Space.md)
    .dockSurface()
  }
}
