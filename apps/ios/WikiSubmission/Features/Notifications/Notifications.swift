import Foundation
import Observation
import Supabase
import UIKit
import UserNotifications

/// What reaches this phone, by the groups the site's Notifications page offers, each a key in
/// `preferences` (`notify.<group or stream>`, the shared contract's `notifications.ts`), in the
/// contract's order (`STREAM_GROUPS`).
enum NotifyGroup: String, CaseIterable, Identifiable {
  case prayer, fasting, day, announcements, account
  var id: Self { self }

  /// The groups the welcome offers as switches. Contributions is an account's alone, so it is no
  /// group of the welcome's.
  static let welcomed: [NotifyGroup] = [.prayer, .fasting, .day, .announcements]

  /// `STREAM_GROUPS` in the contract.
  var title: LocalizedStringResource {
    switch self {
    case .prayer: "Prayer times"
    case .fasting: "Fasting"
    case .day: "Reminders"
    case .announcements: "Announcements"
    case .account: "Contributions"
    }
  }

  var detail: LocalizedStringResource {
    switch self {
    case .prayer: "Before each prayer, at your city's times."
    case .fasting: "Through the month of fasting, for your city."
    case .day: "The day's verse and a few plain words, after dawn."
    case .announcements: "From WikiSubmission, now and then."
    case .account: "What you ask to edit and suggest, and what waits for you to decide."
    }
  }

  var symbol: String {
    switch self {
    case .prayer: "sun.horizon"
    case .fasting: "moon.stars"
    case .day: "text.book.closed"
    case .announcements: "megaphone"
    case .account: "pencil"
    }
  }

  /// Timed for a city; without one nothing of it is sent.
  var needsCity: Bool { self == .prayer || self == .fasting }

  /// The preference keys a switch here sets: a switched group's own key, or each of its streams.
  var keys: [String] {
    switch self {
    case .prayer: ["notify.prayer"]
    case .fasting: ["notify.fasting"]
    case .day: ["notify.day.verse"]
    case .announcements: ["notify.announcements"]
    case .account: ["notify.account"]
    }
  }
}

/// This phone as a device the notify worker sends to: it asks iOS for permission, registers its
/// APNs token (signed in through `register_notification_device`, as a guest through the site's
/// `/api/notifications/devices`, the guest keeping the secret it is given in the keychain), and keeps the person's choices where the backend keeps
/// them: an account's in `preferences`, a guest's and its city on the device's own record. It
/// registers again on every launch, sign-in and sign-out, so the record always says who has it.
///
/// Registering never writes a choice. A choice is written only when the person makes it here, and
/// only what they changed: an account's at once, a guest's once the device has a record to hold it
/// or they sign in, whichever comes first (`pending`, kept across launches). So a change made on the site is never undone by the app
/// opening, and the app's switches start from the account's own.
@MainActor @Observable
final class Notifications {
  static let shared = Notifications()

  /// What is kept in the keychain, which a reinstall keeps; the UserDefaults keys are in
  /// `Preferences.Key`.
  private enum KeychainKey {
    static let secret = "notify.secret"
    /// The record's id, kept in the keychain as well.
    static let device = "notify.device"
  }

  /// The master switch (`MASTER_PREFERENCE`, `notify.all`), kept as its opposite: Pause all
  /// notifications, as the site's page ends. Paused, nothing goes out whatever each group says.
  static let masterKey = "notify.all"

  private(set) var status: UNAuthorizationStatus = .notDetermined
  /// Whether iOS lets the app notify, as last read. Screens read this, never a copy of their own,
  /// so a permission given on one of them, or in iOS Settings, shows on them all.
  var allowed: Bool { [.authorized, .provisional, .ephemeral].contains(status) }
  /// Whether iOS has been asked for the status since the launch.
  @ObservationIgnored private var statusRead = false
  private var token: String?

