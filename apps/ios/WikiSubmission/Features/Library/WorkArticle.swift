import SwiftUI
import WSTokens

/// A work read from a page of prose (a post, an issue, a page of a GitBook), set as the article it
/// was: its headings, its paragraphs, its quotations inset, its lists, its tables, and every verse
/// or appendix it names a link that opens the verse's sheet or the document, as SubmissionAI's
/// answers are set. A study of the Bible links only the keys it writes as the Quran's
/// (`AiText.scripture(of:)`). It stays in the reading role of the interface: a community's words,
/// not scripture.
struct WorkArticle: View {
  let parts: [WorkTextPart]
  @Environment(Router.self) private var router
  @Environment(Player.self) private var player
  @Environment(Session.self) private var session
  /// A verse the text cites, opened in its sheet over the article.
  @State private var about: VerseKey?

  var body: some View {
    let scripture = AiText.scripture(of: parts.map(\.body))
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      ForEach(Array(parts.enumerated()), id: \.element.id) { index, part in
        Group {
          switch part.shape {
          case .heading:
            // A post's sections stand out from its paragraphs as a magazine's do: its main
            // headings at the title's size, a step down beneath them, with room above each.
            Text(AiText.rendered(part.text, scripture: scripture))
              .role(part.level <= 2 ? WSTokens.Role.title : part.level == 3 ? WSTokens.Role.heading : WSTokens.Role.label)
              .foregroundStyle(WSTokens.Color.ink1)
              .padding(.top, index == 0 ? 0 : WSTokens.Space.lg)
              .accessibilityAddTraits(.isHeader)
          case .quote where part.hasArabic, .paragraph where part.hasArabic:
            VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
              ForEach(Array(part.stretches.enumerated()), id: \.offset) { _, stretch in
                if stretch.arabic {
                  arabic(stretch.text)
                } else if part.shape == .quote {
                  quote(stretch.text, scripture: scripture)
                } else {
                  Text(AiText.rendered(stretch.text, scripture: scripture))
                    .role(WSTokens.Role.lead, weight: .regular)
                    .foregroundStyle(WSTokens.Color.ink1)
                }
              }
            }
          case .quote:
            quote(part.text, scripture: scripture)
          case .item:
            HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
              Text(part.ordered ? "\(ordinal(of: index))." : "\u{2022}")
                .role(WSTokens.Role.lead, weight: .regular).foregroundStyle(WSTokens.Color.ink3).monospacedDigit()
              Text(AiText.rendered(part.text, scripture: scripture))
                .role(WSTokens.Role.lead, weight: .regular).foregroundStyle(WSTokens.Color.ink1)
            }
            .padding(.leading, WSTokens.Space.sm)
          case .paragraph:
            Text(AiText.rendered(part.text, scripture: scripture))
              .role(WSTokens.Role.lead, weight: .regular)
              .foregroundStyle(WSTokens.Color.ink1)
          case .continued:
            // An issue's "Cont'd on page 2" says nothing where its pages run on as one.
            EmptyView()
          case .table:
            table(part, scripture: scripture)
          }
        }
        // Where a citation of the part lands (`WorkView`).
        .id(Self.anchor(part.position))
      }
    }
    .textSelection(.enabled)
    .padding(.top, WSTokens.Space.sm)
    .modifier(CitationLinks(openVerse: { about = $0 }, openDocument: { router.show($0) }))
    .sheet(item: $about) { key in
      NavigationStack { VerseSheet(key: key) }
        .environment(player).environment(router).environment(session)
        .presentationDetents([.medium, .large])
    }
  }

  /// A part's place on the page, by its position, which a citation scrolls to.
  static func anchor(_ position: Int) -> String { "part-\(position)" }

  /// Arabic, as a post quotes a verse in it: right to left in the Arabic's face.
  private func arabic(_ text: String) -> some View {
    Text(text)
      .role(WSTokens.Role.arabic)
      .foregroundStyle(WSTokens.Color.ink1)
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .environment(\.layoutDirection, .rightToLeft)
  }

  /// An extract: the body in the second ink, set in from a hairline.
  private func quote(_ text: String, scripture: AiText.Scripture) -> some View {
    Text(AiText.rendered(text, scripture: scripture))
      .role(WSTokens.Role.lead, weight: .regular)
      .foregroundStyle(WSTokens.Color.ink2)
      .padding(.leading, WSTokens.Space.md)
      .overlay(alignment: .leading) {
        Rectangle().fill(WSTokens.Color.hairline1).frame(width: WSTokens.hairline)
      }
  }

  /// A table as print rules one: its head in the label face, a hairline between rows, each column
  /// no wider than the sidebar so a long cell wraps, sideways when wider than the screen.
  private func table(_ part: WorkTextPart, scripture: AiText.Scripture) -> some View {
    let rows = part.rows
    let columns = rows.map(\.count).max() ?? 0
    return ScrollView(.horizontal) {
      Grid(alignment: .topLeading, horizontalSpacing: WSTokens.Space.md, verticalSpacing: WSTokens.Space.xs) {
        ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
          GridRow {
            ForEach(0..<columns, id: \.self) { k in
              Text(AiText.rendered(k < row.count ? row[k] : "", scripture: scripture))
                .role(index < part.head ? WSTokens.Role.label : WSTokens.Role.subhead)
                .foregroundStyle(WSTokens.Color.ink1)
                .frame(maxWidth: WSTokens.Screen.sidebar, alignment: .leading)
                .fixedSize(horizontal: false, vertical: true)
            }
          }
          if index < rows.count - 1 {
            Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline)
              .gridCellUnsizedAxes(.horizontal)
          }
        }
      }
      .padding(.vertical, WSTokens.Space.xs)
    }
    .scrollIndicators(.hidden)
  }

  /// An item's number in its list: counted from the first item of the run it stands in.
  private func ordinal(of index: Int) -> Int {
    var n = 1
    var i = index - 1
    while i >= 0, parts[i].shape == .item, parts[i].ordered {
      n += 1
      i -= 1
    }
    return n
  }
}

