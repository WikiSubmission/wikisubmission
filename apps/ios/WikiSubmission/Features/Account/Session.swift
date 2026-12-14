import AuthenticationServices
import CoreLocation
import CryptoKit
import Foundation
import Observation
import Supabase
import UIKit

/// `profiles`, the columns the app shows. The role is read here and compared by rank, never as a
/// string (`ROLES` in `packages/db`).
struct Profile: Decodable {
  let displayName: String?
  let email: String?
  /// The sign-in provider's picture, which stands where no picture was chosen.
  let avatarURL: URL?
  /// The picture chosen in the app or on the site: an object in the public `avatars` bucket,
  /// `<user id>/<name>.<png|jpg|webp>`. Optional to decode, so a database without the column
  /// still gives a profile.
  let avatarPath: String?
  /// What the editor made the chosen picture from, so it reopens on the same tone and letters;
  /// none for a photo or no choice.
  let avatarStyle: AvatarStyle?
  /// A key of `Religion`, as given, or none yet.
  let religion: String?
  /// The physical community, a Submitter's alone.
  let communityID: String?
  let role: Role
  /// When the account began, as the site's member card says it ("Since").
  let createdAt: Date?

  /// The picture shown everywhere, as the site picks it: the one chosen, else the provider's,
  /// else none, where the monogram stands.
  var pictureURL: URL? {
    if let avatarPath, !avatarPath.isEmpty { return Backend.publicURL(bucket: "avatars", path: avatarPath) }
    return avatarURL
  }

  /// In rank order, lowest first, as `app_role` holds them; `roles.test.mjs` in `packages/db`
  /// holds this list to the enum.
  enum Role: String, Decodable, Comparable, CaseIterable {
    case member, contributor, developer, admin, board
    static func < (a: Role, b: Role) -> Bool {
      allCases.firstIndex(of: a)! < allCases.firstIndex(of: b)!
    }

    /// The role as it is said to the person who holds it.
    var title: String {
      switch self {
      case .member: String(localized: "Member")
      case .contributor: String(localized: "Contributor")
      case .developer: String(localized: "Developer")
      case .admin: String(localized: "Admin")
      case .board: String(localized: "Board")
      }
    }

    /// A role this build does not know, added later, reads as member, the least, rather than
    /// failing the whole profile.
    init(from decoder: Decoder) throws {
      self = Role(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .member
    }
  }

  enum CodingKeys: String, CodingKey {
    case email, role
    case displayName = "display_name"
    case avatarURL = "avatar_url"
    case avatarPath = "avatar_path"
    case avatarStyle = "avatar_style"
    case religion
    case communityID = "community_id"
    case createdAt = "created_at"
  }
}

/// Who is signed in, if anyone. Supabase Auth keeps the session in the keychain and refreshes it;
/// this follows its changes. Apple and Google are the ways in here; the site's passkeys are not in
/// the app.
///
/// Signing in brings the account down: its profile, its city for prayer times, its music
/// favorites, each a step whose progress the arrival screen shows (`ArrivalView`). A sign-in made
/// here (`signedIn`) raises that screen; a session already on the phone at launch syncs quietly.
@MainActor @Observable
final class Session {
  private(set) var user: User?
  private(set) var profile: Profile?
  private(set) var error: String?
  /// True from a sign-in made in the app until the person continues from the arrival screen.
  private(set) var arriving = false
  private(set) var steps = SyncStep.Kind.allCases.map { SyncStep(kind: $0) }
  /// Apple sends the name only on the first sign-in; the greeting takes it while it is here.
  private var givenName: String?

  var synced: Bool { steps.allSatisfy(\.state.isSettled) }

  /// The name the greeting uses: Apple's given name, else the profile's first word, else what
  /// Google sent. Never the email's own name, which a profile takes when a provider sent none
  /// (Apple's private relay among them), since that is an address, not a name.
  var firstName: String? {
    if let givenName, !givenName.isEmpty { return givenName }
    let local = (profile?.email ?? user?.email)?.split(separator: "@").first.map(String.init)
    if let display = profile?.displayName, display != local, let name = display.split(separator: " ").first {
      return String(name)
    }
    for key in ["given_name", "full_name", "name"] {
      if case .string(let value)? = user?.userMetadata[key], let first = value.split(separator: " ").first {
        return String(first)
      }
    }
    return nil
  }

