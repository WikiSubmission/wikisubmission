import Foundation
import Testing
@testable import WikiSubmission

struct AIConsentTests {
  @Test func permissionRequiresAnExplicitCurrentChoice() throws {
    let name = "AIConsentTests.\(UUID().uuidString)"
    let defaults = try #require(UserDefaults(suiteName: name))
    defer { defaults.removePersistentDomain(forName: name) }

    for choice in ["", "declined", "true", "accepted"] {
      defaults.set(choice, forKey: AIConsent.key)
      #expect(!AIConsent.allowed(in: defaults))
      #expect(throws: CancellationError.self) {
        try AIConsent.requirePermission(in: defaults)
      }
    }
    defaults.set("allowed", forKey: AIConsent.key)
    #expect(AIConsent.allowed(in: defaults))
    try AIConsent.requirePermission(in: defaults)

    Preferences.reset(defaults)
    #expect(!AIConsent.allowed(in: defaults))
    #expect(throws: CancellationError.self) {
      try AIConsent.requirePermission(in: defaults)
    }
  }
}
