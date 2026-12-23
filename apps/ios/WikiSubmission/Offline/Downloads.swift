import SwiftUI
import UIKit
import WSTokens

/// A file the Library keeps, fetched to the phone with how much has come of how much, since a
/// video runs to hundreds of megabytes; a fetch cancelled (a sheet closed, a download stopped)
/// lets the transfer go.
enum FileFetch {
  /// A file kept on the phone between visits, as a PDF read in place is and a download is: fetched
  /// once into the caches, where the system may clear it, under the name the site gives it (the
  /// work's title) in a folder of the file's own id, so two works of one title never meet and a
  /// PDF already read is handed on without fetching it again.
  static func cached(_ url: URL, progress: @escaping @MainActor @Sendable (Int64, Int64) -> Void) async throws -> URL {
    let kept = place(url)
    if FileManager.default.fileExists(atPath: kept.path()) { return kept }
    try FileManager.default.createDirectory(at: kept.deletingLastPathComponent(), withIntermediateDirectories: true)
    try await download(url, to: kept, progress: progress)
    return kept
  }

  /// Where a file is kept on the phone: in the caches, in a folder of the file's own id, under the
  /// name the site gives it, or the one its address asks for (`download`, a track's).
  static func place(_ url: URL) -> URL {
    if let name = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "download" })?.value {
      return URL.cachesDirectory.appending(path: "library")
        .appending(path: url.deletingPathExtension().lastPathComponent)
        .appending(path: name)
    }
    return URL.cachesDirectory.appending(path: "library")
      .appending(path: url.deletingLastPathComponent().lastPathComponent)
      .appending(path: url.lastPathComponent)
  }

  /// A file fetched to `destination`, its bytes told as they come (`progress`: received, and the
  /// whole where the server says it, else 0). The bytes come from the transfer itself: the task's
  /// own progress counted in units of its own, a hundred while the length was unknown, which read
  /// as "5 bytes of 100 bytes" for a file of any size. A server silent for half a minute fails it,
  /// so a fetch never hangs without saying so.
  static func download(
    _ url: URL, to destination: URL, progress: @escaping @MainActor @Sendable (Int64, Int64) -> Void
  ) async throws {
    let request = await signed(url)
    let fetcher = Fetcher(destination: destination, progress: progress)
    let queue = OperationQueue()
    queue.maxConcurrentOperationCount = 1
    let configuration = URLSessionConfiguration.default
    configuration.timeoutIntervalForRequest = 30
    let session = URLSession(configuration: configuration, delegate: fetcher, delegateQueue: queue)
    let task = session.downloadTask(with: request)
    try await withTaskCancellationHandler {
      try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
        // Set before the task runs, so the delegate always finds it.
        fetcher.continuation = continuation
        task.resume()
      }
    } onCancel: {
      task.cancel()
    }
  }

  /// The request for a file, carrying the session to the site that keeps it, which reads the work
  /// as whoever asks: staff open a work kept from readers only as themselves. Signed out, or for an
  /// address elsewhere, the request carries nothing.
  static func signed(_ url: URL) async -> URLRequest {
    var request = URLRequest(url: url)
    guard url.host() == AppConfig.siteURL.host(),
          let token = try? await Backend.client.auth.session.accessToken else { return request }
    request.setValue("Bearer \(token)", forHTTPHeaderField: "authorization")
    return request
  }

  static func size(_ bytes: Int64) -> String {
    ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file)
  }
}

/// One fetch's session delegate: the bytes as they are written, a few times a second at most, the
/// file moved into place before the system removes it, and the outcome given once. Its session
/// runs the calls one at a time on a queue of its own, so its state needs no lock.
private final class Fetcher: NSObject, URLSessionDownloadDelegate, @unchecked Sendable {
  let destination: URL
  let progress: @MainActor @Sendable (Int64, Int64) -> Void
  var continuation: CheckedContinuation<Void, Error>?
  private var moved: Result<Void, Error>?
  private var told = Date.distantPast