  func start() async {
    // Apple says so when the person stops using Apple with the app while it runs.
    let revoked = NotificationCenter.default.addObserver(
      forName: ASAuthorizationAppleIDProvider.credentialRevokedNotification, object: nil, queue: .main
    ) { [weak self] _ in
      MainActor.assumeIsolated {
        guard let self else { return }
        Task { await self.signOutIfAppleLetGo() }
      }
    }
    defer { NotificationCenter.default.removeObserver(revoked) }
    for await (event, session) in Backend.client.auth.authStateChanges {
      user = session?.user
      // Whose private copies are read and written from here (`Kept.Owner`).
      Kept.own(session?.user.id)
      switch event {
      case .signedOut:
        profile = nil
        givenName = nil
        arriving = false
        steps = SyncStep.Kind.allCases.map { SyncStep(kind: $0) }
        // A city change still waiting was the account's; left marked, it would go to the device's
        // record and turn on a device the sign-out muted.
        Self.placePending = false
        // The account's bookmarks and favorites leave with it, as the site's do; the next person
        // starts clean.
        Bookmarks.clear()
        Favorites.clear()
        Kept.forgetAccount()
        History.shared.signedOut()
      case .signedIn:
        arriving = true
        // A guest's city waiting for a device record waits no longer: the account's city holds
        // from here, as on the site.
        Self.placePending = false
        await sync(paced: true)
        Task { await reportApp() }
        // A guest's history goes up to the account, then the account's comes down.
        if let id = user?.id { Task { await History.shared.signedIn(user: id) } }
      case .initialSession where user != nil:
        // The profile kept at the last sync, so the account shows at once and with no connection.
        if profile == nil { profile = Kept.held(Profile.self, Self.profileCopy, account: true) }
        // A session kept from before, whose Apple sign-in may have been let go since.
        if await signOutIfAppleLetGo() { break }
        await sync(paced: false)
        Task { await reportApp() }
        if let id = user?.id { Task { await History.shared.signedIn(user: id) } }
      default:
        break
      }
    }
  }

  func finishArrival() { arriving = false }

  /// A connection back: the account is synced again where the last sync missed a step or a
  /// bookmark, favorite or city changed since is still waiting, rather than at the next launch.
  /// A guest's city still waiting goes to the device's record.
  func reconnected() async {
    guard user != nil else {
      await sendPlace()
      return
    }
    guard !arriving, synced else { return }
    let missed = steps.contains { $0.state == .failed }
    guard missed || !Bookmarks.pending.isEmpty || !Favorites.pending.isEmpty || Self.placePending else { return }
    await sync(paced: false)
  }

  func atLeast(_ role: Profile.Role) -> Bool { (profile?.role ?? .member) >= role && user != nil }

  // MARK: Sign in with Apple

  private var nonce: String?

  /// The request Apple's button makes: a fresh nonce, whose hash Apple signs into the token.
  func prepare(_ request: ASAuthorizationAppleIDRequest) {
    let raw = Self.randomNonce()
    nonce = raw
    request.requestedScopes = [.fullName, .email]
    request.nonce = SHA256.hash(data: Data(raw.utf8)).map { String(format: "%02x", $0) }.joined()
  }

