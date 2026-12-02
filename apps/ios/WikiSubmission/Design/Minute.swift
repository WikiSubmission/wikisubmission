import SwiftUI

extension View {
  /// Runs `action` with the time as the view appears and again at each minute's turn while it
  /// stands, for a screen that changes with the minute but holds a scroll view or a tab bar: a
  /// `TimelineView(.everyMinute)` wrapped around a scroll view left SwiftUI's layout busy without
  /// end and froze Practices, where a state written each minute never did.
  @MainActor func onMinute(_ action: @escaping @MainActor (Date) -> Void) -> some View {
    task {
      action(.now)
      while !Task.isCancelled {
        let turn = ((Date.now.timeIntervalSinceReferenceDate / 60).rounded(.down) + 1) * 60
        do {
          try await Task.sleep(for: .seconds(turn - Date.now.timeIntervalSinceReferenceDate))
        } catch { return }
        action(.now)
      }
    }
  }
}
