import Foundation
import Observation
import Supabase

/// What a question draws on (`docs/Features/search.md`): Everything, or one of the Library's
/// sections, read from the shelves without a parent, so a section added on the dashboard is a
/// scope at once. Read once a session.
struct Scope: Hashable, Identifiable {
  let id: String
  let label: String
  let note: String

  static let everything = Scope(id: "everything", label: "Everything", note: "Every section at once")
}

@MainActor @Observable
final class Scopes {
  static let shared = Scopes()
  private(set) var all: [Scope] = [.everything]

  private struct Shelf: Decodable, Sendable {
    let slug: String
    let title: String
    let description: String?
  }

  func load() async {
    guard all.count == 1 else { return }
    let shelves: [Shelf] = (try? await ContentDatabase.read("library") {
      try await $0.decode(Shelf.self, table: "library_shelves",
        "select slug, title, description, position from library_shelves where parent_id is null order by position, title limit 50")
    } network: {
      try await Backend.client.from("library_shelves")
        .select("slug, title, description, position")
        .is("parent_id", value: nil)
        .order("position").order("title").limit(50)
        .execute().value
    }) ?? []
    all = [.everything] + shelves.map { Scope(id: $0.slug, label: $0.title, note: $0.description ?? "") }
  }

  func scope(_ id: String) -> Scope { all.first { $0.id == id } ?? .everything }

  /// Where a kept search ran, as History says it: a scope's label, and Communities for the
  /// communities' own search, which the site keeps under a scope of its own (`communities`) that
  /// is none of these and so read as Everything.
  func label(kept id: String) -> String {
    id == "communities" ? String(localized: "Communities") : scope(id).label
  }
}