  /// The path of the notification last tapped, waiting for the app to open it; the app clears it
  /// once the router has it. Kept here, which the delegate and the scene both reach, since a tap
  /// that launches the app cold arrives before any view exists.
  var opened: String?

  /// An announcement last tapped, waiting for the app to show it in full
  /// (`NotificationSheet`); kept here for the same reason as `opened`.
  var notice: OpenedNotification?

  /// The person's choices by group, every group on until they say otherwise. Held here and kept
  /// on the phone as it changes, so every screen that shows them (Settings, the Prayer tab's card)
  /// follows a change made on another; read from the phone once, as the app starts.
  var choices: [NotifyGroup: Bool] = {
    let stored = UserDefaults.standard.dictionary(forKey: Preferences.Key.notifyChoices) as? [String: Bool] ?? [:]
    return Dictionary(uniqueKeysWithValues: NotifyGroup.allCases.map { ($0, stored[$0.rawValue] ?? true) })
  }() {
    didSet {
      UserDefaults.standard.set(Dictionary(uniqueKeysWithValues: choices.map { ($0.key.rawValue, $0.value) }), forKey: Preferences.Key.notifyChoices)
    }
  }

  /// The app's own sounds (`NOTIFICATION_SOUNDS` in the contract), each bundled as `<id>.caf`, kept
  /// as `notify.sound`; none chosen is the system's sound.
  static let sounds: [(id: String, title: LocalizedStringResource)] = [
    ("brass-chime", "Brass chime"), ("courtyard-bell", "Courtyard bell"), ("gentle-daf", "Gentle daf"),
    ("lantern-bells", "Lantern bells"), ("oud-and-bells", "Oud and bells"), ("oud-reminder", "Oud reminder"),
  ]
  static let soundKey = "notify.sound"

  /// The sound chosen, or nil for the system's; held and kept as `choices` is.
  var sound: String? = UserDefaults.standard.string(forKey: Preferences.Key.notifySound) {
    didSet { UserDefaults.standard.set(sound, forKey: Preferences.Key.notifySound) }
  }

  /// A sound chosen here: kept on the phone and written where the backend keeps it. The system's
  /// is written as `default`, which names no sound of the app's.
  func set(sound id: String?) async {
    sound = id
    await write(Self.soundKey, .string(id ?? "default"))
  }

  /// The streams of the Reminders group, each its own switch on the site's page, with its glyph.
  static let reminderStreams: [(key: String, title: LocalizedStringResource, symbol: String)] = [
    ("notify.day.verse", "Daily verse", "text.book.closed"),
  ]
  /// News of the account's own contributions (the contract's `account` stream, its group of one):
  /// a request's or a suggestion's answer, and for deciders one waiting. A switch for an account alone, since
  /// a guest has no access to hear of, so it is no group of the welcome's.
  static let accountStream: (key: String, title: LocalizedStringResource, symbol: String) = (
    "notify.account", "Contributions", "pencil"
  )
  /// Minutes before a prayer its reminder comes (`PRAYER_LEADS`), kept as `notify.prayer.lead`.
  static let leads = [0, 5, 10, 15, 30]
  static let leadKey = "notify.prayer.lead"
  /// The afternoon at the midpoint (`MIDPOINT_PREFERENCE`): no notification's own switch, but
  /// kept where the switches are, an account's preferences or a guest device's settings, so the
  /// reminders are timed by it.
  static let midpointKey = "practice.midpoint"

  /// The streams off until turned on (`default: false` in the contract), as `ContractTests` holds
  /// them to it: sunrise, which the app never switches alone (the prayer group's key covers it) and
  /// the planner leaves off until it is asked for.
  static let offByDefault: Set<String> = ["notify.sunrise"]

  /// A stream's own switch, as turned here or by default; the group's switch stands over it.
  func stream(_ key: String) -> Bool {
    (UserDefaults.standard.dictionary(forKey: Preferences.Key.notifyStreams) as? [String: Bool])?[key]
      ?? !Self.offByDefault.contains(key)
  }

