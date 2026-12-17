import Foundation
import Testing
@testable import WikiSubmission

/// What counts as the connection's failure, and where a kept answer is filed.
struct ConnectionTests {
  @Test func theConnectionsFailuresAreTold() {
    #expect(URLError(.notConnectedToInternet).isConnection)
    #expect(URLError(.timedOut).isConnection)
    #expect(URLError(.networkConnectionLost).isConnection)
    #expect(!URLError(.badServerResponse).isConnection)
    #expect(!CancellationError().isConnection)
  }

  /// A failure of the connection is said in the app's words, any other in the system's.
  @Test func aConnectionFailureHasItsOwnWords() {
    let other = URLError(.badServerResponse)
    #expect(URLError(.notConnectedToInternet).loadMessage != URLError(.notConnectedToInternet).localizedDescription)
    #expect(other.loadMessage == other.localizedDescription)
  }

  /// A name carries what was asked for, so it is escaped into one file's name; an account's
  /// copy is filed apart from a guest's.
  @Test func aKeptNameIsOneFile() {
    #expect(Kept.file("music-tracks").lastPathComponent == "music-tracks.json")
    // By path: a folder's address may or may not end in a slash, which a URL's equality counts.
    let folder = Kept.folder.path
    #expect(Kept.file("overview-sura-2").deletingLastPathComponent().path == folder)
    let odd = Kept.file("root-../x y")
    #expect(odd.deletingLastPathComponent().path == folder)
    #expect(!odd.lastPathComponent.contains("/") && !odd.lastPathComponent.contains(" "))
    #expect(Kept.file("library-topic-prayer", account: true).deletingLastPathComponent().path != folder)
  }

  /// A private copy is filed under its account, and an answer that lands after the account
  /// changed is refused rather than kept for, or shown to, the next one.
  @Test func aPrivateCopyFollowsItsAccount() throws {
    let first = UUID()
    let second = UUID()
    Kept.own(first)
    let reader = Kept.owner
    #expect(Kept.file("library-topic-prayer", account: true).deletingLastPathComponent().lastPathComponent
      == first.uuidString.lowercased())
    // The same account again, as a refreshed token reports it, changes nothing.
    Kept.own(first)
    #expect(Kept.owner == reader)
    Kept.own(second)
    #expect(throws: Kept.OwnerChanged.self) {
      try Kept.keep([Int].self, Data("[1]".utf8), "kept-owner-check", account: true, for: reader)
    }
    #expect(Kept.held([Int].self, "kept-owner-check", account: true) == nil)
    // Signed out, a private answer is given back and kept nowhere.
    Kept.own(nil)
    #expect(try Kept.keep([Int].self, Data("[2]".utf8), "kept-owner-check", account: true) == [2])
    #expect(Kept.held([Int].self, "kept-owner-check", account: true) == nil)
  }
}
