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
    #expect(Kept.file("overview-sura-2").deletingLastPathComponent() == Kept.folder)
    let odd = Kept.file("root-../x y")
    #expect(odd.deletingLastPathComponent() == Kept.folder)
    #expect(!odd.lastPathComponent.contains("/") && !odd.lastPathComponent.contains(" "))
    #expect(Kept.file("library-topic-prayer", account: true).deletingLastPathComponent() != Kept.folder)
  }
}
