import Foundation
import Supabase

/// Why the site did not save an edit, in the dashboard's words, or why the database refused an
/// ask, a withdrawal or a leave, in the app's.
struct ContributeRefused: LocalizedError {
  let message: String
  var errorDescription: String? { message }
}

/// Permissions and the edits it allows. The edits are made through the site's `/api/contribute`,
/// which runs the dashboard's own action by its name: the checks of a field, the address Google
/// resolves and the site's refresh are the dashboard's, so the app holds none of them. Reads stay
/// with `Backend.client`, which a keeper's session reads drafts through. Access itself (asking,
/// withdrawing, leaving and what the person holds now) is the database's functions, called
/// directly, so any signed-in member may ask to edit one community.
enum Contribute {
  /// What the site answers: nothing for a save, the id of a new record, or a value read.
  struct Reply: Decodable {
    let id: String?
    let error: String?
    let value: AnyJSON?
  }

  private struct Call: Encodable {
    let action: String
    let args: [AnyJSON]
  }

  /// Runs one of the dashboard's actions with its arguments in the action's own order. Throws
  /// `ContributeRefused` with the site's words where it refuses, and the connection's own error
  /// where the site was not reached.
  @discardableResult
  static func call(_ action: String, _ args: AnyJSON...) async throws -> Reply {
    let token = try await Backend.client.auth.session.accessToken
    var request = URLRequest(url: AppConfig.siteURL.appending(path: "api/contribute"))
    request.httpMethod = "POST"
    request.setValue("Bearer \(token)", forHTTPHeaderField: "authorization")
    request.setValue("application/json", forHTTPHeaderField: "content-type")
    request.timeoutInterval = 30
    request.httpBody = try JSONEncoder().encode(Call(action: action, args: args))
    let (data, response) = try await URLSession.shared.data(for: request)
    let reply = try? JSONDecoder().decode(Reply.self, from: data)
    let status = (response as? HTTPURLResponse)?.statusCode
    guard status == 200, let reply else {
      // No answer of the route's own with a 404 is a site that does not have the route: a build
      // ahead of the site's deploy. Said apart, since "Not saved." reads as a refused value.
      if reply == nil, status == 404 {
        throw ContributeRefused(message: String(localized: "The site cannot take edits from the app yet."))
      }
      throw ContributeRefused(message: reply?.error ?? String(localized: "Not saved."))
    }
    return reply
  }

  /// The scopes whose grant covers `scope`, as the database's `contribution_within` reads them:
  /// the whole concern (''), the scope itself, and for one community (`community:<id>`) the area
  /// it is listed under, written bare.
  static func within(_ concern: String, scope: String, area: String? = nil) -> Set<String> {
    var scopes: Set<String> = ["", scope]
    if scope.hasPrefix("community:"), let area, !area.isEmpty { scopes.insert(area) }
    return scopes
  }

  /// Whether the signed-in person may edit a concern, or a scope of it (an area, or one community
  /// with the `area` it is listed under), as the database's `can_contribute` decides at the write:
  /// a developer and above always, anyone with a grant that covers it. Members hold grants too
  /// (one community), so the role alone decides nothing below developer. This only decides what
  /// the app offers; a failed read offers nothing.
  static func may(_ concern: String, scope: String = "", area: String? = nil, as profile: Profile?, id: UUID?) async -> Bool {
    guard let profile, id != nil else { return false }
    if profile.role >= .developer { return true }
    guard let grants = try? await access() else { return false }
    return covered(grants, concern, scope: scope, area: area)
  }

  private static func covered(_ grants: [Grant], _ concern: String, scope: String, area: String?) -> Bool {
    let covering = within(concern, scope: scope, area: area)
    return grants.contains { $0.concern == concern && covering.contains($0.scope) }
  }

  /// Where the signed-in person stands with a concern, or a scope of it: signed out; may edit it;
  /// has asked and waits for a developer, with the request's id so it can be withdrawn; or may ask.
  enum Standing: Equatable { case outside, may, asked(UUID), ask }

  /// Where the person stands, read for anyone signed in: a member may ask for one community, a
  /// contributor for anything. A request open for a scope that covers this one (a contributor's
  /// area, or the whole concern) counts as asked, the request for the scope itself first. Nil
  /// where it could not be read, or the profile has not arrived yet, so the caller offers
  /// nothing rather than the wrong thing.
  static func standing(_ concern: String, scope: String, area: String? = nil, as profile: Profile?, id: UUID?) async -> Standing? {
    guard id != nil else { return .outside }
    guard let profile else { return nil }
    if profile.role >= .developer { return .may }
    do {
      async let grants = access()
      async let requests = requests()
      if covered(try await grants, concern, scope: scope, area: area) { return .may }
      let covering = within(concern, scope: scope, area: area)
      let open = try await requests.filter { $0.isOpen && $0.concern == concern && covering.contains($0.scope) }
      if let found = open.first(where: { $0.scope == scope }) ?? open.first { return .asked(found.id) }
      return .ask
    } catch {
      return nil
    }
  }

  /// Asks to edit a concern, or a scope of it, with a note for whoever decides
  /// (`request_contribution`); asking again while one is open rewrites its note. Throws
  /// `ContributeRefused` in the app's words.
  @discardableResult
  static func ask(_ concern: String, scope: String = "", note: String) async throws -> UUID {
    do {
      return try await Backend.client.rpc("request_contribution", params: [
        "p_concern": concern, "p_scope": scope, "p_note": note,
      ]).execute().value
    } catch {
      throw refusal(error, otherwise: String(localized: "Not requested."))
    }
  }

