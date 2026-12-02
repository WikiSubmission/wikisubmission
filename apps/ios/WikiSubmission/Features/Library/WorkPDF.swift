import PDFKit
import SwiftUI
import WSTokens

/// A fetch under way: the star, and how much has come, of how much once the server says it (the
/// bytes alone where it never does), counted from the transfer itself (`FileFetch`).
struct FetchProgress: View {
  let received: Int64
  let expected: Int64

  var body: some View {
    VStack(spacing: WSTokens.Space.md) {
      ThinkingStar(size: .large)
      if expected > 0 {
        ProgressView(value: Double(min(received, expected)), total: Double(expected))
        Text("\(FileFetch.size(received)) of \(FileFetch.size(expected))")
          .role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3).monospacedDigit()
      } else if received > 0 {
        Text(FileFetch.size(received))
          .role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3).monospacedDigit()
      }
    }
    .padding(.horizontal, WSTokens.Space.xl)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}

/// A PDF the Library keeps, read in the work's page as the site's work page reads it
/// (`pdf-pages.tsx`): fetched once to the phone (`FileFetch.cached`), then its pages one under
/// another in a page-shaped frame, opening at the page a citation names. The page in view is told
/// back (`page`), so Open PDF opens the whole document where the reader is, and the fetched file
/// (`file`), which Open PDF and Share use rather than fetching it again.
struct WorkPDF: View {
  let url: URL
  @Binding var page: Int
  @Binding var file: URL?
  @State private var state: Loadable<URL> = .idle
  @State private var received: Int64 = 0
  @State private var expected: Int64 = 0

  var body: some View {
    ZStack {
      WSTokens.Color.band
      switch state {
      case .loaded(let local):
        PDFPages(url: local, page: $page)
      case .failed:
        LoadState(state: state, retry: fetch) { (_: URL) in EmptyView() }
      default:
        FetchProgress(received: received, expected: expected)
      }
    }
    .aspectRatio(WSTokens.Aspect.cover, contentMode: .fit)
    .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous))
    .task(id: url) { if state.value == nil { await fetch() } }
  }

  private func fetch() async {
    state = .loading
    do {
      let local = try await FileFetch.cached(url) { done, all in
        received = done
        expected = all
      }
      state = .loaded(local)
      file = local
    } catch is CancellationError {
    } catch let error as URLError where error.code == .cancelled {
    } catch {
      state = .failed(String(localized: "The PDF could not be fetched just now."))
    }
  }
}

/// The whole PDF over the page, from Open PDF: its pages at the screen's width from where the
/// reader was, under a bar with Close and Share, which hands on the file itself.
struct PDFSheet: View {
  let file: URL
  let title: String
  @Binding var page: Int
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      PDFPages(url: file, page: $page)
        .ignoresSafeArea(edges: .bottom)
        .background(WSTokens.Color.band.ignoresSafeArea())
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
          ToolbarItem(placement: .topBarTrailing) { ShareLink(item: file) }
        }
    }
  }
}

/// PDFKit's view of a document: the pages one under another at the frame's width, as a reader
/// scrolls them. `page` (from one) is the page in view, set as the reader scrolls and followed
/// when it is set from outside (a citation, the inline view's place handed to the sheet).
struct PDFPages: UIViewRepresentable {
  let url: URL
  @Binding var page: Int

  func makeCoordinator() -> Coordinator { Coordinator(page: $page) }

  func makeUIView(context: Context) -> PDFView {
    let view = OpeningPDFView()
    view.displayMode = .singlePageContinuous
    view.displayDirection = .vertical
    view.autoScales = true
    view.backgroundColor = .clear
    view.document = PDFDocument(url: url)
    context.coordinator.view = view
    NotificationCenter.default.addObserver(
      context.coordinator, selector: #selector(Coordinator.turned), name: .PDFViewPageChanged, object: view
    )
    // The page asked for is gone to once the view has its size: before that a jump lands
    // nowhere, and the first page it lays out would be told back as the page in view, losing
    // the one the citation named. Until then the coordinator tells nothing back.
    view.start = page
    view.opened = { [weak coordinator = context.coordinator] in coordinator?.open = true }
    return view
  }

  func updateUIView(_ view: PDFView, context: Context) {
    context.coordinator.page = $page
    if view.document?.documentURL != url { view.document = PDFDocument(url: url) }
    guard context.coordinator.open else { return }
    if let current = view.currentPage, let document = view.document, document.index(for: current) + 1 != page {
      Self.go(view, to: page)
    }
  }

  static func go(_ view: PDFView, to page: Int) {
    guard let document = view.document, document.pageCount > 0 else { return }
    let index = min(max(0, page - 1), document.pageCount - 1)
    if let target = document.page(at: index) { view.go(to: target) }
  }

  @MainActor final class Coordinator: NSObject {
    var page: Binding<Int>
    weak var view: PDFView?
    /// Whether the view has gone to the page it opened at; until then its turns are its layout.
    var open = false

    init(page: Binding<Int>) { self.page = page }

    @objc func turned() {
      guard open, let view, let current = view.currentPage, let document = view.document else { return }
      let n = document.index(for: current) + 1
      if page.wrappedValue != n { page.wrappedValue = n }
    }
  }
}

/// A PDFView that goes to the page it opens at on its first layout with a size, then says so.
final class OpeningPDFView: PDFView {
  /// The page (from one) to open at, until it is gone to.
  var start: Int?
  var opened: (() -> Void)?

  override func layoutSubviews() {
    super.layoutSubviews()
    guard let start, bounds.width > 0, let document, document.pageCount > 0 else { return }
    self.start = nil
    PDFPages.go(self, to: start)
    opened?()
  }
}