/// A long work's contents as GitBook's sidebar lists them (`ContentsList` on the site): a group a
/// chapter with its pages, each a row that opens that page alone.
struct WorkContents: View {
  let outline: [WorkOutlineEntry]
  let open: (WorkOutlineEntry) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      ForEach(WorkOutlineEntry.chapters(outline), id: \.head.id) { chapter in
        VStack(alignment: .leading, spacing: 0) {
          ForEach(Array(([chapter.head] + chapter.pages).enumerated()), id: \.element.id) { index, entry in
            if index > 0 { Divider().padding(.leading, WSTokens.Space.md) }
            Button { open(entry) } label: {
              HStack(spacing: WSTokens.Space.sm) {
                // The label's tighter leading, at the body's weight: a title that wraps reads as
                // one entry, not two.
                Text(entry.title).role(WSTokens.Role.label).fontWeight(.regular)
                  .foregroundStyle(WSTokens.Color.ink1)
                  .multilineTextAlignment(.leading)
                Spacer(minLength: WSTokens.Space.sm)
                Image(systemName: "chevron.right").imageScale(.small).foregroundStyle(WSTokens.Color.ink3)
              }
              .padding(.horizontal, WSTokens.Space.md)
              // A wrapped title keeps about the inset a one-line row has inside its 44.
              .padding(.vertical, WSTokens.Space.sm)
              .frame(minHeight: WSTokens.Space.hit)
              .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
          }
        }
        .cardSurface()
      }
    }
  }
}

extension WorkOutlineEntry {
  /// The contents grouped as GitBook's sidebar groups it: each chapter with the pages beneath it.
  static func chapters(_ outline: [WorkOutlineEntry]) -> [(head: WorkOutlineEntry, pages: [WorkOutlineEntry])] {
    var chapters: [(head: WorkOutlineEntry, pages: [WorkOutlineEntry])] = []
    for entry in outline {
      if entry.depth == 1 || chapters.isEmpty {
        chapters.append((entry, []))
      } else {
        chapters[chapters.count - 1].pages.append(entry)
      }
    }
    return chapters
  }
}

