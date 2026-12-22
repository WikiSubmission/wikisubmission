import Foundation

/// Writes kept in order. The writes on one queue (a bookmark) go one after another, each after the
/// one before it has finished, so a removal can never reach the account before the add it undoes.
/// A write settles only when it went through and is still the newest under its mark (a bookmark's
/// add, edit or removal): a first edit that lands after a second was made leaves the second's
/// pending mark for the second to settle, or for the next sync to send again if it fails.
@MainActor
final class SerialWrites<Queue: Hashable, Mark: Hashable> {
  private(set) var revisions: [Mark: Int] = [:]
  private var tails: [Queue: Task<Void, Never>] = [:]

  private var generation = 0

  func cancelAll() {
    generation += 1
    for task in tails.values { task.cancel() }
    tails.removeAll()
    revisions.removeAll()
  }

  /// Runs `send` after the queue's earlier writes, then `settle` if it went through and no newer
  /// write under `mark` was made meanwhile. A new change makes a new revision; a retry of one
  /// already pending (`newRevision: false`, as a sync sends it) stands for the newest.
  @discardableResult
  func run(
    on queue: Queue, mark: Mark, newRevision: Bool = true,
    _ send: @escaping @MainActor () async -> Bool,
    settle: @escaping @MainActor () -> Void
  ) -> Task<Void, Never> {
    let revision = newRevision ? (revisions[mark] ?? 0) + 1 : (revisions[mark] ?? 0)
    revisions[mark] = revision
    let generation = self.generation
    let before = tails[queue]
    let task = Task { @MainActor in
      await before?.value
      guard !Task.isCancelled, self.generation == generation else { return }
      if await send(), !Task.isCancelled, self.generation == generation, self.revisions[mark] == revision { settle() }
    }
    tails[queue] = task
    return task
  }
}