  func complete(_ result: Result<ASAuthorization, Error>) async {
    error = nil
    switch result {
    case .failure(let failure):
      if (failure as? ASAuthorizationError)?.code != .canceled { error = failure.localizedDescription }
    case .success(let authorization):
      guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
        let token = credential.identityToken.flatMap({ String(data: $0, encoding: .utf8) }),
        let nonce
      else {
        error = String(localized: "Apple did not return a sign-in token.")
        return
      }
      givenName = credential.fullName?.givenName
      do {
        let signedIn = try await Backend.client.auth.signInWithIdToken(
          credentials: .init(provider: .apple, idToken: token, nonce: nonce)
        )
        // Apple sends the name only the first time; keep it while it is here.
        if let name = credential.fullName, let full = PersonNameComponentsFormatter().string(for: name), !full.isEmpty {
          try? await patchProfile(of: signedIn.user.id, ["display_name": .string(full)])
        }
      } catch {
        self.error = error.localizedDescription
      }
    }
  }

  /// Signs out an account that signs in with Apple once the person has stopped using Apple with
  /// the app (Settings, Apple ID, Sign in with Apple), as Apple asks. Revoked always signs out; not
  /// found only when Apple is the account's only way in, since an account that also has Google may
  /// have been signed in here with Google and never with Apple. True when it signed out.
  @discardableResult
  func signOutIfAppleLetGo() async -> Bool {
    guard let identities = user?.identities, let apple = identities.first(where: { $0.provider == "apple" }) else {
      return false
    }
    let appleID = apple.identityData?["sub"]?.stringValue ?? apple.id
    let state = await withCheckedContinuation { (continuation: CheckedContinuation<ASAuthorizationAppleIDProvider.CredentialState?, Never>) in
      ASAuthorizationAppleIDProvider().getCredentialState(forUserID: appleID) { @Sendable state, error in
        continuation.resume(returning: error == nil ? state : nil)
      }
    }
    let onlyApple = identities.allSatisfy { $0.provider == "apple" }
    guard state == .revoked || (state == .notFound && onlyApple) else { return false }
    await signOut()
    return true
  }

  // MARK: Google

  /// Google through Auth in the system's browser sheet, back to `AppConfig.authCallback`.
  func signInWithGoogle() async {
    error = nil
    do {
      _ = try await Backend.client.auth.signInWithOAuth(provider: .google, redirectTo: AppConfig.authCallback)
    } catch {
      if (error as? ASWebAuthenticationSessionError)?.code != .canceledLogin {
        self.error = String(localized: "Could not reach Google. Try again.")
      }
    }
  }

  // MARK: Religion and community

  /// Whether the profile has come in, or could not, since sign-in: what the gate waits on before it
  /// knows whether to ask for a religion.
  var profileSettled: Bool {
    profile != nil || (steps.first { $0.kind == .profile }?.state.isSettled ?? false)
  }

  /// The religion, given through `set_religion`. Leaving Submitter leaves a community, as the
  /// database does.
  func setReligion(_ religion: Religion) async throws {
    try await Backend.client.rpc(
      "set_religion", params: ["p_religion": AnyJSON.string(religion.rawValue)]
    ).execute()
    try await reloadProfile()
  }

  /// Tells the account which version of the app this is, in its metadata beside the other
  /// platforms' (`app: { ios: "4.5" }`), so the dashboard and a notice's audience can tell it
  /// whether or not notifications are on. Written only when it differs, so once per update; a
  /// failed write is tried again at the next launch.
  private func reportApp() async {
    guard let user else { return }
    let current = Bundle.main.shortVersion
    var app: [String: AnyJSON] = [:]
    if case .object(let reported)? = user.userMetadata["app"] { app = reported }
    if case .string(let known)? = app["ios"], known == current { return }
    app["ios"] = .string(current)
    _ = try? await Backend.client.auth.update(user: UserAttributes(data: ["app": .object(app)]))
  }

  /// The name as the site keeps it, through `set_member`'s patch.
  func setDisplayName(_ name: String) async throws {
    guard let me = user?.id else { return }
    try await patchProfile(of: me, ["display_name": .string(name)])
    try await reloadProfile()
  }

  /// No religion given, which leaves a community too, as the database does.
  func removeReligion() async throws {
    _ = try await Backend.client.rpc("remove_religion").execute()
    try await reloadProfile()
  }

  /// The person's own community, or none, through `set_member` as the site's community row sets it.
  func setCommunity(_ id: String?) async throws {
    guard let me = user?.id else { return }
    try await patchProfile(of: me, ["community_id": id.map(AnyJSON.string) ?? .null])
    try await reloadProfile()
  }

