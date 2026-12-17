import Foundation

/// The ai service's chat task, as `apps/web/lib/chat.ts` asks it: a POST to `?task=chat&stream=1`
/// whose answer streams as newline-delimited JSON parts (`_shared/contract/ai.ts`). A guest asks
/// with the anon key and carries the turns so far; a signed-in person asks with their session,
/// for the larger allowance, in a conversation the service keeps (`conversation` and `request`,
/// both made here).
enum AssistantClient {
  struct Turn: Codable {
    let role: String
    let text: String
  }

  /// What an answer rests on (`AiSource`): a verse, an appendix or the introduction at a block,
  /// or an excerpt of a work, with where it is.
  struct Source: Codable, Hashable {
    let kind: String
    let label: String
    var chapter: Int?
    var verse: Int?
    /// A verse's footnote, which another author wrote, rather than the verse itself.
    var note: Bool?
    var number: Int?
    var block: Int?
    var detail: String?
    var from: String?
    var url: URL?
    var work: String?
    /// Its number where the answer marks it with a superscript after the claim it supports.
    var footnote: Int?

    var verseKey: VerseKey? {
      guard kind == "verse", let chapter, let verse else { return nil }
      return VerseKey(chapter: chapter, verse: verse)
    }

    /// Where it is on the site, for what the app has no screen for yet.
    var siteURL: URL? {
      switch kind {
      case "appendix":
        guard let number else { return nil }
        var url = AppConfig.siteURL.appending(path: "quran/appendices/\(number)")
        if let block { url.append(queryItems: [.init(name: "block", value: "\(block)")]) }
        return url
      case "introduction":
        var url = AppConfig.siteURL.appending(path: "quran/introduction")
        if let block { url.append(queryItems: [.init(name: "block", value: "\(block)")]) }
        return url
      case "excerpt": return url
      default: return nil
      }
    }
  }

  /// The service's seal on an answer and the sources it was made over, as written.
  struct Sealed: Hashable {
    let seal: String
    let sources: String
  }

  /// A search's overview a chat opens on (`ChatSeed`): the question it answers and its words.
  /// Its seal lets the service keep it as its own when a signed-in reader follows it up, and a
  /// guest share it.
  struct Opening: Hashable {
    let question: String
    let text: String
    let sources: [Source]
    let sealed: Sealed?
  }

  enum Part {
    case text(String)
    case reset
    /// The whole answer. A guest's carries the service's seal on it and its sources exactly as
    /// the service wrote them, which sharing the chat hands back for the seal to hold.
    case done(text: String, sources: [Source], seal: Sealed?)
    /// What the reader might ask next, written by the service a moment after the answer is done.
    case followUps([String])
    case refused(Refusal)
  }

  /// Why the service did not answer, as it says it (`AiLimitReason`, `AiErrorKind`), read into
  /// what a reader is told: the words, when the allowance resets, whether signing in would help
  /// and whether asking again soon would.
  struct Refusal: Decodable, Hashable {
    var error: String?
    var reason: String?
    var retryAfter: Double?
    var resetsAt: String?
    var message: String?

    /// When the allowance resets, where the service said.
    var reset: Date? { resetsAt.flatMap(ISO8601DateFormatter.parse) }
    /// A guest who has had the day's share: signing in gives more.
    var asksSignIn: Bool { reason == "guest_daily" }
    /// The day's deeper answers are spent; a quick one would still answer.
    var deepSpent: Bool { reason == "deep_daily" }
    /// Asking again a little later would answer.
    var retryable: Bool { reason == "burst" || reason == "busy" || (reason == nil && error != "input" && error != "declined") }
    /// Whether the words are about an allowance, which the reset follows.
    var limited: Bool { reason != nil && reason != "busy" && reason != "burst" }