  /// Takes back one's own open request (`withdraw_contribution_request`).
  static func withdraw(_ id: UUID) async throws {
    do {
      try await Backend.client.rpc("withdraw_contribution_request", params: ["p_id": id.uuidString.lowercased()]).execute()
    } catch {
      throw refusal(error, otherwise: String(localized: "Try again."))
    }
  }

  /// Gives up a grant of one's own (`leave_contribution`).
  static func leave(concern: String, scope: String) async throws {
    do {
      try await Backend.client.rpc("leave_contribution", params: ["p_concern": concern, "p_scope": scope]).execute()
    } catch {
      throw refusal(error, otherwise: String(localized: "Try again."))
    }
  }

  /// The database's refusal in the app's words, by its message; `otherwise` where it said
  /// something else or was not reached.
  static func refusal(_ error: Error, otherwise: String) -> ContributeRefused {
    let words: String? = switch (error as? PostgrestError)?.message {
    case "sign in to ask": String(localized: "Sign in to ask.")
    case "you may already edit this": String(localized: "You can already edit this.")
    case "not open to members": String(localized: "Only a contributor can ask for this.")
    case "too many open requests": String(localized: "Three requests are open. Wait for an answer first.")
    case "no such scope for this concern": String(localized: "There is no such community.")
    case "no open request": String(localized: "This request is no longer open.")
    case "no such grant": String(localized: "You no longer edit this.")
    default: nil
    }
    return ContributeRefused(message: words ?? otherwise)
  }

  /// A grant the person holds (`contribution_access`): what it covers, by the title the database
  /// gives it ("Tucson", "Communities, Australia"), the community's id for one community.
  struct Grant: Decodable, Identifiable, Hashable, Sendable {
    let concern: String
    let scope: String
    let title: String
    let community: String?
    let grantedBy: String?
    let createdAt: Date
    var id: String { "\(concern) \(scope)" }

    enum CodingKeys: String, CodingKey {
      case concern, scope, title, community
      case grantedBy = "granted_by"
      case createdAt = "created_at"
    }
  }

  /// A request the person made (`contribution_request_list`), open ones first.
  struct Request: Decodable, Identifiable, Hashable, Sendable {
    let id: UUID
    let concern: String
    let scope: String
    let title: String
    let community: String?
    let note: String
    /// The decider's note to the person who asked.
    let answer: String
    /// pending, approved, declined, withdrawn or closed.
    let status: String
    let createdAt: Date
    let decidedAt: Date?
    let decidedBy: String?
    var isOpen: Bool { status == "pending" }

    enum CodingKeys: String, CodingKey {
      case id, concern, scope, title, community, note, answer, status
      case createdAt = "created_at"
      case decidedAt = "decided_at"
      case decidedBy = "decided_by"
    }
  }

  /// What the signed-in person may edit beyond their role.
  static func access() async throws -> [Grant] {
    try await Backend.client.rpc("contribution_access").execute().value
  }

  /// The person's open requests, with at most `decided` of those already answered after them.
  static func requests(decided: Int = 1) async throws -> [Request] {
    try await Backend.client.rpc("contribution_request_list", params: ["p_limit": decided]).execute().value
  }

  /// Up to three names whole; more than that, the first two and how many more (`shown` on the site).
  private static func shown(_ names: [String]) -> String {
    names.count <= 3 ? names.joined(separator: ", ") : "\(names.prefix(2).joined(separator: ", ")) +\(names.count - 2)"
  }

  /// What a set of titles is about, a concern once however many of its scopes: "Communities,
  /// Turkey" is Communities.
  private static func concerns(_ titles: [String]) -> [String] {
    if titles.count == 1 { return titles }
    var seen = Set<String>()
    return titles.compactMap { title in
      let concern = title.components(separatedBy: ", ").first ?? title
      return seen.insert(concern).inserted ? concern : nil
    }
  }

  /// What a person holds and has asked for, as the site's pills say it (`permissionSummaries` and
  /// `requestedSummary`): what they manage, what else they edit, what they wait on, each one pill
  /// however many, or that they edit everything.
  static func pills(grants: [Grant], open: [Request], everything: Bool) -> [String] {
    if everything { return [String(localized: "Edits everything")] }
    var pills: [String] = []
    let managed = grants.filter { $0.community != nil }.map(\.title)
    let edited = grants.filter { $0.community == nil }.map(\.title)
    if !managed.isEmpty { pills.append(String(localized: "Manages \(shown(managed))")) }
    if !edited.isEmpty { pills.append(String(localized: "Edits \(shown(concerns(edited)))")) }
    if !open.isEmpty { pills.append(String(localized: "Requested \(shown(concerns(open.map(\.title))))")) }
    return pills
  }

  /// What Settings' Permissions row shows: the pills, and whether there is any record to open.
  struct Glance: Equatable, Sendable {
    var pills: [String] = []
    var record = false
  }

  /// The row's glance; empty where it could not be read.
  static func glance(role: Profile.Role?) async -> Glance {
    async let grants = try? access()
    async let requests = try? requests()
    let held = await grants ?? []
    let open = (await requests ?? []).filter(\.isOpen)
    let everything = (role ?? .member) >= .developer
    return Glance(
      pills: pills(grants: held, open: open, everything: everything),
      record: !held.isEmpty || !open.isEmpty
    )
  }
}