  /// Changes the account's own profile through `set_member`, as the site's settings do: only the
  /// columns in `patch`.
  private func patchProfile(of id: UUID, _ patch: [String: AnyJSON]) async throws {
    try await Backend.client.rpc(
      "set_member",
      params: ["p_target": AnyJSON.string(id.uuidString.lowercased()), "p_patch": AnyJSON.object(patch)]
    ).execute()
  }

  private func reloadProfile() async throws { _ = try await syncProfile() }

  // MARK: Picture

  /// Keeps a new picture: the file goes up under the account's own folder with a new name each
  /// time, so no cache holds the old one, then `set_avatar` points the profile at it and hands back
  /// the path it replaced, whose file goes. A file left behind by a failed removal costs only
  /// space, so that failure is not the person's.
  func setAvatar(_ data: Data, kind: AvatarFile, style: AvatarStyle?) async throws {
    guard let me = user?.id else { return }
    let path = "\(me.uuidString.lowercased())/\(UUID().uuidString.lowercased()).\(kind.ext)"
    let bucket = Backend.client.storage.from("avatars")
    _ = try await bucket.upload(path, data: data, options: FileOptions(cacheControl: "31536000", contentType: kind.contentType))
    var params: [String: AnyJSON] = ["p_path": .string(path), "p_style": .null]
    if let style {
      params["p_style"] = .object(["tone": .string(style.tone.rawValue), "letters": .string(style.letters.rawValue)])
    }
    let previous: String?
    do {
      previous = try await Self.previousPath(Backend.client.rpc("set_avatar", params: params).execute().data)
    } catch {
      // The profile never took the file, so it goes now rather than wait for a sweep.
      _ = try? await bucket.remove(paths: [path])
      throw error
    }
    if let previous, previous != path { _ = try? await bucket.remove(paths: [previous]) }
    try await reloadProfile()
  }

  /// Goes back to the provider's picture or the monogram, through `clear_avatar`, and removes the
  /// file that was chosen.
  func clearAvatar() async throws {
    let data = try await Backend.client.rpc("clear_avatar").execute().data
    if let previous = Self.previousPath(data) {
      _ = try? await Backend.client.storage.from("avatars").remove(paths: [previous])
    }
    try await reloadProfile()
  }

  /// The path an avatar call returns, the JSON string or null; anything else reads as none, since
  /// the profile has changed by then and only the old file's removal hangs on it.
  private static func previousPath(_ data: Data) -> String? {
    let decoded: String?? = try? JSONDecoder().decode(String?.self, from: data)
    guard let path = decoded ?? nil, !path.isEmpty else { return nil }
    return path
  }

  /// Deletes the account and everything the site keeps for it, through the site's
  /// `/api/account/delete`. An account that signs in with Apple asks Apple once more first, for a
  /// code the site trades to revoke the app's Apple link, as Apple asks of an app that deletes
  /// accounts. Then ends this phone's session, which Auth now refuses and the SDK clears
  /// regardless. Throws `CancellationError` when Apple's sheet is closed, and
  /// `AccountDeletionRefused` with the site's words when the site refuses (the last admin).
  func deleteAccount() async throws {
    let token = try await Backend.client.auth.session.accessToken
    var body: [String: String] = [:]
    if user?.identities?.contains(where: { $0.provider == "apple" }) == true {
      body["appleCode"] = try await AppleCode().request()
    }
    var request = URLRequest(url: AppConfig.siteURL.appending(path: "api/account/delete"))
    request.httpMethod = "POST"
    request.setValue("Bearer \(token)", forHTTPHeaderField: "authorization")
    request.setValue("application/json", forHTTPHeaderField: "content-type")
    request.httpBody = try JSONEncoder().encode(body)
    let (data, response) = try await URLSession.shared.data(for: request)
    // 200 once the account is gone, with how its Apple link ended; a link the site could not
    // revoke is logged there and stays the person's to remove in their Apple ID's settings.
    guard (response as? HTTPURLResponse)?.statusCode == 200 else {
      struct Refusal: Decodable { let error: String }
      throw AccountDeletionRefused(
        message: (try? JSONDecoder().decode(Refusal.self, from: data))?.error ?? String(localized: "Try again.")
      )
    }
    await signOut()
  }

