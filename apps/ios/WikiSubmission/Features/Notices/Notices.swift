import Observation
import Supabase
import SwiftUI
import WSTokens

/// The notices this reader sees in the app, as the site's (`notices_for` for the app, with its
/// version, which the server applies to each notice's audience). Read on launch, whenever who is
/// signed in changes, and each minute while the app is in front, so a notice changed or retired
/// on the dashboard reaches the phone under the same id within a minute. Which ones the person
/// has seen, closed and had raised in a sheet stay on the device, by id: an edit keeps a notice
/// seen and closed, and never raises it again.
@MainActor @Observable
final class NoticesStore {
  static let shared = NoticesStore()

  /// How often the app reads its notices again while it is in front.
  static let refresh: Duration = .seconds(60)

  enum Priority: String, Decodable {
    case low, normal, high
  }

  struct Notice: Decodable, Identifiable, Hashable {
    let id: String
    let title: String
    /// A little Markdown: links, bold, italic, paragraphs and lists.
    let body: String
    let priority: Priority
    let actionLabel: String?
    let actionHref: String?
    let dismissible: Bool
    /// When it began to show, as Postgres writes it.
    let startsAt: String

    enum CodingKeys: String, CodingKey {
      case id, title, body, priority, dismissible
      case actionLabel = "action_label"
      case actionHref = "action_href"
      case startsAt = "starts_at"
    }

    var started: Date? { ISO8601DateFormatter.parse(startsAt) }

    /// The call to action, when it has both its words and its link.
    var action: (label: String, href: String)? {
      guard let actionLabel, let actionHref else { return nil }
      return (actionLabel, actionHref)
    }
  }

  private(set) var notices: [Notice] = []
  private var seen: Set<String>
  private var closed: Set<String>
  private var raised: Set<String>

  private init() {
    seen = Self.read(Preferences.Key.noticesSeen)
    closed = Self.read(Preferences.Key.noticesClosed)
    raised = Self.read(Preferences.Key.noticesRaised)
  }

  /// Whether a notice stands as a card at the head of Settings: normal or high, and not closed.
  func isCard(_ notice: Notice) -> Bool {
    notice.priority != .low && !closed.contains(notice.id)
  }

  /// The cards at the head of Settings, highest priority first.
  var cards: [Notice] { notices.filter(isCard) }

  /// The red count on Notices: what is not yet seen, apart from the cards already in front.
  var unseen: Int { notices.filter { !seen.contains($0.id) && !isCard($0) }.count }

  /// Whether any notice is not yet seen: the red dot on the bar's bell.
  var hasUnseen: Bool { notices.contains { !seen.contains($0.id) } }

  /// A notice of high priority not yet seen.
  var alerting: Bool { notices.contains { $0.priority == .high && !seen.contains($0.id) } }

  /// The next notice of high priority to rise in a sheet over the app: not yet seen in Settings,
  /// not closed, and never raised on this phone. Each rises once; its card and the dot stay.
  var toRaise: Notice? {
    notices.first { $0.priority == .high && !seen.contains($0.id) && !closed.contains($0.id) && !raised.contains($0.id) }
  }

  /// A notice has risen in its sheet, so it never rises again.
  func markRaised(_ notice: Notice) {
    raised.insert(notice.id)
    save()
  }

  /// Reads the notices once; a failed read keeps what was read last.
  func load() async {
    let params: [String: AnyJSON] = [
      "p_platform": .string("ios"),
      "p_app_version": .string(Bundle.main.shortVersion),
    ]
    guard let read: [Notice] = try? await Backend.client.rpc("notices_for", params: params).execute().value
    else { return }
    notices = read
    // Only what still shows is kept, so the lists stay as short as what is live.
    let ids = Set(read.map(\.id))
    seen.formIntersection(ids)
    closed.formIntersection(ids)
    raised.formIntersection(ids)
    save()
  }

  /// Reads the notices now and again each minute until the task is cancelled, as the app leaves
  /// the front or who is signed in changes.
  func follow() async {
    while !Task.isCancelled {
      await load()
      try? await Task.sleep(for: Self.refresh)
    }
  }

