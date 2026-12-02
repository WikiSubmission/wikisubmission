import SwiftUI
import UIKit

/// A picture read over the network, called as `AsyncImage` is, that also shows with no connection
/// (docs/Features/offline.md). `AsyncImage` asks the server whether its cached copy still stands
/// once the copy's hour is up, so a picture seen yesterday was blank today in Airplane Mode; here
/// the copy the phone holds (`URLCache.shared`) answers when the network cannot, and at once while
/// the phone knows it has no connection. A picture decoded once is kept while memory allows, so
/// a shelf scrolled back to shows it without a fetch or a fade.
struct RemoteImage<Content: View>: View {
  private let url: URL?
  private let transaction: Transaction
  private let content: (AsyncImagePhase) -> Content
  @State private var phase: AsyncImagePhase
  /// The address `phase` shows, so a view given another address drops the old picture.
  @State private var shown: URL?

  init(
    url: URL?, transaction: Transaction = Transaction(),
    @ViewBuilder content: @escaping (AsyncImagePhase) -> Content
  ) {
    self.url = url
    self.transaction = transaction
    self.content = content
    let held = url.flatMap(RemoteImages.held)
    _phase = State(initialValue: held.map { .success(Image(uiImage: $0)) } ?? .empty)
    _shown = State(initialValue: held == nil ? nil : url)
  }

  var body: some View {
    content(phase).task(id: url) { await load() }
  }

  private func load() async {
    guard let url else {
      phase = .empty
      shown = nil
      return
    }
    if shown == url, case .success = phase { return }
    if let held = RemoteImages.held(url) {
      phase = .success(Image(uiImage: held))
      shown = url
      return
    }
    if shown != url { phase = .empty }
    shown = url
    do {
      let image = try await RemoteImages.fetch(url)
      guard !Task.isCancelled else { return }
      withTransaction(transaction) { phase = .success(Image(uiImage: image)) }
    } catch {
      guard !Task.isCancelled else { return }
      shown = nil
      withTransaction(transaction) { phase = .failure(error) }
    }
  }
}

enum RemoteImages {
  /// Decoded pictures by address. `NSCache` is safe from any thread and lets go under pressure.
  nonisolated(unsafe) private static let decoded: NSCache<NSURL, UIImage> = {
    let cache = NSCache<NSURL, UIImage>()
    cache.countLimit = 300
    return cache
  }()

  static func held(_ url: URL) -> UIImage? {
    decoded.object(forKey: url as NSURL)
  }

  /// The picture at `url`, decoded off the main thread: from the network as the server's caching
  /// allows, and from the phone's copy, however old, when the network fails or there is none.
  static func fetch(_ url: URL) async throws -> UIImage {
    let data: Data
    if await !Connection.isOnline, let kept = try? await bytes(url, .returnCacheDataDontLoad) {
      data = kept
    } else {
      do {
        data = try await bytes(url, .useProtocolCachePolicy)
      } catch {
        if error is CancellationError || (error as? URLError)?.code == .cancelled { throw error }
        data = try await bytes(url, .returnCacheDataDontLoad)
      }
    }
    guard let image = UIImage(data: data) else { throw URLError(.cannotDecodeContentData) }
    let ready = await image.byPreparingForDisplay() ?? image
    decoded.setObject(ready, forKey: url as NSURL)
    return ready
  }

  private static func bytes(_ url: URL, _ policy: URLRequest.CachePolicy) async throws -> Data {
    let (data, response) = try await URLSession.shared.data(for: URLRequest(url: url, cachePolicy: policy))
    if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
      throw URLError(.badServerResponse)
    }
    return data
  }
}