  /// Minutes before each prayer its notice comes; held and kept as `choices` is.
  var lead: Int = UserDefaults.standard.object(forKey: Preferences.Key.notifyLead) as? Int ?? 10 {
    didSet { UserDefaults.standard.set(lead, forKey: Preferences.Key.notifyLead) }
  }

  /// A stream turned here, or the lead chosen: kept on the phone and written where the backend
  /// keeps it, at once for an account, with the device's record for a guest.
  func set(stream key: String, on: Bool) async {
    var streams = UserDefaults.standard.dictionary(forKey: Preferences.Key.notifyStreams) as? [String: Bool] ?? [:]
    streams[key] = on
    UserDefaults.standard.set(streams, forKey: Preferences.Key.notifyStreams)
    await write(key, .bool(on))
  }

  /// An account's kind of email turned on or off, written at once (`email.` in `preferences`):
  /// whether it was saved, so the switch can go back where it was not, rather than showing an
  /// opt-out the account does not have.
  func set(email key: String, on: Bool) async -> Bool {
    do {
      _ = try await Backend.client.rpc("set_preference", params: ["p_key": AnyJSON.string(key), "p_value": .bool(on)]).execute()
      return true
    } catch {
      return false
    }
  }

  /// An account's own choices of email, by key; nil for a guest or when they cannot be read.
  func readEmails() async -> [String: Bool]? {
    guard let id = try? await Backend.client.auth.session.user.id else { return nil }
    let rows: [PreferenceRow]? = try? await Backend.client.from("preferences")
      .select("key, value").eq("user_id", value: id).like("key", pattern: "email.%")
      .execute().value
    guard let rows else { return nil }
    var chosen: [String: Bool] = [:]
    for row in rows { if case .bool(let on) = row.value { chosen[row.key] = on } }
    return chosen
  }

  func set(lead minutes: Int) async {
    lead = minutes
    await write(Self.leadKey, .integer(minutes))
  }

  /// Whether everything is paused, as last known here; the account's own is read with its groups.
  /// Held and kept as `choices` is, so a pause made in Settings shows on the Prayer tab at once,
  /// and a resume made there shows in Settings.
  var paused: Bool = UserDefaults.standard.bool(forKey: Preferences.Key.notifyPaused) {
    didSet { UserDefaults.standard.set(paused, forKey: Preferences.Key.notifyPaused) }
  }

  /// Pause all notifications turned here: kept on the phone and written as the master switch's
  /// opposite, at once for an account, with the device's record for a guest.
  func set(paused: Bool) async {
    self.paused = paused
    await write(Self.masterKey, .bool(!paused))
  }

  private func write(_ key: String, _ value: AnyJSON) async {
    if (try? await Backend.client.auth.session) != nil {
      do {
        _ = try await Backend.client.rpc("set_preference", params: ["p_key": AnyJSON.string(key), "p_value": value]).execute()
      } catch {
        // Not reached: the key waits, and `saveChoices` sends what the phone holds for it.
        pendingStreams.insert(key)
      }
    } else {
      pendingStreams.insert(key)
      await saveChoices()
    }
  }

  /// The streams, lead, sound and pause changed here that the backend does not have yet: a
  /// guest's, waiting for the device's record or the account signed in to, and an account's whose
  /// write failed.
  private var pendingStreams: Set<String> {
    get { Set(UserDefaults.standard.stringArray(forKey: Preferences.Key.notifyPendingStreams) ?? []) }
    set { UserDefaults.standard.set(Array(newValue), forKey: Preferences.Key.notifyPendingStreams) }
  }

  private struct PreferenceRow: Decodable { let key: String; let value: AnyJSON }

