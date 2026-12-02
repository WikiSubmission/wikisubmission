import Foundation
import Supabase

/// A suggested change: anyone signed in says what should change about a thing the app shows,
/// without taking on its upkeep, and whoever keeps it makes the change (`submit_suggestion`). One
/// sheet for every kind (`SuggestionSheet`), its words from the kind's case, as the site's
/// `SUGGESTION_CASES` has them; a new kind is a case here, there and in the database.
enum ChangeSuggestion {
  enum Kind: String {
    case community

    /// The sheet's title, and the button that opens it.
    var action: String {
      switch self {
      case .community: String(localized: "Suggest a change")
      }
    }

    /// The line beneath the field, naming the thing as a reader knows it.
    func note(_ what: String) -> String {
      switch self {
      case .community: String(localized: "What should change about \(what)? Whoever keeps it will make the change.")
      }
    }

    var placeholder: String {
      switch self {
      case .community: String(localized: "What to change")
      }
    }
  }

  /// Sends a suggested change to `subject` (a community's id) for whoever keeps it. Throws
  /// `ContributeRefused` in the app's words.
  static func submit(_ kind: Kind, subject: String, body: String) async throws {
    do {
      let _: UUID = try await Backend.client.rpc("submit_suggestion", params: [
        "p_kind": kind.rawValue, "p_subject": subject,
        "p_body": String(body.trimmingCharacters(in: .whitespacesAndNewlines).prefix(2000)),
      ]).execute().value
    } catch {
      let words: String? = switch (error as? PostgrestError)?.message {
      case "sign in to suggest a change": String(localized: "Sign in to suggest a change.")
      case "say what to change": String(localized: "Say what to change.")
      case "too many open suggestions": String(localized: "Five suggestions are open. Wait for an answer first.")
      case "no such thing to change": String(localized: "This is not shown any more.")
      default: nil
      }
      throw ContributeRefused(message: words ?? String(localized: "Not sent."))
    }
  }
}