    /// The web's words for each refusal (`aiLimitMessage` in `apps/web/lib/ai.ts`), without the
    /// time, which stands beside them as its own line.
    var words: String {
      switch reason {
      case "guest_daily": return String(localized: "You've reached today's guest allowance. Sign in for more, or wait until it resets.")
      case "member_daily": return String(localized: "You've used today's chat allowance.")
      case "deep_daily": return String(localized: "You've used today's deeper answers.")
      case "busy": return String(localized: "An answer is already being written. Wait for it to finish before asking again.")
      case "burst": return String(localized: "Please wait \(Int(retryAfter ?? 30)) seconds before asking again.")
      case "service_daily", "service_budget": return String(localized: "SubmissionAI has reached today's service allowance.")
      default: break
      }
      switch error {
      case "input": return message ?? String(localized: "SubmissionAI could not read that. Try asking another way.")
      case "auth": return message ?? String(localized: "Sign in again to carry on this conversation.")
      case "declined": return String(localized: "SubmissionAI does not answer that.")
      default: return message ?? String(localized: "SubmissionAI could not answer just now.")
      }
    }

    static let unanswered = Refusal()
  }

  /// Where the phone keeps whether a signed-in reader asks for deeper answers, the site's Fast
  /// switch turned the other way (`ws.chat.fast`): off unless they turn it on.
  static let deepKey = "ws.chat.deep"

  /// `MAX_TURNS` and `MAX_TURN_CHARS` in the contract.
  static let maxTurns = 8
  static let maxTurnChars = 1500

  /// Asks `message` in `scope`, or about one Library `work` alone, `deep` asking for the deeper,
  /// slower model, which the service gives a signed-in reader alone and counts against their day.
  /// A signed-in person's conversation is named by `conversation` and this send by `request`, and
  /// the service holds the turns; a guest sends `turns`. `translation` is the one the reader's
  /// verse cards show, which the words an answer marks on them are copied from.
  static func chat(message: String, turns: [Turn], scope: String, work: String? = nil, deep: Bool = false, translation: Translation, conversation: UUID?, request: UUID?, seed: Opening? = nil) -> AsyncThrowingStream<Part, Error> {
    AsyncThrowingStream { continuation in
      let task = Task {
        do {
          try AIConsent.requirePermission()
          var components = URLComponents(url: AppConfig.aiURL, resolvingAgainstBaseURL: false)!
          components.queryItems = [.init(name: "task", value: "chat"), .init(name: "stream", value: "1")]
          var urlRequest = URLRequest(url: components.url!)
          urlRequest.httpMethod = "POST"
          let token = (try? await Backend.client.auth.session.accessToken) ?? AppConfig.supabaseAnonKey
          urlRequest.setValue("Bearer \(token)", forHTTPHeaderField: "authorization")
          urlRequest.setValue(AppConfig.supabaseAnonKey, forHTTPHeaderField: "apikey")
          urlRequest.setValue("application/json", forHTTPHeaderField: "content-type")
          var body: [String: Any] = ["message": message, "deep": deep, "scope": scope, "followUps": true, "cards": true, "translation": translation.rawValue]
          if let work { body["work"] = work }
          if let conversation, let request {
            body["conversation"] = conversation.uuidString.lowercased()
            body["request"] = request.uuidString.lowercased()
          } else {
            body["turns"] = turns.suffix(maxTurns).map { ["role": $0.role, "text": String($0.text.prefix(maxTurnChars))] }
          }
          var json = try JSONSerialization.data(withJSONObject: body)
          // A kept conversation's first message carries the overview it follows up, its sources
          // set in by hand so they reach the service as it wrote them and its seal holds.
          if conversation != nil, let seed, json.last == UInt8(ascii: "}") {
            json.removeLast()
            json.append(Data(",\"seed\":\(try seedJSON(seed))}".utf8))
          }
          urlRequest.httpBody = json

          try AIConsent.requirePermission()
          let (bytes, response) = try await URLSession.shared.bytes(for: urlRequest)
          let http = response as? HTTPURLResponse
          let status = http?.statusCode ?? 0
          let type = http?.value(forHTTPHeaderField: "content-type") ?? ""
          // A refusal before the stream opens is plain JSON, whatever its status.
          guard (200..<300).contains(status), type.contains("ndjson") else {
            var raw = Data()
            for try await byte in bytes { raw.append(byte) }
            continuation.yield(.refused((try? JSONDecoder().decode(Refusal.self, from: raw)) ?? .unanswered))
            continuation.finish()
            return
          }
          var finished = false
          for try await line in bytes.lines {
            if let part = parse(line) {
              if case .done = part { finished = true }
              if case .refused = part { finished = true }
              continuation.yield(part)
            }
          }
          // A stream that ends without its last part never answered.
          if !finished { continuation.yield(.refused(.unanswered)) }
          continuation.finish()
        } catch {
          continuation.finish(throwing: error)
        }
      }
      continuation.onTermination = { _ in task.cancel() }
    }
  }

