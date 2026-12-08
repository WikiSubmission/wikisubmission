import Foundation
import Supabase

/// A signed-in person's conversations, which the service keeps (`ai_conversations`,
/// `ai_messages`): listed, opened, renamed and removed as the web's History does
/// (`apps/web/lib/chat.ts`).
enum Conversations {
  struct Row: Decodable, Identifiable, Hashable {
    let id: UUID
    var title: String
    let updatedAt: Date
    var shareId: UUID?

    enum CodingKeys: String, CodingKey {
      case id, title
      case updatedAt = "updated_at"
      case shareId = "share_id"
    }
  }

  /// A turn as stored: its text and sources, how it ended, and whether its text is withheld
  /// because the account can no longer read what it drew on.
  struct Stored: Decodable {
    let seq: Int
    let role: String
    let text: String
    let sources: [AssistantClient.Source]?
    let status: String
    let withheld: Bool?
  }

  static let page = 100

  /// A run of the conversations, the latest first: the first page unless told where to start
  /// and how many, as Chats reads on down its list.
  static func list(from start: Int = 0, count: Int = page) async throws -> [Row] {
    try await Backend.client.from("ai_conversations")
      .select("id, title, updated_at, share_id")
      .order("updated_at", ascending: false)
      .range(from: start, to: start + count - 1)
      .execute().value
  }

  /// The one Library work a conversation was begun about, if any, with its title, so carrying it
  /// on draws on that work alone as the site does (`openSavedChat`).
  static func work(of id: UUID) async throws -> AssistantHome.WorkScope? {
    struct Row: Decodable { let work: String? }
    let rows: [Row] = try await Backend.client.from("ai_conversations")
      .select("work").eq("id", value: id.uuidString.lowercased()).limit(1).execute().value
    guard let work = rows.first?.work else { return nil }
    struct Titled: Decodable { let title: String }
    let titled: [Titled] = try await Backend.client.from("library_works")
      .select("title").eq("id", value: work).limit(1).execute().value
    return .init(id: work, title: titled.first?.title ?? "")
  }

  static func messages(_ id: UUID) async throws -> [Stored] {
    try await paged { (from: Int, to: Int) async throws -> [Stored] in
      try await Backend.client.rpc("ai_conversation_messages", params: ["p_conversation": id.uuidString.lowercased()])
        .order("seq")
        .range(from: from, to: to)
        .execute().value
    }
  }

  /// The most rows the API answers one read with (`max_rows` in the stack's config).
  private static let cap = 1000

  /// Every row of a read, a page at a time in its own order, as the site's `readAll` reads: one
  /// answer stops at the API's row cap, which a long conversation outgrows.
  private static func paged<T>(_ page: (Int, Int) async throws -> [T]) async throws -> [T] {
    var rows: [T] = []
    while true {
      let next = try await page(rows.count, rows.count + cap - 1)
      rows += next
      if next.count < cap { return rows }
    }
  }

  /// Each message's send, by its place in the conversation, so an answer cut short can be asked
  /// again under its own name and the service replace it rather than add another.
  static func requests(_ id: UUID) async throws -> [Int: UUID] {
    struct Row: Decodable {
      let seq: Int
      let requestId: UUID
      enum CodingKeys: String, CodingKey {
        case seq
        case requestId = "request_id"
      }
    }
    let rows = try await paged { (from: Int, to: Int) async throws -> [Row] in
      try await Backend.client.from("ai_messages")
        .select("seq, request_id")
        .eq("conversation_id", value: id.uuidString.lowercased())
        .order("seq")
        .range(from: from, to: to)
        .execute().value
    }
    return Dictionary(rows.map { ($0.seq, $0.requestId) }, uniquingKeysWith: { first, _ in first })
  }

  static func remove(_ id: UUID) async throws {
    try await Backend.client.rpc("remove_ai_conversations", params: ["p_conversation": id.uuidString.lowercased()]).execute()
  }