  /// The account's `notify.` preferences, in one read; nil for a guest or when they cannot be read.
  private func accountRows() async -> [PreferenceRow]? {
    guard let id = try? await Backend.client.auth.session.user.id else { return nil }
    // A guest's choices still waiting go first, so reading the account never undoes them.
    await saveChoices()
    let rows: [PreferenceRow]? = try? await Backend.client.from("preferences")
      .select("key, value").eq("user_id", value: id)
      .or("key.like.notify.%,key.eq.\(Self.midpointKey)")
      .execute().value
    return rows
  }

  /// The account's groups, pause, streams, lead and sound from one read, landing here; its
  /// streams, or nil for a guest or when they cannot be read.
  func readAccount() async -> [String: Bool]? {
    guard let rows = await accountRows() else { return nil }
    // The afternoon's method comes down with the rest; no row is the standard method.
    let midpoint = rows.contains { $0.key == Self.midpointKey && $0.value.boolValue == true }
    if LocalStore.shared.contents.midpoint != midpoint { LocalStore.shared.update { $0.midpoint = midpoint } }
    let switches = rows.filter { $0.key != Self.midpointKey }
    applyChoices(switches)
    return applyStreams(switches)
  }

  /// The account's streams, lead and sound, from its rows.
  private func applyStreams(_ rows: [PreferenceRow]) -> [String: Bool] {
    var streams: [String: Bool] = [:]
    var lead = 10
    var chosen: String?
    for row in rows {
      if case .bool(let on) = row.value { streams[row.key] = on }
      if row.key == Self.leadKey, let minutes = row.value.intValue, Self.leads.contains(minutes) { lead = minutes }
      if row.key == Self.soundKey, let id = row.value.stringValue, Self.sounds.contains(where: { $0.id == id }) { chosen = id }
    }
    UserDefaults.standard.set(streams, forKey: Preferences.Key.notifyStreams)
    self.lead = lead
    sound = chosen
    return streams
  }

  /// The groups the person changed here that the backend does not have yet: a guest's, waiting
  /// for the device's record or the account signed in to, and an account's whose write failed.
  private var pending: Set<NotifyGroup> {
    get { Set((UserDefaults.standard.stringArray(forKey: Preferences.Key.notifyPending) ?? []).compactMap(NotifyGroup.init)) }
    set { UserDefaults.standard.set(newValue.map(\.rawValue), forKey: Preferences.Key.notifyPending) }
  }

  /// The person's choices from here: kept on the phone, and written where the backend keeps them,
  /// only the groups in `changed`.
  func choose(_ choices: [NotifyGroup: Bool], changed: Set<NotifyGroup>) async {
    self.choices = choices
    guard !changed.isEmpty else { return }
    pending.formUnion(changed)
    await saveChoices()
  }

  /// The account's switches by group, from its preferences, each group on where nothing is stored,
  /// as the contract's defaults are, and whether everything is paused, which stands over them as
  /// the site's page has it rather than folding into each; nil for a guest or when they cannot
  /// be read.
  func accountChoices() async -> (choices: [NotifyGroup: Bool], paused: Bool)? {
    guard let rows = await accountRows() else { return nil }
    return applyChoices(rows)
  }

  @discardableResult
  private func applyChoices(_ rows: [PreferenceRow]) -> (choices: [NotifyGroup: Bool], paused: Bool) {
    let stored = Dictionary(rows.compactMap { row -> (String, Bool)? in
      if case .bool(let on) = row.value { return (row.key, on) } else { return nil }
    }, uniquingKeysWith: { a, _ in a })
    let paused = !(stored[Self.masterKey] ?? true)
    self.paused = paused
    let choices = Dictionary(uniqueKeysWithValues: NotifyGroup.allCases.map { group in
      (group, group.keys.contains { stored[$0] ?? !Self.offByDefault.contains($0) })
    })
    self.choices = choices
    return (choices, paused)
  }

  func refreshStatus() async {
    status = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
    statusRead = true
  }

