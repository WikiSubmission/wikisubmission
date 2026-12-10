import Observation
import Supabase
import SwiftUI
import WSTokens

/// What's New (docs/Features/whats-new.md): what a version of the app brought, written on the
/// dashboard as an edition of a few features. The five newest this build may see stand in Notices
/// as What's New sets them, the bell's dot on them until the newest is seen, and every one is kept
/// under All updates at their foot. Read from `whats_new_for` with the build's version, which leaves out
/// editions for later versions, and kept on the device so Notices holds them offline. Which
/// version was last seen stays on the device: an edition edited after it was seen is not new again.
@MainActor @Observable
final class WhatsNewStore {
  static let shared = WhatsNewStore()

  struct Feature: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let body: String
    /// An SF Symbol's name, drawn where there is no picture or it does not load.
    let symbol: String
    let imageURL: String?
    /// A page on the site, opened as the app's own screen where it has one.
    let href: String?

    enum CodingKeys: String, CodingKey {
      case id, title, body, symbol, href
      case imageURL = "image_url"
    }
  }

  struct Edition: Codable, Identifiable, Hashable {
    let id: String
    let version: String
    /// A line under the edition's features; empty for none.
    let title: String
    /// Nil for a draft, which the server gives a developer alone.
    let publishedAt: String?
    let features: [Feature]

    enum CodingKeys: String, CodingKey {
      case id, version, title, features
      case publishedAt = "published_at"
    }

    var isDraft: Bool { publishedAt == nil }
  }

  /// Every edition this build may see, the newest version first, a developer's drafts among them.
  private(set) var editions: [Edition]
  /// The published editions for versions past this build's, newest first, for the way to update.
  private(set) var later: [Edition] = []
  /// The version the App Store offers now, so the way to update is offered only for a version the
  /// Store has: an edition is often published before its version is out.
  private(set) var storeVersion: String?
  /// The version of the edition last shown here, or the build's own on a new install.
  private var seen: String?

  private init() {
    let defaults = UserDefaults.standard
    editions = defaults.data(forKey: Preferences.Key.whatsNewEditions)
      .flatMap { try? JSONDecoder().decode([Edition].self, from: $0) } ?? []
    seen = defaults.string(forKey: Preferences.Key.whatsNewSeen)
    // A new install has nothing new to be told: the build it came with counts as seen, so the
    // first dot is for the first update after it. An install from before this was kept has
    // gone through the welcome already, and is shown the newest edition once.
    if seen == nil, !defaults.bool(forKey: Preferences.Key.onboarded) {
      seen = Bundle.main.shortVersion
      defaults.set(seen, forKey: Preferences.Key.whatsNewSeen)
    }
  }

  /// The edition not yet seen, which puts the dot on the bell (`WhatsNew.next`).
  var pending: Edition? { WhatsNew.next(editions, build: Bundle.main.shortVersion, seen: seen) }

  /// The newest edition this build may see, seen or not, which Notices counts seen as it opens.
  var newest: Edition? { WhatsNew.next(editions, build: Bundle.main.shortVersion, seen: nil) }

  /// How many editions Notices holds before the way to every one.
  static let shownInNotices = 5

  /// The editions Notices holds: the newest this build may see, newest first, so someone who
  /// skipped versions still meets what they brought.
  var recent: [Edition] { WhatsNew.recent(editions, build: Bundle.main.shortVersion, count: Self.shownInNotices) }

  /// The edition to update to: the newest published past this build that the App Store offers.
  var upgrade: Edition? {
    guard let storeVersion else { return nil }
    return later.first { !$0.features.isEmpty && !WhatsNew.isNewer($0.version, than: storeVersion) }
  }

  /// Reads the editions once; a failed read keeps what was read last, and the dot waits for the
  /// next read rather than being lost. Asked with no version, so the editions past this build come
  /// too (`later`), for the way to update; everything else keeps to this build's (`editions`).
  func load() async {
    async let store = Self.readStoreVersion()
    let params: [String: AnyJSON] = ["p_platform": .string("ios")]
    guard let read: [Edition] = try? await Backend.client.rpc("whats_new_for", params: params).execute().value
    else { return }
    let build = Bundle.main.shortVersion
    later = read.filter { !$0.isDraft && WhatsNew.isNewer($0.version, than: build) }
    editions = read.filter { !WhatsNew.isNewer($0.version, than: build) }
    storeVersion = await store
    // The drafts are a developer's and are read fresh; only what is published is kept, and only
    // up to this build, which is what Notices and the dot read offline.
    let kept = editions.filter { !$0.isDraft }
    if let data = try? JSONEncoder().encode(kept) {
      UserDefaults.standard.set(data, forKey: Preferences.Key.whatsNewEditions)
    }
  }

  /// An edition was shown, in Notices or under All updates: nothing at or under its version is new.
  func markSeen(_ edition: Edition) {
    guard !edition.isDraft, WhatsNew.isNewer(edition.version, than: seen) else { return }
    seen = edition.version
    UserDefaults.standard.set(edition.version, forKey: Preferences.Key.whatsNewSeen)
  }

  /// All updates showed them all: the newest published one counts as seen.
  func markAllSeen() {
    if let newest = editions.first(where: { !$0.isDraft }) { markSeen(newest) }
  }

  /// The version the App Store offers, from Apple's public lookup by the app's id; nil where it
  /// cannot be read, which offers no way to update.
  private static func readStoreVersion() async -> String? {
    struct Lookup: Decodable {
      struct App: Decodable { let version: String }
      let results: [App]
    }
    guard let url = URL(string: "https://itunes.apple.com/lookup?id=\(AppConfig.appStoreID)") else { return nil }
    var request = URLRequest(url: url)
    request.timeoutInterval = 10
    guard let (data, _) = try? await URLSession.shared.data(for: request),
      let lookup = try? JSONDecoder().decode(Lookup.self, from: data)
    else { return nil }
    return lookup.results.first?.version
  }
}