  /// Every conversation last added to since `date`, by id, for removing a stretch of them.
  static func ids(since date: Date) async throws -> [UUID] {
    struct Id: Decodable { let id: UUID }
    let rows: [Id] = try await Backend.client.from("ai_conversations")
      .select("id")
      .gte("updated_at", value: ISO8601DateFormatter().string(from: date))
      .execute().value
    return rows.map(\.id)
  }

  /// Every conversation the account keeps, through `remove_ai_conversations` with none named.
  static func removeAll() async throws {
    try await Backend.client.rpc("remove_ai_conversations", params: ["p_conversation": AnyJSON.null]).execute()
  }

  /// Where a shared chat is read, the site's `sharedChatHref`.
  static func link(_ share: UUID) -> URL {
    AppConfig.siteURL.appending(path: "chat/\(share.uuidString.lowercased())")
  }

  /// A link to the conversation as it stands now, for anyone who has it. Sharing again carries
  /// the same link on to the newer messages, as the site's Share this chat does.
  static func share(_ id: UUID) async throws -> URL {
    let share: UUID = try await Backend.client.rpc("share_ai_conversation", params: ["p_conversation": id.uuidString.lowercased()])
      .execute().value
    return link(share)
  }

  /// A chat's questions on one day, as History lists them beside the reading and the searches: the
  /// latest of them, when it was asked and how many were, under the conversation they resume.
  struct Questions: Identifiable, Hashable {
    let conversation: UUID
    let day: Date
    let latest: String
    let at: Date
    var count: Int
    var id: String { "\(conversation.uuidString)-\(Int(day.timeIntervalSince1970))" }
  }

  /// The account's latest questions to SubmissionAI, a chat's on one day gathered as one, the latest
  /// first. Questions alone: History holds what the reader asked, and the chat holds the answers.
  static func questions(limit: Int = 500) async throws -> [Questions] {
    struct Row: Decodable {
      let conversationId: UUID
      let text: String
      let createdAt: Date
      enum CodingKeys: String, CodingKey {
        case text
        case conversationId = "conversation_id"
        case createdAt = "created_at"
      }
    }
    let rows: [Row] = try await Backend.client.from("ai_messages")
      .select("conversation_id, text, created_at")
      .eq("role", value: "user")
      .order("created_at", ascending: false)
      .limit(limit)
      .execute().value
    var order: [String] = []
    var gathered: [String: Questions] = [:]
    for row in rows {
      let day = Calendar.current.startOfDay(for: row.createdAt)
      let asked = Questions(conversation: row.conversationId, day: day, latest: row.text, at: row.createdAt, count: 1)
      if gathered[asked.id] != nil {
        gathered[asked.id]?.count += 1
      } else {
        gathered[asked.id] = asked
        order.append(asked.id)
      }
    }
    return order.compactMap { gathered[$0] }
  }

  /// The conversation's link as it stands, or nil where it is not shared.
  static func sharedLink(_ id: UUID) async throws -> URL? {
    struct Row: Decodable { let share_id: UUID? }
    let rows: [Row] = try await Backend.client.from("ai_conversations")
      .select("share_id")
      .eq("id", value: id.uuidString.lowercased())
      .limit(1)
      .execute().value
    return rows.first?.share_id.map(link)
  }

  /// Takes a conversation's link away: it opens nothing after.
  static func unshare(_ id: UUID) async throws {
    try await Backend.client.rpc("unshare_ai_conversation", params: ["p_conversation": id.uuidString.lowercased()]).execute()
  }

  /// A title as the service keeps it, its runs of space as one, and at most this long
  /// (`rename_ai_conversation`).
  static let titleLimit = 120
  static func tidy(_ title: String) -> String {
    title.split(whereSeparator: \.isWhitespace).joined(separator: " ")
  }

  static func rename(_ id: UUID, to title: String) async throws {
    try await Backend.client.rpc("rename_ai_conversation", params: ["p_conversation": id.uuidString.lowercased(), "p_title": title]).execute()
  }
}