  /// Ends this phone's session alone. The SDK's default ends every session the account holds,
  /// which signed the person out of the site each time they signed out here, as the site's own
  /// sign-out does only when asked.
  func signOut() async {
    Bookmarks.clear()
    Favorites.clear()
    try? await Backend.client.auth.signOut(scope: .local)
  }

  // MARK: What an account keeps

  /// Every step at once, since none waits on another, so the sync takes as long as its slowest
  /// step however many there are. On a sign-in (`paced`) the work starts at once but is shown as
  /// the arrival shows its rows (`reveal(from:every:)`): each step's spinner when its row enters,
  /// held at least half a second, then what it found, so the list reads as progress down the
  /// screen however early the work finished. A launch syncs at full speed and shows nothing.
  private func sync(paced: Bool) async {
    steps = SyncStep.Kind.allCases.map { SyncStep(kind: $0) }
    revealing = nil
    let running = SyncStep.Kind.allCases.enumerated().map { order, kind in
      Task { [weak self] in await self?.run(kind, order: order, paced: paced) }
    }
    for task in running { await task.value }
  }

  /// When the arrival's first row enters, and how far apart the rest follow.
  private var revealing: (from: Date, every: Double)?

  /// Waits, a while at most, for a sign-in's sync to settle, so what is written after it (a city
  /// kept from the old app) lands over what came down rather than under it.
  func waitForSync(upTo seconds: Double = 15) async {
    let deadline = Date.now.addingTimeInterval(seconds)
    while user != nil, !synced, Date.now < deadline { try? await Task.sleep(for: .milliseconds(100)) }
  }

  /// The arrival asks for its steps to be shown from when its rows enter.
  func reveal(from start: Date, every spacing: Double) {
    if revealing == nil { revealing = (start, spacing) }
  }

  private func run(_ kind: SyncStep.Kind, order: Int, paced: Bool) async {
    let work = Task { [weak self] in await self?.perform(kind, paced: paced) ?? .failed }
    if paced {
      // Until the arrival shows its rows, or a while if it never does.
      let deadline = Date.now.addingTimeInterval(8)
      while revealing == nil, Date.now < deadline { try? await Task.sleep(for: .milliseconds(50)) }
      if let revealing {
        let wait = revealing.from.addingTimeInterval(Double(order) * revealing.every).timeIntervalSinceNow
        if wait > 0 { try? await Task.sleep(for: .seconds(wait)) }
      }
    }
    guard let index = steps.firstIndex(where: { $0.kind == kind }) else { return }
    steps[index].state = .working
    let shown = Date.now
    let result = await work.value
    if paced {
      let rest = 0.5 - Date.now.timeIntervalSince(shown)
      if rest > 0 { try? await Task.sleep(for: .seconds(rest)) }
    }
    steps[index].state = result
  }

  private func perform(_ kind: SyncStep.Kind, paced: Bool) async -> SyncStep.State {
    do {
      // A new step is a case of `SyncStep.Kind` and its line here; the screen lists it unasked.
      switch kind {
      case .profile: return try await syncProfile()
      case .place: return try await syncPlace(signingIn: paced)
      case .favorites:
        guard let id = user?.id else { return .failed }
        let count = try await Favorites.sync(user: id, signingIn: paced)
        return count == 0 ? .empty : .done(String(localized: "\(count) tracks"))
      case .bookmarks:
        guard let id = user?.id else { return .failed }
        let count = try await Bookmarks.sync(user: id)
        return count == 0 ? .empty : .done(String(localized: "\(count) kept"))
      }
    } catch {
      return .failed
    }
  }

  /// The name of the profile's copy in `Kept`'s account folder.
  private static let profileCopy = "profile"