/// One page of a long work, as GitBook opens a page from its sidebar: the page's title with its
/// chapter, then its text alone. The bar names the page and opens the contents, the one being read
/// checked; the bottom bar steps to the page before and after, as the reader steps between suras.
struct WorkPageView: View {
  let work: Work
  let outline: [WorkOutlineEntry]
  @State var entry: WorkOutlineEntry
  @State private var parts: Loadable<[WorkTextPart]> = .idle
  @State private var showsContents = false

  private var index: Int { outline.firstIndex(of: entry) ?? 0 }
  private var before: WorkOutlineEntry? { index > 0 ? outline[index - 1] : nil }
  private var after: WorkOutlineEntry? { index + 1 < outline.count ? outline[index + 1] : nil }
  private var chapter: WorkOutlineEntry? {
    entry.depth == 2 ? outline[..<index].last { $0.depth == 1 } : nil
  }

  var body: some View {
    LoadState(state: parts, retry: load) { parts in
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
            if let chapter {
              Text(chapter.title).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
            }
            Text(entry.title).role(WSTokens.Role.title).foregroundStyle(WSTokens.Color.ink1)
              .accessibilityAddTraits(.isHeader)
          }
          WorkArticle(parts: parts)
        }
        .pageMargins()
        .padding(.vertical, WSTokens.Space.md)
        .frame(maxWidth: WSTokens.Screen.reading)
        .frame(maxWidth: .infinity)
      }
      .countsReading()
      // A new page starts at its top.
      .id(entry.id)
    }
    .background(WSTokens.Color.page.ignoresSafeArea())
    // A page of a long work is the work read, as history counts it, carrying on its visit.
    .readingVisit(.work, work.slug)
    .navigationTitle(work.title)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .principal) {
        Button { showsContents = true } label: {
          HStack(spacing: WSTokens.Space.xs) {
            Text(entry.title).role(WSTokens.Role.label).lineLimit(1)
            Image(systemName: "chevron.down").imageScale(.small)
          }
          .foregroundStyle(WSTokens.Color.ink1)
        }
        .accessibilityLabel("\(entry.title), contents")
      }
      ToolbarItemGroup(placement: .bottomBar) {
        Button("Previous", systemImage: "chevron.left") { if let before { entry = before } }
          .disabled(before == nil)
        Spacer()
        Text("\(index + 1) of \(outline.count)").role(WSTokens.Role.caption)
          .foregroundStyle(WSTokens.Color.ink2).monospacedDigit()
        Spacer()
        Button("Next", systemImage: "chevron.right") { if let after { entry = after } }
          .disabled(after == nil)
      }
    }
    .sheet(isPresented: $showsContents) { contents }
    .task(id: entry) { await load() }
  }

  /// The whole contents in a sheet, a section a chapter, the page being read checked and in view.
  private var contents: some View {
    NavigationStack {
      ScrollViewReader { list in
        List {
          ForEach(WorkOutlineEntry.chapters(outline), id: \.head.id) { chapter in
            Section {
              ForEach([chapter.head] + chapter.pages) { page in
                Button {
                  showsContents = false
                  entry = page
                } label: {
                  HStack {
                    Text(page.title).role(WSTokens.Role.body).foregroundStyle(WSTokens.Color.ink1)
                    Spacer(minLength: WSTokens.Space.sm)
                    if page == entry { Image(systemName: "checkmark").foregroundStyle(WSTokens.Color.ink1) }
                  }
                }
              }
            }
          }
        }
        .onAppear { list.scrollTo(entry.id, anchor: .center) }
      }
      .navigationTitle("Contents")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarTrailing) { Button("Close", systemImage: "xmark") { showsContents = false } }
      }
    }
    .presentationDetents([.medium, .large])
  }

  /// The page's own text: from its heading to the next entry's, its heading left out, since the
  /// page's title stands above it.
  private func load() async {
    parts = .loading
    do {
      let held = try await LibraryAPI.section(work: work.id, from: entry.position, until: after?.position)
      parts = .loaded(held.filter { $0.position != entry.position })
    } catch {
      parts = .failed(error.loadMessage)
    }
  }
}