/// The rules of which edition is new, apart from the store so they are tested alone.
enum WhatsNew {
  /// A version's three numbers, from its leading digits ("4.5" is 4.5.0); nil where it has none.
  static func parts(_ version: String?) -> [Int]? {
    guard let version else { return nil }
    let numbers = version.trimmingCharacters(in: .whitespaces)
      .prefix { $0.isNumber || $0 == "." }
      .split(separator: ".").prefix(3).compactMap { Int($0) }
    guard !numbers.isEmpty else { return nil }
    return numbers + Array(repeating: 0, count: 3 - numbers.count)
  }

  /// Whether a version stands above another; anything stands above none.
  static func isNewer(_ version: String, than other: String?) -> Bool {
    guard let a = parts(version) else { return false }
    guard let b = parts(other) else { return true }
    return a.lexicographicallyPrecedes(b) == false && a != b
  }

  /// The one edition that is new: the newest published one with a feature, at or under the
  /// build's version and above the version last shown (any, where `seen` is nil). Only the
  /// newest, so a reader who skipped three versions is told of one; the rest are in Notices.
  static func next(_ editions: [WhatsNewStore.Edition], build: String, seen: String?) -> WhatsNewStore.Edition? {
    open(editions, build: build, seen: seen).max { isNewer($1.version, than: $0.version) }
  }

  /// The `count` newest editions a build may see, seen or not, newest first.
  static func recent(_ editions: [WhatsNewStore.Edition], build: String, count: Int) -> [WhatsNewStore.Edition] {
    Array(open(editions, build: build, seen: nil).sorted { isNewer($0.version, than: $1.version) }.prefix(count))
  }

  /// The published editions with features, up to the build's own version, past `seen`.
  private static func open(_ editions: [WhatsNewStore.Edition], build: String, seen: String?) -> [WhatsNewStore.Edition] {
    guard let built = parts(build) else { return [] }
    return editions.filter { edition in
      guard !edition.isDraft, !edition.features.isEmpty, let version = parts(edition.version) else { return false }
      return !built.lexicographicallyPrecedes(version) && isNewer(edition.version, than: seen)
    }
  }
}

/// An edition as What's New lists it, in Notices and under All updates: its features as rows under its
/// version, a developer's draft marked, its title beneath where it has one.
struct WhatsNewSection: View {
  let edition: WhatsNewStore.Edition
  let open: (String) -> Void
  /// Where Notices says how the edition stands to this phone: the version it is on, or the one to
  /// update to.
  var standing: Standing?

