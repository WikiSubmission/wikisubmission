import SwiftUI
import WSTokens

/// What a conversation was begun about, as the chat attaches it: one verse (Ask on a verse), one
/// sura (Ask in a sura's menu) or one Library work (Ask on a work), as the site holds the same
/// three (`ChatSubject` in `apps/web/lib/ai/chat-subject.ts`).
enum ChatSubject: Hashable {
  case verse(VerseKey)
  case sura(Int)
  case work(AssistantHome.WorkScope)

  /// What the chat is about, from what it was begun about: a work first, as the service draws on
  /// it alone, then a verse, then a sura.
  init?(work: AssistantHome.WorkScope?, verse: VerseKey?, sura: Int?) {
    if let work { self = .work(work) } else if let verse { self = .verse(verse) } else if let sura { self = .sura(sura) } else { return nil }
  }

  /// The words a first question is sent with ahead of it where it does not name its verse,
  /// "About verse 2:255: ", as the site's (`aboutVerse`). The service reads them; the bubble
  /// does not show them (`split`).
  static func verseLead(_ key: String) -> String { String(localized: "About verse \(key): ") }

  /// The same for a sura, "About sura 78: ", as the site's (`aboutSura`).
  static func suraLead(_ n: String) -> String { String(localized: "About sura \(n): ") }

  /// A question sent with its subject named ahead of it, split back into the subject and the
  /// question as it was typed, so the bubble shows the question and the subject rides as its
  /// attachment; nil for a question sent as typed. A kept conversation holds the sent words
  /// alone, so this is how its subject is found again, as the site's `splitAbout`.
  static func split(_ text: String) -> (subject: ChatSubject, question: String)? {
    if let found = after(lead: verseLead, in: text), let key = VerseKey(found.named) {
      return (.verse(key), found.question)
    }
    if let found = after(lead: suraLead, in: text), let n = Int(found.named), (1...114).contains(n),
      String(n) == found.named {
      return (.sura(n), found.question)
    }
    return nil
  }

  /// What stands where a lead names its subject, and the question after the lead; nil where the
  /// words do not begin with the lead. The lead is read from the words that write it, with a mark
  /// in the subject's place, so the two never part.
  private static func after(lead: (String) -> String, in text: String) -> (named: String, question: String)? {
    let mark = "\u{1}"
    let parts = lead(mark).components(separatedBy: mark)
    guard parts.count == 2, text.hasPrefix(parts[0]) else { return nil }
    let rest = text.dropFirst(parts[0].count)
    guard let end = rest.range(of: parts[1]) else { return nil }
    let named = String(rest[..<end.lowerBound])
    let question = String(rest[end.upperBound...])
    guard !named.isEmpty, !question.isEmpty else { return nil }
    return (named, question)
  }

  /// The kind's symbol, as search marks a verse and a sura.
  var symbol: String {
    switch self {
    case .verse: "text.quote"
    case .sura: "book.closed"
    case .work: "doc.text"
    }
  }

  /// The thing's name, "Verse 2:255", "Sura 98", or a work's title.
  var name: String {
    switch self {
    case .verse(let key): String(localized: "Verse \(key.description)")
    case .sura(let n): String(localized: "Sura \(n)")
    case .work(let work): work.title
    }
  }

  /// Beneath the name, a sura's title; nothing for the others.
  @MainActor var detail: String? {
    guard case .sura(let n) = self, let title = Catalog.shared.chapter(n)?.title, !title.isEmpty else { return nil }
    return title
  }
}

/// What a conversation was begun about, drawn as an attachment is in Messages: a small card of
/// glass, as the bubble it rides with, the kind's symbol bare in the second ink, the name, and
/// for a sura its title beneath. Before anything is asked it stands over the composer with a
/// dismiss (`dismiss`), which lets the subject go; once asked it rides above the question that
/// carried it, at the trailing side, and opens what it names (`open`). The one way the chat shows
/// its subject, as the site's `ChatAttachment`.
struct ChatAttachment: View {
  let subject: ChatSubject
  var open: (() -> Void)? = nil
  var dismiss: (() -> Void)? = nil

  var body: some View {
    HStack(spacing: WSTokens.Space.xs) {
      if let open {
        Button(action: open) { face }
          .buttonStyle(.plain)
          .accessibilityHint("Opens it")
      } else {
        face
      }
      if let dismiss {
        Button(action: dismiss) {
          Image(systemName: "xmark")
            .role(WSTokens.Role.labelSm, weight: .semibold)
            .foregroundStyle(WSTokens.Color.ink2)
            .frame(width: WSTokens.Space.hitSm, height: WSTokens.Space.hitSm)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Remove \(subject.name)")
      }
    }
    .padding(.trailing, dismiss == nil ? 0 : WSTokens.Space.xs)
    .glassSurface()
  }

  private var face: some View {
    HStack(spacing: WSTokens.Space.sm) {
      Image(systemName: subject.symbol)
        .foregroundStyle(WSTokens.Color.ink2)
        .frame(width: WSTokens.Icon.md)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 0) {
        Text(verbatim: subject.name)
          .role(WSTokens.Role.label)
          .foregroundStyle(WSTokens.Color.ink1)
          .lineLimit(2)
        if let detail = subject.detail {
          Text(verbatim: detail)
            .role(WSTokens.Role.subhead)
            .foregroundStyle(WSTokens.Color.ink2)
            .lineLimit(2)
        }
      }
      .multilineTextAlignment(.leading)
    }
    .padding(.vertical, WSTokens.Space.sm)
    .padding(.leading, WSTokens.Space.md)
    .padding(.trailing, dismiss == nil ? WSTokens.Space.md : 0)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }
}