  init(destination: URL, progress: @escaping @MainActor @Sendable (Int64, Int64) -> Void) {
    self.destination = destination
    self.progress = progress
  }

  func urlSession(
    _ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData _: Int64,
    totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64
  ) {
    let now = Date.now
    let whole = max(0, totalBytesExpectedToWrite)
    guard now.timeIntervalSince(told) >= 0.1 || totalBytesWritten == whole else { return }
    told = now
    let progress = progress
    Task { @MainActor in progress(totalBytesWritten, whole) }
  }

  func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
    if let response = downloadTask.response as? HTTPURLResponse, !(200..<300).contains(response.statusCode) {
      moved = .failure(URLError(.badServerResponse))
      return
    }
    // The system removes its file once this returns, so it is moved here.
    do {
      try? FileManager.default.removeItem(at: destination)
      try FileManager.default.moveItem(at: location, to: destination)
      moved = .success(())
    } catch {
      moved = .failure(error)
    }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    // A session holds its delegate until it is let go.
    session.finishTasksAndInvalidate()
    let outcome: Result<Void, Error> = error.map { .failure($0) } ?? moved ?? .failure(URLError(.unknown))
    continuation?.resume(with: outcome)
    continuation = nil
  }
}

/// Files fetched to be handed on (saved to Files, sent, opened in another app), for any screen
/// that offers one: started by the file's address and fetched by the system in the background
/// (`BackgroundDownloads`), so a fetch carries on while the reader moves about the app and while
/// the app is away, and is found again, with how far it has come, when the app comes back
/// (`restore`). Its progress is told to whatever shows it (`DownloadButton`); once here it is
/// offered in the system's share sheet over whatever screen is up, or, where the app was away as
/// it finished, kept for the button's Share. A file already on the phone (a PDF read in place) is
/// offered at once.
@MainActor @Observable
final class Downloads {
  static let shared = Downloads()

  enum State: Equatable {
    /// Bytes received, and the whole (0 where the server has not said).
    case running(received: Int64, expected: Int64)
    case done(URL)
    case failed
  }

  private(set) var states: [URL: State] = [:]
  /// Each fetch under way, so a stopped one's ending is told apart from the one begun after it.
  @ObservationIgnored private var tasks: [URL: URLSessionTask] = [:]
  /// Each fetch begun whose request is still being signed, so no task holds its place yet: while
  /// one is, the session's word of an earlier task (one just stopped) is not about it.
  @ObservationIgnored private var signing: [URL: UUID] = [:]
  /// What the system hands over when it wakes the app for the session's events, called once they
  /// have all been told.
  @ObservationIgnored var finishedEvents: (() -> Void)?

  /// What a press does: stops a fetch under way, offers a file already here again, else fetches.
  func press(_ url: URL) {
    switch states[url] {
    case .running: cancel(url)
    case .done(let file) where FileManager.default.fileExists(atPath: file.path()): Self.share(file)
    default: start(url)
    }
  }

  func start(_ url: URL) {
    tasks[url]?.cancel()
    tasks[url] = nil
    signing[url] = nil
    let kept = FileFetch.place(url)
    if FileManager.default.fileExists(atPath: kept.path()) {
      states[url] = .done(kept)
      Self.share(kept)
      return
    }
    states[url] = .running(received: 0, expected: 0)
    let attempt = UUID()
    signing[url] = attempt
    Task {
      let request = await FileFetch.signed(url)
      // Stopped, or begun again, while the request was signed.
      guard signing[url] == attempt else { return }
      signing[url] = nil
      let task = BackgroundDownloads.session.downloadTask(with: request)
      tasks[url] = task
      task.resume()
    }
  }

  func cancel(_ url: URL) {
    tasks[url]?.cancel()
    tasks[url] = nil
    signing[url] = nil
    states[url] = nil
  }

  /// Whether the session's word of a task is about the fetch under way: its own task, or any
  /// where none is known (one the system carried on before `restore` found it), and never while a
  /// new fetch's request is still being signed.
  private func current(_ url: URL, task: Int) -> Bool {
    signing[url] == nil && (tasks[url]?.taskIdentifier ?? task) == task
  }