  enum Standing { case current, upgrade }

  @Environment(\.openURL) private var openURL

  var body: some View {
    Section {
      ForEach(edition.features) { feature in
        WhatsNewFeatureRow(feature: feature, open: open)
      }
      if standing == .upgrade {
        Button {
          openURL(AppConfig.appStoreURL)
        } label: {
          Label("Upgrade to this version", systemImage: "arrow.down.app")
        }
      }
    } header: {
      // The version the phone is on carries the green seal of a thing confirmed after its name.
      HStack(spacing: WSTokens.Space.xs) {
        Text(edition.isDraft ? String(localized: "Version \(edition.version), draft") : String(localized: "Version \(edition.version)"))
        if standing == .current {
          Image(systemName: "checkmark.seal.fill")
            .foregroundStyle(WSTokens.Color.success)
            .accessibilityLabel("You are on this version")
        }
      }
    } footer: {
      if !edition.title.isEmpty { Text(edition.title) }
    }
  }
}

/// A feature: its picture or symbol, its name and its line, and a chevron where it opens a screen.
struct WhatsNewFeatureRow: View {
  let feature: WhatsNewStore.Feature
  /// Opens the feature's screen; nil draws it as words alone.
  var open: ((String) -> Void)?

  /// The path, where the app has a screen for it.
  private var path: String? {
    guard open != nil, let href = feature.href, Route(path: href) != nil else { return nil }
    return href
  }

  var body: some View {
    if let path, let open {
      Button { open(path) } label: { label(leads: true) }
        .cardLink()
        .accessibilityHint("Opens it")
    } else {
      label(leads: false)
        .accessibilityElement(children: .combine)
    }
  }

  private func label(leads: Bool) -> some View {
    HStack(alignment: .top, spacing: WSTokens.Space.md) {
      mark
        .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) {
        Text(feature.title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
        Text(feature.body).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
      }
      .fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
      if leads {
        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(WSTokens.Color.ink3)
          .frame(height: WSTokens.Space.hit)
      }
    }
    .contentShape(Rectangle())
  }

  /// The picture where there is one and it loads, else the symbol.
  @ViewBuilder private var mark: some View {
    if let address = feature.imageURL, let url = URL(string: address), url.scheme == "https" {
      AsyncImage(url: url) { phase in
        if let image = phase.image {
          image.resizable().scaledToFill()
            .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
            .clipShape(RoundedRectangle(cornerRadius: WSTokens.Radius.control, style: .continuous))
        } else {
          symbol
        }
      }
    } else {
      symbol
    }
  }

  /// The symbol by its name, or the sparkle where this system has none by that name: a symbol
  /// newer than the phone's iOS would otherwise draw as nothing. In the accent, as a Settings
  /// row's glyph beside its words (`SettingRow`).
  private var symbol: some View {
    Image(systemName: UIImage(systemName: feature.symbol) == nil ? "sparkles" : feature.symbol)
      .font(.title)
      .foregroundStyle(WSTokens.Color.accent)
  }
}

/// All updates, from the foot of Notices: every edition this build may see, the newest first, each under its
/// version; a developer's drafts stand among them, marked. Opening it counts them as seen.
struct WhatsNewView: View {
  let open: (String) -> Void
  private let store = WhatsNewStore.shared

  var body: some View {
    List {
      // Every row on the panel's tone, alike at every height of the sheet (`panelRows`).
      Group {
        ForEach(store.editions) { edition in
          WhatsNewSection(edition: edition, open: open)
        }
      }
      .panelRows()
    }
    .listStyle(.insetGrouped)
    // The editions a step closer than the list's default, as Notices sets them.
    .listSectionSpacing(.compact)
    .groupedBackground()
    .navigationTitle("What's New")
    .navigationBarTitleDisplayMode(.inline)
    .overlay {
      if store.editions.isEmpty {
        ContentUnavailableView("Nothing Here Yet", systemImage: "sparkles", description: Text("What each update brings is kept here."))
      }
    }
    .task { await store.load() }
    .onAppear { store.markAllSeen() }
  }
}