  /// The app back in front: what iOS allows is read again, since iOS Settings may have changed it,
  /// and a permission given there registers the phone now rather than at the next launch. The
  /// launch's own reading is `renew`'s.
  func returned() async {
    guard statusRead else { return }
    let was = allowed
    await refreshStatus()
    if allowed, !was { await renew() }
  }

  /// Allow notifications, pressed: iOS's question while it can still be asked, and iOS Settings
  /// once it was refused. A refusal given to the question itself is an answer, and leads nowhere.
  func allow() async {
    await refreshStatus()
    guard status == .denied else {
      _ = await requestPermission()
      return
    }
    if let url = URL(string: UIApplication.openSettingsURLString) { await UIApplication.shared.open(url) }
  }

  /// Asks iOS, and on a yes asks APNs for the token, which arrives through the app delegate.
  func requestPermission() async -> Bool {
    let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])) ?? false
    await refreshStatus()
    if granted { UIApplication.shared.registerForRemoteNotifications() }
    return granted
  }

  /// On launch, and whenever who is signed in changes: ask for the token again if allowed.
  func renew() async {
    // Signed in, a guest's waiting choices reach the account whether or not iOS allows them.
    if (try? await Backend.client.auth.session) != nil { await saveChoices() }
    await refreshStatus()
    guard allowed else { return }
    if let token { await register(token: token) } else { UIApplication.shared.registerForRemoteNotifications() }
  }

  func received(token data: Data) {
    let token = data.map { String(format: "%02x", $0) }.joined()
    self.token = token
    Task { await register(token: token) }
  }

  private struct Registered: Decodable { let id: String; let secret: String? }

  private func register(token: String) async {
    // The signed entitlement's environment, which project.yml sets by configuration too.
    #if DEBUG
    let environment = "sandbox"
    #else
    let environment = "production"
    #endif
    let fields: [String: AnyJSON] = [
      "kind": .string("apns"),
      "address": .string(token),
      "label": .string(UIDevice.current.model),
      "environment": .string(environment),
      "app_version": .string(Bundle.main.version),
      "locale": .string(Locale.current.identifier),
      "hour12": .bool(DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: .current)?.contains("a") ?? true),
      // The record's id lives in the keychain with the secret, which outlives a reinstall, so a
      // reinstalled app proves the record it had and rotates its token rather than opening a new
      // row and leaving the old one behind, muted, on the dashboard.
      "device": (UserDefaults.standard.string(forKey: Preferences.Key.notifyDevice) ?? Keychain.read(KeychainKey.device)).map(AnyJSON.string) ?? .null,
      "secret": Keychain.read(KeychainKey.secret).map(AnyJSON.string) ?? .null,
    ]
    // Signed in, the account registers its own device with the database; a guest's goes through
    // the site, which limits each caller, since the database no longer takes one from anon.
    let registered: Registered?
    if (try? await Backend.client.auth.session) != nil {
      registered = try? await Backend.client
        .rpc("register_notification_device", params: Dictionary(uniqueKeysWithValues: fields.map { ("p_\($0.key)", $0.value) }))
        .execute().value
    } else {
      registered = await registerAsGuest(fields)
    }
    guard let registered else { return }
    UserDefaults.standard.set(registered.id, forKey: Preferences.Key.notifyDevice)
    Keychain.write(registered.id, for: KeychainKey.device)
    if let secret = registered.secret { Keychain.write(secret, for: KeychainKey.secret) }
    // Only what the person chose here and the backend has not had yet.
    await saveChoices()
  }

  /// A guest's registration through the site's `/api/notifications/devices`, which takes the
  /// database's fields without their `p_`.
  private func registerAsGuest(_ fields: [String: AnyJSON]) async -> Registered? {
    let body = fields.filter { if case .null = $0.value { false } else { true } }
    var request = URLRequest(url: AppConfig.siteURL.appending(path: "api/notifications/devices"))
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "content-type")
    guard let encoded = try? JSONEncoder().encode(body),
          let answer = try? await URLSession.shared.upload(for: request, from: encoded),
          (answer.1 as? HTTPURLResponse)?.statusCode == 200
    else { return nil }
    return try? JSONDecoder().decode(Registered.self, from: answer.0)
  }

  /// A key to send where the backend keeps it once it can: from the old app's sweep, before the
  /// device has a record (`LegacyMigration`).
  static func queue(_ key: String) {
    var keys = Set(UserDefaults.standard.stringArray(forKey: Preferences.Key.notifyPendingStreams) ?? [])
    keys.insert(key)
    UserDefaults.standard.set(Array(keys), forKey: Preferences.Key.notifyPendingStreams)
  }

  /// Sets the afternoon at the midpoint, or back to the standard method, on the phone at once and
  /// where the reminders read it after: the account's preferences, or with a guest device's other
  /// settings, waiting with them where there is no connection.
  func setMidpoint(_ on: Bool) async {
    LocalStore.shared.update { $0.midpoint = on }
    pendingStreams.insert(Self.midpointKey)
    await saveChoices()
  }

  /// The groups in `pending` and the keys in `pendingStreams`, where the backend keeps them: an
  /// account's preferences, or a guest device's own settings and its city. Each is cleared only
  /// once written, so what failed is sent again the next time this runs. A guest's city changed
  /// or removed since the record last had it (`Session.placePending`) is reason enough to write.
  func saveChoices() async {
    let changed = pending
    let changedStreams = pendingStreams
    let placeWaits = Session.placePending
    guard !changed.isEmpty || !changedStreams.isEmpty || placeWaits else { return }
    if (try? await Backend.client.auth.session) != nil {
      // Signed in, the choices still waiting go to the account: the groups, then each stream,
      // the lead, the sound and the pause. An account's city is `Session`'s to send.
      for group in changed {
        var written = true
        for key in group.keys {
          let sent = try? await Backend.client.rpc(
            "set_preference", params: ["p_key": AnyJSON.string(key), "p_value": AnyJSON.bool(groupValue(group, key))]
          ).execute()
          if sent == nil { written = false }
        }
        if written { pending.remove(group) }
      }
      for key in changedStreams {
        let sent = try? await Backend.client.rpc(
          "set_preference", params: ["p_key": AnyJSON.string(key), "p_value": kept(key)]
        ).execute()
        if sent != nil { pendingStreams.remove(key) }
      }
      return
    }
    // A guest's device holds all its switches together, so they go as one: the master switch,
    // each group's keys, each stream's own switch under its group, the prayer lead and the sound. A guest
    // turning a switch here means the device, left muted by a sign-out, takes notifications again.
    var settings: [String: AnyJSON] = [Self.masterKey: .bool(!paused)]
    for (group, on) in choices {
      for key in group.keys { settings[key] = .bool(on && stream(key)) }
    }
    settings[Self.leadKey] = .integer(lead)
    settings[Self.soundKey] = .string(sound ?? "default")
    settings[Self.midpointKey] = .bool(LocalStore.shared.contents.midpoint)
    guard let device = UserDefaults.standard.string(forKey: Preferences.Key.notifyDevice) else { return }
    var params: [String: AnyJSON] = [
      "p_device": .string(device),
      "p_secret": Keychain.read(KeychainKey.secret).map(AnyJSON.string) ?? .null,
      "p_enabled": .bool(true),
      "p_settings": .object(settings),
    ]
    let place = LocalStore.shared.contents.place
    if let place {
      params["p_place"] = .object([
        "label": .string(place.label), "latitude": .double(place.latitude),
        "longitude": .double(place.longitude), "timeZone": .string(place.timeZone),
      ])
    } else if placeWaits {
      // A city removed here leaves the record too, so nothing is timed for it any more.
      params["p_forget_place"] = .bool(true)
    }
    if (try? await Backend.client.rpc("set_notification_device", params: params).execute()) != nil {
      pending.subtract(changed)
      pendingStreams.subtract(changedStreams)
      // A city changed again while this one was on its way still waits.
      if placeWaits, LocalStore.shared.contents.place == place { Session.placePending = false }
    }
  }

  /// What a group's switch writes for one of its keys: the switch itself, but for a stream off
  /// until turned on, which a group turned on (Reminders in the welcome) never turns on with it.
  private func groupValue(_ group: NotifyGroup, _ key: String) -> Bool {
    let on = choices[group] ?? true
    return Self.offByDefault.contains(key) ? on && stream(key) : on
  }

  /// What the phone holds for a key `pendingStreams` names, as the account keeps it. A stream
  /// is on only while its group is, as a guest's device has it.
  private func kept(_ key: String) -> AnyJSON {
    switch key {
    case Self.masterKey: .bool(!paused)
    case Self.leadKey: .integer(lead)
    case Self.soundKey: .string(sound ?? "default")
    case Self.midpointKey: .bool(LocalStore.shared.contents.midpoint)
    default: .bool(stream(key) && (NotifyGroup.allCases.first { $0.keys.contains(key) }.map { choices[$0] ?? true } ?? true))
    }
  }
}