  private func syncProfile() async throws -> SyncStep.State {
    guard let id = user?.id else { return .failed }
    let reader = Kept.owner
    let data = try await Backend.client.from("profiles")
      .select("display_name, email, avatar_url, avatar_path, avatar_style, religion, community_id, role, created_at")
      .eq("id", value: id)
      .single()
      .execute().data
    // Kept with the account's other copies, which sign-out removes; a failed read leaves the
    // copy shown and the step failed, so a connection back syncs it again.
    // A profile that lands after a sign-out or a switch of account is the last account's: `keep`
    // refuses it, and the step fails rather than show it.
    profile = try Kept.keep(Profile.self, data, Self.profileCopy, account: true, for: reader)
    return .done(profile?.displayName ?? profile?.email ?? user?.email)
  }

  /// The account's place is the one that holds, as on the site, unless the city follows the phone:
  /// then where the phone was last found holds and the account is brought up to it, since a
  /// follow keeps the place on the phone first and the account after, and a sync between the two
  /// had read the account's older city as one chosen elsewhere and turned the follow off. A
  /// phone's place goes up too when the account has none. At a sign-in, a city that follows the
  /// phone is looked at again first. A change made here that the account has not had yet
  /// (`placePending`) holds over the account's row and is sent, since that row is the older one.
  private func syncPlace(signingIn: Bool) async throws -> SyncStep.State {
    guard let id = user?.id else { return .failed }
    if Self.placePending {
      await sendPlace()
      return .done(LocalStore.shared.contents.place?.label ?? String(localized: "Not set yet"))
    }
    let rows: [PracticePlace] = try await Backend.client.from("practice_places")
      .select("label, latitude, longitude, time_zone")
      .eq("user_id", value: id)
      .execute().value
    let contents = LocalStore.shared.contents
    if signingIn, let place = await PlaceFollower.look() {
      if !Self.same(rows.first, place) { await placeChanged() }
    } else if contents.followsLocation, let local = contents.place {
      if !Self.same(rows.first, local) { await placeChanged() }
    } else if let place = rows.first {
      // A city changed here while the account's was being read is the newer one.
      if !Self.placePending { LocalStore.shared.update { $0.place = place } }
    } else if contents.place != nil {
      await placeChanged()
    }
    return .done(LocalStore.shared.contents.place?.label ?? String(localized: "Not set yet"))
  }

  /// Whether two places are the one city: the same name within a kilometer, so a coordinate or a
  /// zone read back from the account at another precision is not taken for a move.
  static func same(_ a: PracticePlace?, _ b: PracticePlace?) -> Bool {
    guard let a, let b else { return a == nil && b == nil }
    let apart = CLLocation(latitude: a.latitude, longitude: a.longitude)
      .distance(from: CLLocation(latitude: b.latitude, longitude: b.longitude))
    return a.label == b.label && apart < 1_000
  }

  /// Whether the phone's city, or its removal, is still to reach where the backend keeps it: the
  /// account's `practice_places`, or a guest device's notification record. Kept across launches,
  /// as `Bookmarks.pending` is, and read by `Notifications.saveChoices`, which writes a guest's.
  static var placePending: Bool {
    get { UserDefaults.standard.bool(forKey: Preferences.Key.placePending) }
    set { UserDefaults.standard.set(newValue, forKey: Preferences.Key.placePending) }
  }

  /// The one way a city is kept or, with nil, forgotten: on the phone at once, which the widget
  /// follows, then where the backend keeps it, marked as waiting until it is there. `follows`
  /// says whether the city came from where the phone is; nil leaves that as it stands. The task
  /// ends once the change was sent or has failed and waits.
  @discardableResult
  func keepPlace(_ place: PracticePlace?, follows: Bool? = nil) -> Task<Void, Never> {
    LocalStore.shared.update {
      $0.place = place
      if let follows {
        $0.followsLocation = follows
        $0.locatedAt = follows ? .now : nil
      }
    }
    Self.placePending = true
    return Task { await self.sendPlace() }
  }

