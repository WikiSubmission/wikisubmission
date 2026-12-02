import Foundation
import Testing
@testable import WikiSubmission

/// A bookmark's writes in order, each settling only while it is the newest of its kind, under
/// responses that arrive late or fail (`SerialWrites`, `Bookmarks`).
@MainActor
struct SerialWritesTests {
  private func pause(_ ms: UInt64) async { try? await Task.sleep(nanoseconds: ms * 1_000_000) }

  /// An add answered late, then a removal: the account ends without the bookmark.
  @Test func aRemovalNeverOvertakesTheAddItUndoes() async {
    let writes = SerialWrites<String, String>()
    var account: Set<String> = []
    let add = writes.run(on: "2:255", mark: "add") {
      await self.pause(50)
      account.insert("2:255")
      return true
    } settle: {}
    let remove = writes.run(on: "2:255", mark: "remove") {
      account.remove("2:255")
      return true
    } settle: {}
    await add.value
    await remove.value
    #expect(account.isEmpty)
  }

  /// A first edit lands after a second was made, and the second fails: the edit stays pending.
  @Test func anOlderEditDoesNotSettleANewerOne() async {
    let writes = SerialWrites<String, String>()
    var pending = true
    let first = writes.run(on: "2:255", mark: "edit") {
      await self.pause(30)
      return true
    } settle: { pending = false }
    let second = writes.run(on: "2:255", mark: "edit") { false } settle: { pending = false }
    await first.value
    await second.value
    #expect(pending)
  }

  /// Both edits go through, in the order made, and the newest settles.
  @Test func editsLandInOrderAndSettle() async {
    let writes = SerialWrites<String, String>()
    var pending = true
    var order: [Int] = []
    let first = writes.run(on: "2:255", mark: "edit") {
      await self.pause(30)
      order.append(1)
      return true
    } settle: { pending = false }
    let second = writes.run(on: "2:255", mark: "edit") {
      order.append(2)
      return true
    } settle: { pending = false }
    await first.value
    await second.value
    #expect(order == [1, 2])
    #expect(!pending)
  }

  /// A sync's retry of a failed change makes no new revision, so it settles.
  @Test func aRetrySettlesWhatFailed() async {
    let writes = SerialWrites<String, String>()
    var pending = true
    writes.run(on: "2:255", mark: "edit") { false } settle: { pending = false }
    let retry = writes.run(on: "2:255", mark: "edit", newRevision: false) { true } settle: { pending = false }
    await retry.value
    #expect(!pending)
  }

  /// One bookmark's slow write does not hold up another's.
  @Test func otherBookmarksDoNotWait() async {
    let writes = SerialWrites<String, String>()
    var order: [String] = []
    let slow = writes.run(on: "2:255", mark: "add") {
      await self.pause(50)
      order.append("2:255")
      return true
    } settle: {}
    let fast = writes.run(on: "1:1", mark: "add") {
      order.append("1:1")
      return true
    } settle: {}
    await slow.value
    await fast.value
    #expect(order == ["1:1", "2:255"])
  }
}