  static func parse(_ line: String) -> Part? {
    struct Raw: Decodable {
      let type: String
      let text: String?
      let sources: [Source]?
      let error: String?
      let reason: String?
      let retryAfter: Double?
      let resetsAt: String?
      let seal: String?
      let questions: [String]?
    }
    guard let raw = try? JSONDecoder().decode(Raw.self, from: Data(line.utf8)) else { return nil }
    switch raw.type {
    case "text": return .text(raw.text ?? "")
    case "reset": return .reset
    case "done":
      let sealed = raw.seal.flatMap { seal in rawArray("sources", in: line).map { Sealed(seal: seal, sources: $0) } }
      return .done(text: raw.text ?? "", sources: raw.sources ?? [], seal: sealed)
    case "followups": return .followUps(raw.questions ?? [])
    case "error": return .refused(Refusal(error: raw.error, reason: raw.reason, retryAfter: raw.retryAfter, resetsAt: raw.resetsAt, message: nil))
    default: return nil
    }
  }
}

extension AssistantClient {
  /// A top-level array in a line of JSON, as its own text: the seal is made over the sources as
  /// the service set them out, which decoding and encoding again would not keep. A key can only
  /// be matched outside a string, where its quotes stand unescaped.
  static func rawArray(_ key: String, in line: String) -> String? {
    let bytes = Array(line.utf8)
    let needle = Array("\"\(key)\":[".utf8)
    guard bytes.count > needle.count,
      let start = (0...(bytes.count - needle.count)).first(where: { Array(bytes[$0..<$0 + needle.count]) == needle })
    else { return nil }
    var depth = 0
    var inString = false
    var escaped = false
    var i = start + needle.count - 1
    while i < bytes.count {
      let b = bytes[i]
      if inString {
        if escaped { escaped = false } else if b == UInt8(ascii: "\\") { escaped = true } else if b == UInt8(ascii: "\"") { inString = false }
      } else if b == UInt8(ascii: "\"") {
        inString = true
      } else if b == UInt8(ascii: "[") || b == UInt8(ascii: "{") {
        depth += 1
      } else if b == UInt8(ascii: "]") || b == UInt8(ascii: "}") {
        depth -= 1
        if depth == 0 { return String(decoding: bytes[(start + needle.count - 1)...i], as: UTF8.self) }
      }
      i += 1
    }
    return nil
  }

  /// A JSON string, as the service reads one.
  static func quoted(_ text: String) throws -> String {
    String(decoding: try JSONEncoder().encode(text), as: UTF8.self)
  }

  /// The overview a kept conversation opens on, as the chat task reads its `seed`.
  static func seedJSON(_ seed: Opening) throws -> String {
    var fields = ["\"question\":\(try quoted(seed.question))", "\"text\":\(try quoted(seed.text))"]
    if let sealed = seed.sealed {
      fields.append("\"sources\":\(sealed.sources)")
      fields.append("\"seal\":\(try quoted(sealed.seal))")
    } else {
      fields.append("\"sources\":\(String(decoding: try JSONEncoder().encode(seed.sources), as: UTF8.self))")
    }
    return "{\(fields.joined(separator: ","))}"
  }

  /// A guest's turn handed to the share task: an answer with its seal and its sources as written.
  struct SharedTurn {
    let role: String
    let text: String
    let sealed: Sealed?
  }