  /// The fetches the system carried on while the app was away, found again as the app starts, each
  /// with how far it has come.
  func restore() async {
    for task in await BackgroundDownloads.session.allTasks {
      guard let url = task.originalRequest?.url, task.state == .running || task.state == .suspended else { continue }
      tasks[url] = task
      states[url] = .running(received: task.countOfBytesReceived, expected: max(0, task.countOfBytesExpectedToReceive))
    }
  }

  /// How much of a fetch has come, from the session; a stopped fetch's word is let go.
  func progressed(_ url: URL, task: Int, received: Int64, expected: Int64) {
    guard current(url, task: task), case .running = states[url] else { return }
    states[url] = .running(received: received, expected: expected)
  }

  /// A fetch's end, from the session: the file offered where the app is in front, else kept for
  /// the button's Share; a stopped fetch clears; anything else is Try again.
  func ended(_ url: URL, task: Int, outcome: Result<URL, Error>) {
    guard current(url, task: task) else { return }
    tasks[url] = nil
    switch outcome {
    case .success(let file):
      states[url] = .done(file)
      if UIApplication.shared.applicationState == .active { Self.share(file) }
    case .failure(let error):
      let stopped = (error as? URLError)?.code == .cancelled
      states[url] = stopped ? nil : .failed
    }
  }

  /// The system's share sheet over whatever is on screen, the sheet atop any other: a download
  /// finishes wherever the reader has gone since starting it.
  static func share(_ file: URL) {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    guard let scene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first,
          var top = scene.keyWindow?.rootViewController else { return }
    while let next = top.presentedViewController, !next.isBeingDismissed { top = next }
    let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
    // On an iPad the sheet floats from the middle of the screen, as no button is at hand.
    if let popover = sheet.popoverPresentationController {
      popover.sourceView = top.view
      popover.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.midY, width: 0, height: 0)
      popover.permittedArrowDirections = []
    }
    top.present(sheet, animated: true)
  }
}

/// The one session the system runs the downloads in, apart from the app: it goes on while the app
/// is away and wakes it when they end (`AppDelegate`). Made once, on first use, under the same
/// name each launch, so a launch finds the fetches the last one began.
enum BackgroundDownloads {
  static let identifier = "org.wikisubmission.downloads"
  static let delegate = BackgroundFetcher()
  static let session: URLSession = {
    let configuration = URLSessionConfiguration.background(withIdentifier: identifier)
    configuration.isDiscretionary = false
    configuration.sessionSendsLaunchEvents = true
    configuration.timeoutIntervalForRequest = 60
    let queue = OperationQueue()
    queue.maxConcurrentOperationCount = 1
    return URLSession(configuration: configuration, delegate: delegate, delegateQueue: queue)
  }()
}

/// The background session's delegate: the bytes as they are written, a few times a second at most
/// for each fetch, the file moved into place before the system removes it, and each fetch's end,
/// all told to `Downloads`. The session calls it one call at a time on its own queue, so its state
/// needs no lock.
final class BackgroundFetcher: NSObject, URLSessionDownloadDelegate, @unchecked Sendable {
  private var told: [Int: Date] = [:]
  private var moved: [Int: Result<URL, Error>] = [:]

  func urlSession(
    _ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData _: Int64,
    totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64
  ) {
    guard let url = downloadTask.originalRequest?.url else { return }
    let id = downloadTask.taskIdentifier
    let now = Date.now
    let whole = max(0, totalBytesExpectedToWrite)
    guard now.timeIntervalSince(told[id] ?? .distantPast) >= 0.1 || totalBytesWritten == whole else { return }
    told[id] = now
    Task { @MainActor in Downloads.shared.progressed(url, task: id, received: totalBytesWritten, expected: whole) }
  }