  /// Every notice shown counts as seen, as Notices opens.
  func markSeen() {
    seen.formUnion(notices.map(\.id))
    save()
  }

  /// The cards count as seen once Settings shows them, which clears the avatar's dot.
  func markCardsSeen() {
    let ids = cards.map(\.id)
    guard !seen.isSuperset(of: ids) else { return }
    seen.formUnion(ids)
    save()
  }

  /// How long a notice has shown, short, as a notification says it: now, 5m ago, 2h ago, 3d ago,
  /// then the day.
  static func ago(_ date: Date, now: Date = .now) -> String {
    let seconds = max(0, now.timeIntervalSince(date))
    switch seconds {
    case ..<60: return String(localized: "now")
    case ..<3600: return String(localized: "\(Int(seconds / 60))m ago")
    case ..<86_400: return String(localized: "\(Int(seconds / 3600))h ago")
    case ..<604_800: return String(localized: "\(Int(seconds / 86_400))d ago")
    default: return date.formatted(.dateTime.month(.abbreviated).day())
    }
  }

  /// Closes a card: it leaves the head of Settings and stays under Notices, seen.
  func close(_ notice: Notice) {
    closed.insert(notice.id)
    seen.insert(notice.id)
    save()
  }

  private func save() {
    UserDefaults.standard.set(Array(seen), forKey: Preferences.Key.noticesSeen)
    UserDefaults.standard.set(Array(closed), forKey: Preferences.Key.noticesClosed)
    UserDefaults.standard.set(Array(raised), forKey: Preferences.Key.noticesRaised)
  }

  private static func read(_ key: String) -> Set<String> {
    Set(UserDefaults.standard.stringArray(forKey: key) ?? [])
  }
}

/// A notice's body as written: its links, bold and italic read as the system reads inline
/// Markdown, each line kept, the bold in the first ink. A link goes where `follow` takes it: a page of the site to its screen
/// in the app where there is one, an https address or an email to the system. Nothing else opens.
struct NoticeText: View {
  let text: String
  let follow: (String) -> Void

  var body: some View {
    Text(Self.rendered(text))
      .role(WSTokens.Role.body)
      .foregroundStyle(WSTokens.Color.ink2)
      .linkInk()
      .environment(\.openURL, OpenURLAction { url in
        guard Self.allowed(url) else { return .discarded }
        follow(url.absoluteString)
        return .handled
      })
  }

  /// The words as written, bold in the first ink so it stands out of the second ink around it, as
  /// the names of What's New's features do.
  static func rendered(_ text: String) -> AttributedString {
    var words = (try? AttributedString(markdown: text, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace)))
      ?? AttributedString(text)
    for run in words.runs where run.inlinePresentationIntent?.contains(.stronglyEmphasized) == true {
      words[run.range].foregroundColor = WSTokens.Color.ink1
    }
    return words
  }

  /// A link a notice may make, as the site's Markdown allows: a page of the site, an https address
  /// or an email.
  static func allowed(_ url: URL) -> Bool {
    switch url.scheme?.lowercased() {
    case nil: url.absoluteString.hasPrefix("/") && !url.absoluteString.hasPrefix("//")
    case "https", "mailto": true
    default: false
    }
  }
}

/// A notice as a card, as the site's `NoticeCard` (`NoticeFace`), its call to action as the small
/// glass button.
struct NoticeCard: View {
  let notice: NoticesStore.Notice
  let follow: (String) -> Void
  var close: (() -> Void)?

  var body: some View {
    NoticeFace(title: notice.title, started: notice.started, text: notice.body, follow: follow, close: close) {
      if let action = notice.action {
        Button(action.label) { follow(action.href) }
          .glassAction(size: .small)
      }
    }
  }
}