/// The app's delegate, for what only UIKit hands over: the APNs token, a notification shown or
/// tapped, and the downloads the system ran while the app was away. It is the notification center's delegate from launch, so a tap that starts the app
/// cold is delivered too.
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
  func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    UNUserNotificationCenter.current().delegate = self
    // The downloads the system carried on while the app was closed, found again with their progress.
    Task { await Downloads.shared.restore() }
    return true
  }

  /// The system wakes the app as its downloads end while it is away: the session is made again
  /// under its name to hear them (`BackgroundDownloads`), and the handler called once all are told.
  func application(
    _ application: UIApplication, handleEventsForBackgroundURLSession identifier: String,
    completionHandler: @escaping () -> Void
  ) {
    guard identifier == BackgroundDownloads.identifier else { return completionHandler() }
    Downloads.shared.finishedEvents = completionHandler
    _ = BackgroundDownloads.session
  }

  /// A phone turns upright and on either side, as the app's own settings say, never upside down;
  /// an iPad turns every way. A video full screen asks for its side (`Turning`).
  func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
    MainActor.assumeIsolated {
      UIDevice.current.userInterfaceIdiom == .pad ? .all : .allButUpsideDown
    }
  }

  func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
    MainActor.assumeIsolated { Notifications.shared.received(token: deviceToken) }
  }

  /// A notification arriving while the app is open shows as it would closed: a banner, in the
  /// list, with its sound. The center calls on its own queue, so these stay off the main actor.
  nonisolated func userNotificationCenter(
    _ center: UNUserNotificationCenter, willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    completionHandler([.banner, .list, .sound])
  }

  /// A tap. An announcement opens in full in a sheet, with its call to action
  /// (`OpenedNotification`); anything else hands the path the worker put beside the alert (`path`,
  /// a path on the site or nothing) to the app to open where it belongs: the day's verse the Daily
  /// reading, a prayer or a fast its tab, news of edit access the community or Permissions (`Route.access`).
  nonisolated func userNotificationCenter(
    _ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    guard response.actionIdentifier == UNNotificationDefaultActionIdentifier else {
      completionHandler()
      return
    }
    let content = response.notification.request.content
    let path = (content.userInfo["path"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    if let stream = content.userInfo["stream"] as? String, OpenedNotification.streams.contains(stream) {
      let opened = OpenedNotification(
        stream: stream, title: content.title, body: content.body,
        link: path, actionLabel: (content.userInfo["action"] as? String).flatMap { $0.isEmpty ? nil : $0 }
      )
      Task { @MainActor in Notifications.shared.notice = opened }
    } else if let path {
      Task { @MainActor in Notifications.shared.opened = path }
    }
    completionHandler()
  }
}