  func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
    let id = downloadTask.taskIdentifier
    guard let url = downloadTask.originalRequest?.url else { return }
    if let response = downloadTask.response as? HTTPURLResponse, !(200..<300).contains(response.statusCode) {
      moved[id] = .failure(URLError(.badServerResponse))
      return
    }
    // The system removes its file once this returns, so it is moved here.
    let kept = FileFetch.place(url)
    do {
      try FileManager.default.createDirectory(at: kept.deletingLastPathComponent(), withIntermediateDirectories: true)
      try? FileManager.default.removeItem(at: kept)
      try FileManager.default.moveItem(at: location, to: kept)
      moved[id] = .success(kept)
    } catch {
      moved[id] = .failure(error)
    }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    let id = task.taskIdentifier
    let outcome: Result<URL, Error> = error.map { .failure($0) } ?? moved[id] ?? .failure(URLError(.unknown))
    moved[id] = nil
    told[id] = nil
    guard let url = task.originalRequest?.url else { return }
    Task { @MainActor in Downloads.shared.ended(url, task: id, outcome: outcome) }
  }

  /// Every event the system kept while the app was away has been told: the system may take its
  /// picture of the app again.
  func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {
    Task { @MainActor in
      Downloads.shared.finishedEvents?()
      Downloads.shared.finishedEvents = nil
    }
  }
}

/// A file's Download as a glass button that tells its own fetch, in place rather than in a sheet
/// over the page: the arrow at rest; while it comes, a ring filling with how much has come and
/// the share of it (or the bytes, where the server does not say the whole), a press stopping it;
/// once here, Share, which offers it again; where it failed, Try again.
struct DownloadButton: View {
  let url: URL
  let title: LocalizedStringKey
  var size: ButtonSize = .regular
  private let downloads = Downloads.shared

  var body: some View {
    let state = downloads.states[url]
    Button { downloads.press(url) } label: { label(state) }
      .glassAction(size: size)
      .accessibilityHint(hint(state))
  }

  @ViewBuilder
  private func label(_ state: Downloads.State?) -> some View {
    switch state {
    case .running(let received, let expected):
      let share = expected > 0 ? min(1, Double(received) / Double(expected)) : nil
      HStack(spacing: WSTokens.Space.xs) {
        ProgressRing(fraction: share)
        if let share {
          // The share formatted whole, never a "%" in the key, which a format would read as its own.
          Text("Downloading \(share.formatted(.percent.precision(.fractionLength(0))))").monospacedDigit()
        } else if received > 0 {
          Text("Downloading \(FileFetch.size(received))").monospacedDigit()
        } else {
          Text("Downloading")
        }
      }
    case .done:
      Label("Share", systemImage: "square.and.arrow.up")
    case .failed:
      Label("Try again", systemImage: "arrow.clockwise")
    case nil:
      Label(title, systemImage: "arrow.down.circle")
    }
  }

  private func hint(_ state: Downloads.State?) -> Text {
    switch state {
    case .running: Text("Stops the download")
    case .done: Text("Shares the file, or saves it to Files")
    case .failed: Text("The file could not be fetched. Tries again")
    case nil: Text("Fetches the file, then offers to share or save it")
    }
  }
}

/// How much of a fetch has come, as a ring filling in the accent; the system's spinner where the
/// whole is not known.
private struct ProgressRing: View {
  let fraction: Double?

  var body: some View {
    Group {
      if let fraction {
        ZStack {
          Circle().stroke(WSTokens.Color.hairline2, lineWidth: WSTokens.hairline * 2)
          Circle()
            .trim(from: 0, to: max(0.02, fraction))
            .stroke(WSTokens.Color.accent, style: StrokeStyle(lineWidth: WSTokens.hairline * 2, lineCap: .round))
            .rotationEffect(.degrees(-90))
            .animation(.linear(duration: 0.2), value: fraction)
        }
      } else {
        ProgressView().controlSize(.mini)
      }
    }
    .frame(width: WSTokens.Icon.sm, height: WSTokens.Icon.sm)
    .accessibilityHidden(true)
  }
}