/// A notice's card, whatever it tells: its title on one line with the close glyph at the trailing
/// end where it may be closed, then its words as written, then what it leads to with how long it
/// has shown at the trailing end of the same row (the time alone on it where it leads nowhere).
/// Glass, as every container in the app.
struct NoticeFace<Action: View>: View {
  let title: String
  let started: Date?
  let text: String
  let follow: (String) -> Void
  var close: (() -> Void)?
  @ViewBuilder let action: () -> Action

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      HStack(alignment: .firstTextBaseline, spacing: WSTokens.Space.sm) {
        Text(title)
          .role(WSTokens.Role.label)
          .foregroundStyle(WSTokens.Color.ink1)
          .lineLimit(1)
          .frame(maxWidth: .infinity, alignment: .leading)
        if let close {
          Button(action: close) {
            Image(systemName: "xmark")
              .font(.footnote.weight(.semibold))
              .foregroundStyle(WSTokens.Color.ink3)
              .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
              .contentShape(Rectangle())
          }
          .buttonStyle(.plain)
          .padding(-WSTokens.Space.sm)
          .accessibilityLabel("Close notice")
        }
      }
      NoticeText(text: text, follow: follow)
      HStack(alignment: .center, spacing: WSTokens.Space.sm) {
        action()
        Spacer(minLength: 0)
        if let started {
          TimelineView(.everyMinute) { context in
            Text(NoticesStore.ago(started, now: context.date))
              .role(WSTokens.Role.caption)
              .foregroundStyle(WSTokens.Color.ink3)
              .lineLimit(1)
              .fixedSize()
          }
        }
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .glassSurface()
    .accessibilityElement(children: .contain)
  }
}

/// The count on a row, as the system's Settings marks an update waiting: white figures on the
/// danger red, a capsule.
struct CountBadge: View {
  let count: Int

  var body: some View {
    Text(count, format: .number)
      .role(WSTokens.Role.caption, weight: .semibold)
      .foregroundStyle(WSTokens.Color.accentInk)
      .padding(.horizontal, WSTokens.Space.xs)
      .frame(minWidth: WSTokens.Space.lg - WSTokens.Space.xs, minHeight: WSTokens.Space.lg - WSTokens.Space.xs)
      .background(WSTokens.Color.danger, in: Capsule())
      .accessibilityLabel("\(count) new")
  }
}

/// Notices, pushed from Settings and raised from the bar's bell: every notice the app shows now,
/// closed ones too, newest of each priority first, then What's New as its own page sets it, the
/// five newest editions each under its version (`WhatsNewSection`), and after them the way to every
/// one. Opening it counts them seen, the newest edition with them.
struct NoticesView: View {
  let follow: (String) -> Void
  private let store = NoticesStore.shared
  private let whatsNew = WhatsNewStore.shared

  var body: some View {
    let editions = whatsNew.recent
    List {
      ForEach(store.notices) { notice in
        Section {
          NoticeCard(notice: notice, follow: follow)
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets())
        }
      }
      Group {
        // The version to update to first, where the App Store offers one past this build, its way
        // there beneath its features; the version this phone is on says so under its own.
        if let upgrade = whatsNew.upgrade {
          WhatsNewSection(edition: upgrade, open: follow, standing: .upgrade)
        }
        ForEach(editions) { edition in
          WhatsNewSection(
            edition: edition, open: follow,
            standing: WhatsNew.parts(edition.version) == WhatsNew.parts(Bundle.main.shortVersion) ? .current : nil
          )
        }
        // Every edition, after the last shown, where there are more than these: a section of its
        // own at the list's full spacing, apart from the editions, its name in the accent as the
        // way on.
        if whatsNew.editions.count > editions.count {
          Section {
            NavigationLink { WhatsNewView(open: follow) } label: {
              Text("All updates").foregroundStyle(WSTokens.Color.accent)
            }
          }
          .listSectionSpacing(.default)
        }
      }
      .panelRows()
      if store.notices.isEmpty, editions.isEmpty { EmptyState("No notices.").emptyRow() }
    }
    .listStyle(.insetGrouped)
    // The editions a step closer than the list's default, as What's New sets them.
    .listSectionSpacing(.compact)
    .groupedBackground()
    .navigationTitle("Notices")
    .navigationBarTitleDisplayMode(.inline)
    .onAppear { markSeen() }
    .onChange(of: store.notices) { store.markSeen() }
    .onChange(of: whatsNew.newest?.id) { markSeen() }
  }

  private func markSeen() {
    store.markSeen()
    if let edition = whatsNew.newest { whatsNew.markSeen(edition) }
  }
}