  /// A city already changed on the phone (`PlaceFollower.look`), marked and sent as `keepPlace`
  /// sends one.
  func placeChanged() async {
    Self.placePending = true
    await sendPlace()
  }

  /// Sends the phone's city, or its removal, while one waits: signed in to the account, through
  /// `set_practice_place` or `remove_practice_place` as the site's Remove does; for a guest to
  /// the device's notification record, with its switches. The mark is cleared only once the
  /// backend has what the phone now holds, so a failure is sent again from `reconnected()` and
  /// the next sync.
  func sendPlace() async {
    guard Self.placePending else { return }
    guard user != nil else {
      await Notifications.shared.saveChoices()
      return
    }
    let place = LocalStore.shared.contents.place
    do {
      if let place {
        let params: [String: AnyJSON] = [
          "p_label": .string(place.label), "p_latitude": .double(place.latitude),
          "p_longitude": .double(place.longitude), "p_time_zone": .string(place.timeZone),
        ]
        _ = try await Backend.client.rpc("set_practice_place", params: params).execute()
      } else {
        _ = try await Backend.client.rpc("remove_practice_place").execute()
      }
    } catch {
      return
    }
    // A city changed again while this one was on its way still waits.
    if LocalStore.shared.contents.place == place { Self.placePending = false }
  }

  private static func randomNonce(length: Int = 32) -> String {
    let charset = Array("0123456789ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvwxyz-._")
    var generator = SystemRandomNumberGenerator()
    return String((0..<length).map { _ in charset.randomElement(using: &generator)! })
  }
}

/// One part of bringing an account down, as the arrival screen lists it, in the order of `Kind`.
struct SyncStep: Identifiable, Equatable {
  enum Kind: CaseIterable {
    case profile, place, favorites, bookmarks

    var title: LocalizedStringResource {
      switch self {
      case .profile: "Your profile"
      case .place: "Your city for prayer times"
      case .favorites: "Music favorites"
      case .bookmarks: "Bookmarks"
      }
    }
  }

  enum State: Equatable {
    case waiting, working
    /// What it found, to show beneath its title.
    case done(String?)
    /// Done, with nothing of the account's to bring: not listed, since a row saying so says nothing.
    case empty
    /// Not reached now; the next launch tries again.
    case failed

    var isSettled: Bool {
      switch self {
      case .done, .empty, .failed: true
      case .waiting, .working: false
      }
    }
  }

  let kind: Kind
  var state: State = .waiting
  var id: Kind { kind }
}

/// The site's reason for keeping an account it was asked to delete.
struct AccountDeletionRefused: Error {
  let message: String
}

/// One more Sign in with Apple, for its authorization code alone: what the site needs to revoke the
/// app's Apple link when the account is deleted. Closing Apple's sheet is a `CancellationError`.
@MainActor
private final class AppleCode: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
  private var continuation: CheckedContinuation<String, Error>?
  private var controller: ASAuthorizationController?

  func request() async throws -> String {
    try await withCheckedThrowingContinuation { continuation in
      self.continuation = continuation
      let controller = ASAuthorizationController(authorizationRequests: [ASAuthorizationAppleIDProvider().createRequest()])
      controller.delegate = self
      controller.presentationContextProvider = self
      self.controller = controller
      controller.performRequests()
    }
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
    let code = (authorization.credential as? ASAuthorizationAppleIDCredential)?.authorizationCode
      .flatMap { String(data: $0, encoding: .utf8) }
    if let code {
      finish(.success(code))
    } else {
      finish(.failure(AccountDeletionRefused(message: String(localized: "Apple did not return a code. Try again."))))
    }
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
    finish(.failure((error as? ASAuthorizationError)?.code == .canceled ? CancellationError() : error))
  }

  func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
    UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap(\.windows)
      .first(where: \.isKeyWindow) ?? ASPresentationAnchor()
  }

  private func finish(_ result: Result<String, Error>) {
    continuation?.resume(with: result)
    continuation = nil
    controller = nil
  }
}