  /// Keeps a guest's chat under a link, as the site's share does (`POST ?task=share`): the
  /// service checks the seal on every answer, so the link holds its own words. Answers with the
  /// link's id. A signed-in person shares their kept conversation instead (`Conversations.share`).
  /// Saves a signed-in reader's follow-up the moment it opens (`task=open`): the conversation, under
  /// `conversation`, opened on the overview's question and words, in their Chats and shareable
  /// before they write anything. The overview's seal goes with it, as a first message's seed does.
  static func open(conversation: UUID, opening: Opening, scope: String, work: String?) async throws {
    try AIConsent.requirePermission()
    var components = URLComponents(url: AppConfig.aiURL, resolvingAgainstBaseURL: false)!
    components.queryItems = [.init(name: "task", value: "open")]
    var request = URLRequest(url: components.url!)
    request.httpMethod = "POST"
    let token = try await Backend.client.auth.session.accessToken
    request.setValue("Bearer \(token)", forHTTPHeaderField: "authorization")
    request.setValue(AppConfig.supabaseAnonKey, forHTTPHeaderField: "apikey")
    request.setValue("application/json", forHTTPHeaderField: "content-type")
    var head = [
      "\"conversation\":\(try quoted(conversation.uuidString.lowercased()))",
      "\"scope\":\(try quoted(scope))",
    ]
    if let work { head.append("\"work\":\(try quoted(work))") }
    head.append("\"seed\":\(try seedJSON(opening))")
    request.httpBody = Data("{\(head.joined(separator: ","))}".utf8)
    let (_, response) = try await URLSession.shared.data(for: request)
    guard (response as? HTTPURLResponse).map({ (200..<300).contains($0.statusCode) }) == true else {
      throw URLError(.badServerResponse)
    }
  }

  static func shareGuest(scope: String, work: String?, turns: [SharedTurn]) async throws -> UUID {
    var components = URLComponents(url: AppConfig.aiURL, resolvingAgainstBaseURL: false)!
    components.queryItems = [.init(name: "task", value: "share")]
    var request = URLRequest(url: components.url!)
    request.httpMethod = "POST"
    request.setValue("Bearer \(AppConfig.supabaseAnonKey)", forHTTPHeaderField: "authorization")
    request.setValue(AppConfig.supabaseAnonKey, forHTTPHeaderField: "apikey")
    request.setValue("application/json", forHTTPHeaderField: "content-type")
    // Set out by hand, so each answer's sources go back byte for byte as they came.
    let parts = try turns.map { turn in
      var fields = ["\"role\":\(try quoted(turn.role))", "\"text\":\(try quoted(turn.text))"]
      if let sealed = turn.sealed {
        fields.append("\"sources\":\(sealed.sources)")
        fields.append("\"seal\":\(try quoted(sealed.seal))")
      } else {
        fields.append("\"sources\":[]")
      }
      return "{\(fields.joined(separator: ","))}"
    }
    var head = ["\"scope\":\(try quoted(scope))"]
    if let work { head.append("\"work\":\(try quoted(work))") }
    head.append("\"turns\":[\(parts.joined(separator: ","))]")
    request.httpBody = Data("{\(head.joined(separator: ","))}".utf8)
    let (data, response) = try await URLSession.shared.data(for: request)
    struct Answer: Decodable { let ok: Bool?; let share: UUID? }
    guard (response as? HTTPURLResponse).map({ (200..<300).contains($0.statusCode) }) == true,
      let share = try JSONDecoder().decode(Answer.self, from: data).share
    else { throw URLError(.badServerResponse) }
    return share
  }
}

extension ISO8601DateFormatter {
  /// A date as Postgres writes it, with or without fractional seconds.
  static func parse(_ text: String) -> Date? {
    let plain = ISO8601DateFormatter()
    if let date = plain.date(from: text) { return date }
    let fractional = ISO8601DateFormatter()
    fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return fractional.date(from: text)
  }
}
