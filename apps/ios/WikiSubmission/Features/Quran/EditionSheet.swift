import SwiftUI
import WSTokens

/// A book edition of the Quran as the reader's choices name it: a translation alone, or with the
/// Arabic beside it, as the site names one (`Edition` in `packages/quran`). Every publish builds
/// each of these, so one is always there to open.
struct BookEdition: Identifiable, Hashable {
  let language: Translation
  let arabic: Bool

  /// The key the edition is kept under in `quran_editions` and the site's address spells
  /// ("english", "english+arabic"): a wire value.
  var key: String { arabic ? "\(language.rawValue)+arabic" : language.rawValue }
  var id: String { key }

  var label: String {
    arabic ? String(localized: "\(language.label) with Arabic") : language.label
  }

  /// The site's address for the file (`/quran/book/<key>.pdf`), which stays the same while the
  /// file behind it is replaced at each publish.
  var address: URL { AppConfig.siteURL.appending(path: "quran/book/\(key).pdf") }
}

extension ReaderSettings {
  /// The edition that matches what the reader shows, as the site's `bookEdition` picks it: the
  /// translation, with the Arabic when it is on the page (Reading in the original or with the
  /// Arabic beside each paragraph, or the Arabic with each verse). The other translations a reader adds are not in it: a book holds one.
  var book: BookEdition {
    BookEdition(language: primary, arabic: mode == .reading ? original || beside.contains(.arabic) : additional.contains(.arabic))
  }
}

extension BookEdition {
  /// An edition no publish has built yet.
  struct NotBuilt: Error {}

  private struct Kept: Decodable {
    let fileHash: String
    enum CodingKeys: String, CodingKey { case fileHash = "file_hash" }
  }

  /// Where the edition's builds are kept on the phone: in the caches, which the system may clear,
  /// a folder a build under the file's hash, the file under the name it is shared by.
  private var folder: URL {
    URL.cachesDirectory.appending(path: "library").appending(path: "book").appending(path: key)
  }

  private var name: String { "Quran (\(label)).pdf" }

  /// The edition's file on the phone, fetched when the phone holds no copy of the build that is
  /// current. The table says which build that is (its file's hash), so a copy already read is
  /// handed on without fetching it again, and a publish is noticed the next time the book is
  /// opened. The hash rides on the address as well, so no cache between the app and the site
  /// answers with the build before. Offline, or when the table cannot be read, the copy last
  /// kept is the book.
  func file(progress: @escaping @MainActor @Sendable (Int64, Int64) -> Void) async throws -> URL {
    let files = FileManager.default
    let current: String
    do {
      let rows: [Kept] = try await Backend.reader.from("quran_editions")
        .select("file_hash").eq("key", value: key).limit(1).execute().value
      guard let row = rows.first else { throw NotBuilt() }
      current = row.fileHash
    } catch let error as NotBuilt {
      throw error
    } catch {
      let builds = (try? files.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
      if let last = builds.map({ $0.appending(path: name) }).first(where: { files.fileExists(atPath: $0.path()) }) {
        return last
      }
      throw error
    }
    let build = folder.appending(path: current)
    let kept = build.appending(path: name)
    if files.fileExists(atPath: kept.path()) { return kept }
    try files.createDirectory(at: build, withIntermediateDirectories: true)
    try await FileFetch.download(address.appending(queryItems: [URLQueryItem(name: "v", value: current)]), to: kept, progress: progress)
    // The builds before this one are not read again.
    for old in (try? files.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    where old.lastPathComponent != current {
      try? files.removeItem(at: old)
    }
    return kept
  }
}

/// The Quran as a book over the reader, from the reader menu's Book row: the edition fetched to
/// the phone with its progress shown, as the Library fetches a work's PDF (`WorkPDF`), then read
/// in the Library's own sheet (`PDFSheet`), whose Share hands on the file itself.
struct EditionSheet: View {
  let edition: BookEdition
  @Environment(\.dismiss) private var dismiss
  @State private var state: Loadable<URL> = .idle
  @State private var received: Int64 = 0
  @State private var expected: Int64 = 0
  @State private var page = 1

  var body: some View {
    Group {
      if let file = state.value {
        PDFSheet(file: file, title: edition.label, page: $page)
      } else {
        NavigationStack {
          ZStack {
            WSTokens.Color.band.ignoresSafeArea()
            if case .failed = state {
              LoadState(state: state, retry: fetch) { (_: URL) in EmptyView() }
            } else {
              FetchProgress(received: received, expected: expected)
            }
          }
          .navigationTitle(edition.label)
          .navigationBarTitleDisplayMode(.inline)
          .toolbar {
            ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
          }
        }
      }
    }
    .task { if state.value == nil { await fetch() } }
  }

  private func fetch() async {
    state = .loading
    do {
      let file = try await edition.file { done, all in
        received = done
        expected = all
      }
      state = .loaded(file)
    } catch is CancellationError {
    } catch let error as URLError where error.code == .cancelled {
    } catch is BookEdition.NotBuilt {
      state = .failed(String(localized: "This edition is not ready yet."))
    } catch {
      state = .failed(String(localized: "The book could not be fetched just now."))
    }
  }
}
