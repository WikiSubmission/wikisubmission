import Foundation
import Network
import Observation

/// Whether the phone has a connection, known before a read fails (docs/Features/offline.md): the
/// system's path, watched from launch. A read that has a copy on the phone answers from it at once
/// while there is none, a screen that failed reads again by itself when one returns, and what
/// waited for the account (bookmarks, favorites, history, the packs) goes then rather than at the
/// next launch. The path says a network is there, never that the site answers, so a read still
/// handles its own failure.
@MainActor @Observable
final class Connection {
  static let shared = Connection()

  /// Posted on the main actor when a connection returns, or when a costly one (cellular, Low Data
  /// Mode) gives way to one that is not, which is when a pack put off for its size can come.
  nonisolated static let returned = Notification.Name("ws.connection.returned")

  /// True until the system says otherwise, so nothing is held back before the first answer.
  private(set) var online = true
  /// Cellular, a personal hotspot or Low Data Mode.
  private(set) var costly = false

  @ObservationIgnored private var monitor: NWPathMonitor?

  /// Starts watching; once, at launch.
  func start() {
    guard monitor == nil else { return }
    let monitor = NWPathMonitor()
    self.monitor = monitor
    monitor.pathUpdateHandler = { path in
      let online = path.status == .satisfied
      let costly = path.isExpensive || path.isConstrained
      Task { @MainActor in Connection.shared.take(online: online, costly: costly) }
    }
    monitor.start(queue: DispatchQueue(label: "ws.connection", qos: .utility))
  }

  private func take(online: Bool, costly: Bool) {
    let better = online && (!self.online || (self.costly && !costly))
    if self.online != online { self.online = online }
    if self.costly != costly { self.costly = costly }
    if better { NotificationCenter.default.post(name: Self.returned, object: nil) }
  }

  /// The same answer for a read made off the main actor.
  nonisolated static var isOnline: Bool {
    get async { await MainActor.run { shared.online } }
  }
}

extension Error {
  /// Whether the read failed for the connection rather than for what was asked.
  var isConnection: Bool {
    let error = self as NSError
    guard error.domain == NSURLErrorDomain else { return false }
    return [
      NSURLErrorNotConnectedToInternet, NSURLErrorNetworkConnectionLost, NSURLErrorTimedOut,
      NSURLErrorCannotFindHost, NSURLErrorCannotConnectToHost, NSURLErrorDNSLookupFailed,
      NSURLErrorDataNotAllowed, NSURLErrorInternationalRoamingOff,
    ].contains(error.code)
  }

  /// What a screen says of a read that failed: the connection in the app's own words, since the
  /// screen reads again by itself when it returns (`LoadState`), else the system's account of it.
  var loadMessage: String {
    isConnection ? String(localized: "No connection. This will load once you are connected.") : localizedDescription
  }
}
