import AVFoundation
import AuthenticationServices
import Supabase
import SwiftUI
import WSTokens

/// Settings, a sheet from the avatar at the top of every room, as the site's profile page holds
/// the account, grouped as the system's Settings groups: the notices standing as cards, first;
/// Account (who is signed in, their picture, name, religion and community, Permissions while they
/// hold or asked for any, and since when beneath it as the section's footnote; passkeys are the
/// site's to manage); Notices, a row with the count
/// not yet seen, while there are any; Practices (the city); Notifications (each kind, the prayer
/// lead beneath prayer times, the sound, and for an account Emails, the same kinds by email);
/// SubmissionAI (the allowance); About (the version; Contact, a letter to us with the app's version
/// in it; the privacy policy, the terms, the website and the app's page in the App Store, each a
/// row with its glyph, an arrow where it leaves the app); Support us (Share the app, Write a review
/// and Donate, as Explore's foot offers them); then the ways out as
/// rows in the danger ink: Sign out while signed in, and apart, Reset app and, while signed in,
/// Delete account.
/// `opensOn` scrolls to a section as it opens: the Prayer tab's Manage notifications opens on the
/// notifications.
struct SettingsView: View {
  enum Place: Hashable { case notifications }
  var opensOn: Place?

  @Environment(\.dismiss) private var dismiss
  @Environment(Session.self) private var session
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @Environment(\.openURL) private var openURL
  @State private var confirmsReset = false
  @State private var naming = false
  @State private var editingPicture = false
  @State private var choosingReligion = false
  @State private var choosingCommunity = false
  @State private var communityName: String?
  @State private var choosingCity = false
  @State private var confirmingSignOut = false
  @State private var confirmingDelete = false
  @State private var deleting = false
  @State private var deleteError: String?
  @State private var showsAIConsent = false
  @State private var donating = false
  /// What the person holds and has asked for, for the Permissions row.
  @State private var permissions = Contribute.Glance()
  @AppStorage(AIConsent.key) private var aiPermission = ""
  private let store = LocalStore.shared
  private let notices = NoticesStore.shared

  var body: some View {
    ScrollViewReader { reader in
      list
        .task {
          guard let opensOn else { return }
          // A beat for the list to lay out its rows before it is moved.
          try? await Task.sleep(for: .milliseconds(150))
          withAnimation { reader.scrollTo(opensOn, anchor: .top) }
        }
    }
  }

  private var list: some View {
    List {
      // Every row on the panel's tone, alike at every height of the sheet (`panelRows`).
      Group {
        // A notice of normal or high priority, above the account, until it is closed.
        ForEach(notices.cards) { notice in
          Section {
            NoticeCard(notice: notice, follow: follow, close: notice.dismissible ? { notices.close(notice) } : nil)
              .listRowBackground(Color.clear)
              .listRowInsets(EdgeInsets())
          }
        }
        if let user = session.user {
          Section {
            HStack(spacing: WSTokens.Space.md) {
              // The pencil over the picture's corner says it changes, as the site's profile card has it.
              Button { editingPicture = true } label: {
                Avatar()
                  .overlay(alignment: .bottomTrailing) {
                    Image(systemName: "pencil")
                      .role(WSTokens.Role.caption, weight: .semibold)
                      .foregroundStyle(WSTokens.Color.ink1)
                      .frame(width: WSTokens.Icon.lg, height: WSTokens.Icon.lg)
                      .glassSurface(radius: WSTokens.Radius.pill)
                      .offset(x: WSTokens.Space.xs, y: WSTokens.Space.xs)
                      .accessibilityHidden(true)
                  }
              }
              .buttonStyle(.plain)
              .accessibilityLabel("Change picture")
              VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
                Text(session.profile?.displayName ?? String(localized: "Signed in"))
                  .role(WSTokens.Role.heading)
                  .foregroundStyle(WSTokens.Color.ink1)
                AccountAddress(address: session.profile?.email ?? user.email ?? "", provider: Self.provider(of: user))
              }
            }
            .padding(.vertical, WSTokens.Space.xs)
          } footer: {
            // Under the card at its trailing end, a role above member, with the seal of one given
            // by us in the green of a thing confirmed and the role in the second ink.
            if let role = session.profile?.role, role > .member {
              HStack(spacing: WSTokens.Space.xs) {
                Spacer(minLength: 0)
                Image(systemName: "checkmark.seal.fill").imageScale(.small)
                  .foregroundStyle(WSTokens.Color.success)
                  .accessibilityHidden(true)
                Text(role.title).foregroundStyle(WSTokens.Color.ink3)
              }
              .role(WSTokens.Role.subhead)
              .textCase(nil)
            }
          }
          Section {
            SettingRow(title: "Name", value: session.profile?.displayName ?? "") { naming = true }
            SettingRow(title: "Religion", value: session.profile?.religion.flatMap { Religion(stored: $0).map { String(localized: $0.label) } } ?? String(localized: "None")) { choosingReligion = true }
            if session.profile?.religion == Religion.submitter.rawValue {
              SettingRow(title: "Community", value: communityName ?? String(localized: "None")) { choosingCommunity = true }
            }
            // What the person may edit, asked for and was answered, while there is any of it.
            if permissions.record || !permissions.pills.isEmpty || (session.profile?.role ?? .member) > .member {
              NavigationLink {
                EditAccessView(leaving: { dismiss() })
              } label: {
                // Its glance as the rows above say their values, words at the trailing end: as
                // pills on the row's own fill they stood as a faint shape with no edge.
                HStack(spacing: WSTokens.Space.sm) {
                  Text("Permissions").foregroundStyle(WSTokens.Color.ink1)
                  Spacer(minLength: WSTokens.Space.sm)
                  Text(permissions.pills.joined(separator: ", "))
                    .foregroundStyle(WSTokens.Color.ink3)
                    .lineLimit(1)
                }
              }
            }
          } footer: {
            // When the account began, said once beneath it rather than as a row of its own; which
            // provider it signs in with is the mark beside the address above.
            Text("Member since \((session.profile?.createdAt ?? user.createdAt).formatted(.dateTime.year().month(.wide).day()))")
          }
        } else {
          Section {
            VStack(alignment: .leading, spacing: WSTokens.Space.md) {
              SignInButtons()
              if let error = session.error {
                // Centered under the buttons, as onboarding sets it, and held off the row's edge: the
                // row has no insets, and its clip cut the first letter of a message set flush to it.
                Text(error)
                  .role(WSTokens.Role.subhead)
                  .foregroundStyle(WSTokens.Color.danger)
                  .multilineTextAlignment(.center)
                  .frame(maxWidth: .infinity)
                  .padding(.horizontal, WSTokens.Space.sm)
              }
            }
            // The two ways in stand on the page's ground, as the account's own buttons do, not in a
            // row's box of their own.
            .emptyRow()
          }
        }
        // Notices holds What's New's newest editions too, so it stands while either is there and
        // counts the edition not yet seen with the notices.
        if !notices.notices.isEmpty || !WhatsNewStore.shared.recent.isEmpty {
          Section {
            NavigationLink {
              NoticesView(follow: follow)
            } label: {
              HStack(spacing: WSTokens.Space.sm) {
                // The glyph in the tint, as the rows beside it draw theirs; only the words take the ink.
                Label {
                  Text("Notices").foregroundStyle(WSTokens.Color.ink1)
                } icon: {
                  Image(systemName: "megaphone").foregroundStyle(WSTokens.Color.accent)
                }
                Spacer(minLength: WSTokens.Space.sm)
                let unseen = notices.unseen + (WhatsNewStore.shared.pending == nil ? 0 : 1)
                if unseen > 0 { CountBadge(count: unseen) }
              }
            }
          }
        }
        Section {
          if let place = store.contents.place {
            SettingRow(title: "City", systemImage: "mappin.and.ellipse", value: place.label) { choosingCity = true }
          } else {
            // No city yet: one quiet line and the way to choose one, not a row reading None.
            EmptyState("Prayer times and fasting are timed for your city.") {
              Button("Choose a city", systemImage: "mappin.and.ellipse") { choosingCity = true }
                .glassAction(size: .small)
            }
            .emptyRow()
          }
        } header: {
          Text("Practices")
        } footer: {
          // Where the city comes from: the phone, which it then follows, saying when it last looked
          // within the day; or a choice by hand, which stays where it was put.
          if store.contents.place != nil {
            VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
              if store.contents.followsLocation {
                Label {
                  if let at = store.contents.locatedAt, Date.now.timeIntervalSince(at) < 86_400 {
                    Text("Using live location, \(locatedPhrase(at)).")
                  } else {
                    Text("Using live location.")
                  }
                } icon: {
                  Image(systemName: "checkmark.circle.fill").foregroundStyle(WSTokens.Color.success)
                }
              } else {
                Text("Chosen manually. Update it if you travel or move to another city.")
              }
            }
          }
        }
        NotificationsSection(signedIn: session.user != nil)
          .id(Place.notifications)
        AIConsentSettings(
          signedIn: session.user != nil,
          turnOn: { showsAIConsent = true },
          // Settings stands over the app as a sheet: it goes, and Chats opens in its place.
          chats: {
            dismiss()
            router.show(.conversations)
          }
        )
        OfflineSection()
        Section("About") {
          LabeledContent {
            Text(Bundle.main.version)
          } label: {
            // The glyph in the accent by name, as `SettingRow` sets the rows beside it: the ambient
            // tint is not the accent on a row that is no button, so it had drawn in the first ink.
            Label {
              Text("Version").foregroundStyle(WSTokens.Color.ink1)
            } icon: {
              Image(systemName: "info.circle").foregroundStyle(WSTokens.Color.accent)
            }
          }
          if !WhatsNewStore.shared.editions.isEmpty {
            NavigationLink {
              WhatsNewView(open: follow)
            } label: {
              Label {
                Text("What's New").foregroundStyle(WSTokens.Color.ink1)
              } icon: {
                Image(systemName: "sparkles").foregroundStyle(WSTokens.Color.accent)
              }
            }
          }
          SettingRow(title: "Contact", systemImage: "envelope", value: "", leaves: true) {
            if let letter = AppConfig.supportLetter { openURL(letter) }
          }
          // The site's own pages, in the browser, as the App Store asks of an app.
          SettingRow(title: "Privacy policy", systemImage: "hand.raised", value: "", leaves: true) {
            openURL(AppConfig.siteURL.appending(path: "legal/privacy"))
          }
          SettingRow(title: "Terms", systemImage: "doc.text", value: "", leaves: true) {
            openURL(AppConfig.siteURL.appending(path: "legal/terms"))
          }
          SettingRow(title: "Visit wikisubmission.org", systemImage: "safari", value: "", leaves: true) {
            openURL(AppConfig.siteURL)
          }
          SettingRow(title: "Open in App Store", systemImage: "arrow.down.app", value: "", leaves: true) {
            openURL(AppConfig.appStoreURL)
          }
        }
        // The ways to stand with the work, apart from the app's facts, as Explore's foot offers them:
        // Donate is Apple Pay's sheet where the phone has it, else the site's page.
        Section("Support us") {
          ShareLink(
            item: AppConfig.appStoreURL,
            subject: Text("WikiSubmission"),
            message: Text("WikiSubmission: \(AppConfig.tagline)")
          ) {
            Label {
              Text("Share the app").foregroundStyle(WSTokens.Color.ink1)
            } icon: {
              Image(systemName: "square.and.arrow.up").foregroundStyle(WSTokens.Color.accent)
            }
          }
          SettingRow(title: "Write a review", systemImage: "star", value: "", leaves: true) {
            openURL(AppConfig.appStoreReviewURL)
          }
          SettingRow(title: "Donate", systemImage: "heart", value: "", leaves: !Giving.available) {
            if Giving.available { donating = true } else { openURL(AppConfig.siteURL.appending(path: "donate")) }
          }
        }
        // The ways out as rows, as Settings sets them, all in the danger ink: Sign out on its own,
        // then the two that clear what was kept, apart from it. Each says what it does as it is
        // confirmed.
        if session.user != nil {
          Section {
            exit("Sign out", systemImage: "rectangle.portrait.and.arrow.right") { confirmingSignOut = true }
              .confirmationDialog("Sign out on this device?", isPresented: $confirmingSignOut, titleVisibility: .visible) {
                Button("Sign out", role: .destructive) { Task { await session.signOut() } }
                Button("Cancel", role: .cancel) {}
              } message: {
                Text("You stay signed in on the site and your other devices.")
              }
          }
        }
        Section {
          exit("Reset app", systemImage: "arrow.counterclockwise") { confirmsReset = true }
          if session.user != nil {
            exit("Delete account", systemImage: "person.crop.circle.badge.xmark") { confirmingDelete = true }
              .disabled(deleting)
              .confirmationDialog("Delete your account?", isPresented: $confirmingDelete, titleVisibility: .visible) {
                Button("Delete account", role: .destructive, action: deleteAccount)
                Button("Cancel", role: .cancel) {}
              } message: {
                Text("Your account and everything kept with it are removed, in the app and on the site. This cannot be undone.")
              }
          }
        }
      }
      .panelRows()
    }
    .listStyle(.insetGrouped)
    .groupedBackground()
    .navigationTitle("Settings")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } }
    }
    // A sign-in from here lowers the sheet onto what follows a sign-in.
    .onChange(of: session.arriving) { _, arriving in
      if arriving { dismiss() }
    }
    .sheet(isPresented: $naming) { NameSheet().environment(session) }
    .sheet(isPresented: $editingPicture) { AvatarEditor().environment(session) }
    .sheet(isPresented: $choosingCity) {
      CitySheet { place in _ = session.keepPlace(place) }
      .environment(session)
    }
    .sheet(isPresented: $choosingReligion) {
      ReligionStep(done: { _ in choosingReligion = false }, greets: false)
        .environment(session)
        .pageBackground()
    }
    .sheet(isPresented: $choosingCommunity) {
      CommunityStep(done: { choosingCommunity = false }, greets: false)
        .environment(session)
        .pageBackground()
    }
    .task(id: session.profile?.communityID) { await loadCommunityName() }
    // Read each time Settings shows, so a grant left or a request made elsewhere shows on return.
    .task(id: "\(session.user?.id.uuidString ?? "") \(session.profile?.role.rawValue ?? "")") {
      permissions = session.user != nil ? await Contribute.glance(role: session.profile?.role) : Contribute.Glance()
    }
    // SubmissionAI's usage and its sheet belong to the list, not its section: a section with no
    // rows yet is never drawn, so a load or a sheet hung on it would never start or stay up.
    .task(id: "\(session.user != nil) \(aiPermission)") {
      if aiPermission == "allowed" { await AllowanceStore.shared.load(signedIn: session.user != nil) }
    }
    .sheet(isPresented: $showsAIConsent) { AIConsentSheet() }
    .sheet(isPresented: $donating) { DonateSheet() }
    // The cards in front count as seen, which clears the avatar's dot.
    .onAppear { notices.markCardsSeen() }
    .onChange(of: notices.cards) { notices.markCardsSeen() }
    .confirmationDialog("Reset the app?", isPresented: $confirmsReset, titleVisibility: .visible) {
      Button("Reset", role: .destructive) {
        Task {
          player.stop()
          dismiss()
          await session.signOut()
          Preferences.reset()
          store.reset()
          History.shared.signedOut()
          router.reset()
        }
      }
    } message: {
      Text("You are signed out, and this phone's city, settings and history are cleared. The welcome shows again.")
    }
    .alert("Account not deleted", isPresented: Binding(get: { deleteError != nil }, set: { if !$0 { deleteError = nil } })) {
      Button("OK", role: .cancel) {}
    } message: {
      Text(deleteError ?? "")
    }
  }
}

extension SettingsView {
  /// The provider the account first signed in with, for the mark before its address.
  fileprivate static func provider(of user: User) -> String? {
    guard case .array(let list)? = user.appMetadata["providers"] else { return nil }
    return list.lazy.compactMap(\.stringValue).first { $0 == "apple" || $0 == "google" }
  }

  /// A way out as a row: its glyph and words in the danger ink.
  fileprivate func exit(_ title: LocalizedStringKey, systemImage: String, action: @escaping () -> Void) -> some View {
    Button(action: action) {
      Label {
        Text(title).foregroundStyle(WSTokens.Color.danger)
      } icon: {
        Image(systemName: systemImage).foregroundStyle(WSTokens.Color.danger)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
  }

  /// Where a notice's link or button goes: the sheet lowers onto the app's screen for a page of the
  /// site, and the system takes an address elsewhere or an email.
  fileprivate func follow(_ link: String) {
    dismiss()
    router.follow(notice: link)
  }

  /// Deletes the account, then leaves the app as Reset does: what this phone kept was the account's.
  fileprivate func deleteAccount() {
    deleting = true
    Task {
      do {
        try await session.deleteAccount()
        player.stop()
        dismiss()
        Preferences.reset()
        store.reset()
        History.shared.signedOut()
        router.reset()
      } catch is CancellationError {
      } catch let refused as AccountDeletionRefused {
        deleteError = refused.message
      } catch {
        deleteError = String(localized: "Try again.")
      }
      deleting = false
    }
  }

  /// The community's name, read by its id, since the profile holds the id alone.
  fileprivate func loadCommunityName() async {
    guard let id = session.profile?.communityID else {
      communityName = nil
      return
    }
    struct Row: Decodable { let name: String }
    let rows: [Row] = (try? await Backend.client.from("communities").select("name").eq("id", value: id).limit(1).execute().value) ?? []
    communityName = rows.first?.name
  }
}

/// The name as the site asks for it: one field, Save.
private struct NameSheet: View {
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss
  @State private var name = ""
  @State private var saving = false
  @FocusState private var focused: Bool

  var body: some View {
    NavigationStack {
      Form {
        TextField("Name", text: $name)
          .focused($focused)
          .textContentType(.name)
          .submitLabel(.done)
          .onSubmit(save)
      }
      .navigationTitle("Name")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Save", action: save).disabled(saving || name.trimmingCharacters(in: .whitespaces).isEmpty || name == session.profile?.displayName)
        }
      }
      .onAppear {
        name = session.profile?.displayName ?? ""
        focused = true
      }
    }
    .presentationDetents([.medium])
  }

  private func save() {
    let trimmed = name.trimmingCharacters(in: .whitespaces)
    guard !trimmed.isEmpty else { return }
    saving = true
    Task {
      try? await session.setDisplayName(trimmed)
      saving = false
      dismiss()
    }
  }
}

/// What the phone holds for reading with no connection, as one row with how much is ready, as the
/// Emails row says how many are on; the detail is a page away (`OfflineList`). Four rows, a button
/// and a note had stood in the sheet itself, long for what is mostly read once.
private struct OfflineSection: View {
  private let status = PackStatus.shared
  private let connection = Connection.shared

  var body: some View {
    Section {
      NavigationLink {
        OfflineList()
      } label: {
        LabeledContent {
          Text(summary)
        } label: {
          Label {
            Text("Offline").foregroundStyle(WSTokens.Color.ink1)
          } icon: {
            Image(systemName: "arrow.down.circle").foregroundStyle(WSTokens.Color.accent)
          }
        }
      }
    }
    .task { await status.read() }
  }

  /// The row's word for the whole: downloading while any is coming, waiting while any waits for
  /// Wi-Fi, else how many of the kinds are on the phone.
  private var summary: String {
    let states = OfflineList.Row.allCases.map { status.state(of: $0.packs) }
    if states.contains(.fetching) { return String(localized: "Downloading") }
    if states.contains(.waiting) { return String(localized: "Waiting for Wi-Fi") }
    let held = states.filter { $0 == .held }.count
    if held == states.count { return String(localized: "Ready") }
    if held == 0 { return connection.online ? String(localized: "Not downloaded yet") : String(localized: "Needs a connection") }
    return String(localized: "\(held) of \(states.count)")
  }
}

/// What the phone holds for reading with no connection, said before a screen fails for the lack
/// of it (`PackStatus`): each kind of content as held, coming now, waiting for Wi-Fi or not here
/// yet. The Library's texts wait for Wi-Fi by default; Download now takes them on cellular.
private struct OfflineList: View {
  private let status = PackStatus.shared
  private let connection = Connection.shared
  @State private var asking = false

  enum Row: CaseIterable {
    case quran, library, text, communities

    var title: LocalizedStringKey {
      switch self {
      case .quran: "Quran"
      case .library: "Library"
      case .text: "Library texts"
      case .communities: "Communities"
      }
    }

    var packs: [String] {
      switch self {
      case .quran: ["quran"]
      case .library: ["library"]
      case .text: ["library-text"]
      case .communities: ["communities", "community-reference"]
      }
    }
  }

  var body: some View {
    List {
      Section {
        ForEach(Row.allCases, id: \.self) { row in
          LabeledContent {
            Text(words(status.state(of: row.packs)))
          } label: {
            Text(row.title).foregroundStyle(WSTokens.Color.ink1)
          }
        }
        if status.state(of: Row.text.packs) == .waiting, connection.online {
          Button("Download now") {
            asking = true
            Task {
              await Packs.refreshNow(anyNetwork: true)
              asking = false
            }
          }
          .disabled(asking)
        }
      } footer: {
        Text("Recitations, music, Library files and SubmissionAI need a connection.")
      }
    }
    .listStyle(.insetGrouped)
    .groupedBackground()
    .navigationTitle("Offline")
    .navigationBarTitleDisplayMode(.inline)
    .task { await status.read() }
  }

  private func words(_ state: PackStatus.State) -> String {
    switch state {
    case .held: String(localized: "On this phone")
    case .fetching: String(localized: "Downloading")
    case .waiting: String(localized: "Waiting for Wi-Fi")
    case .missing: connection.online ? String(localized: "Not downloaded yet") : String(localized: "Needs a connection")
    }
  }
}

/// What reaches this phone, as the site's Notifications page sets it: Practices (prayer times
/// with how long before, fasting), Reminders (the daily verse, the daily reminder), General
/// (announcements, and for an account its edit access), each a switch kept with the account or
/// the device, and the way to allow notifications where iOS has not; then, apart, Pause all
/// notifications, which stops everything at once whatever each switch says, the switches resting
/// while it is on. The groups, the lead and the pause are read from `Notifications` itself, so the
/// Prayer tab's card and this section always say the same.
private struct NotificationsSection: View {
  /// An account's emails are a row after Sound.
  let signedIn: Bool
  @Environment(Session.self) private var session
  @State private var streams: [String: Bool] = [:]
  /// The account's email choices, read with the rest and shared with the Emails page, so the row
  /// says how many are on and keeps up with a change made there.
  @State private var emailChoices: [String: Bool] = [:]
  @State private var sound = Notifications.shared.sound
  /// Whether iOS lets the app notify; until it does, the section is the way to allow it alone,
  /// since switches for what cannot arrive are choices made too soon.
  @State private var allowed = [.authorized, .provisional, .ephemeral].contains(Notifications.shared.status)
  private let notifications = Notifications.shared

  var body: some View {
    if allowed {
      switches
      pause
    } else {
      Section("Notifications") {
        EmptyState("Notifications are off.") {
          Button("Allow notifications", systemImage: "bell.badge") {
            Task {
              if await notifications.requestPermission() { allowed = true }
              else if let url = URL(string: UIApplication.openSettingsURLString) { await UIApplication.shared.open(url) }
            }
          }
          .glassAction(size: .small)
        }
        .emptyRow()
      }
      .task { await read() }
      if signedIn {
        // Email needs no permission from iOS, so it stays in reach while notifications are off.
        Section { emails }
      }
    }
  }

  /// The same kinds by email, for an account, a page away, with how many are on ("1 on") as the
  /// Sound row says what it is set to.
  private var emails: some View {
    NavigationLink {
      EmailsList(chosen: $emailChoices, address: session.profile?.email ?? session.user?.email)
    } label: {
      LabeledContent {
        let on = EmailsList.count(emailChoices)
        Text(on == 0 ? String(localized: "Off") : String(localized: "\(on) on"))
      } label: {
        Label { Text("Emails") } icon: { Image(systemName: "envelope").foregroundStyle(WSTokens.Color.accent) }
      }
    }
  }

  private var pause: some View {
    Section {
      // What pausing does, close beneath the switch rather than as the section's far footer.
      Toggle(isOn: Binding(get: { notifications.paused }, set: { on in
        notifications.paused = on
        Task { await notifications.set(paused: on) }
      })) {
        VStack(alignment: .leading, spacing: 2) {
          Text("Pause all notifications").foregroundStyle(WSTokens.Color.danger)
          Text(session.user != nil
            ? "Stops every notification and email. Account and security emails always come."
            : "Stops every notification.")
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink3)
        }
      }
      .tint(WSTokens.Color.danger)
    }
  }

  private var switches: some View {
    Section("Notifications") {
      toggle(.prayer)
      if notifications.choices[.prayer] ?? true {
        RemindMe().disabled(notifications.paused)
      }
      toggle(.fasting)
      ForEach(Notifications.reminderStreams, id: \.key) { stream in
        streamToggle(stream)
      }
      toggle(.announcements)
      // News of the account's own edit access, which a guest never has.
      if signedIn {
        let stream = Notifications.accountStream
        Toggle(isOn: Binding(get: { streams[stream.key] ?? notifications.stream(stream.key) }, set: { on in
          streams[stream.key] = on
          Task { await notifications.set(stream: stream.key, on: on) }
        })) {
          Label { Text(String(localized: stream.title)) } icon: { Image(systemName: stream.symbol).foregroundStyle(WSTokens.Color.accent) }
        }
        .tint(WSTokens.Color.tinted)
        .disabled(notifications.paused)
      }
      // The sound every notification plays: the system's, or one of the app's, heard as chosen.
      NavigationLink {
        NotificationSoundPicker(sound: $sound)
      } label: {
        LabeledContent {
          Text(Notifications.sounds.first { $0.id == sound }.map { String(localized: $0.title) } ?? String(localized: "Default"))
        } label: {
          Label { Text("Sound") } icon: { Image(systemName: "speaker.wave.2").foregroundStyle(WSTokens.Color.accent) }
        }
      }
      .disabled(notifications.paused)
      if signedIn { emails }
    }
    .task { await read() }
  }

  /// The account's choices and what iOS allows, as the section appears.
  private func read() async {
    if session.user != nil {
      // The groups and the pause land in `Notifications`, which the section reads.
      if let kept = await notifications.readAccount() {
        streams = kept
        sound = notifications.sound
      }
      if let kept = await notifications.readEmails() { emailChoices = kept }
    }
    await notifications.refreshStatus()
    allowed = [.authorized, .provisional, .ephemeral].contains(notifications.status)
  }

  /// A stream's own switch with its glyph, as the Reminders' are.
  private func streamToggle(_ stream: (key: String, title: LocalizedStringResource, symbol: String)) -> some View {
    Toggle(isOn: Binding(get: { streams[stream.key] ?? notifications.stream(stream.key) }, set: { on in
      streams[stream.key] = on
      Task { await notifications.set(stream: stream.key, on: on) }
    })) {
      Label { Text(String(localized: stream.title)) } icon: { Image(systemName: stream.symbol).foregroundStyle(WSTokens.Color.accent) }
    }
    .tint(WSTokens.Color.tinted)
    .disabled(notifications.paused)
  }

  private func toggle(_ group: NotifyGroup) -> some View {
    Toggle(isOn: Binding(get: { notifications.choices[group] ?? true }, set: { on in
      var choices = notifications.choices
      choices[group] = on
      notifications.choices = choices
      Task { await notifications.choose(choices, changed: [group]) }
    })) {
      Label { Text(String(localized: group.title)) } icon: { Image(systemName: group.symbol).foregroundStyle(WSTokens.Color.accent) }
    }
    .tint(WSTokens.Color.tinted)
    .disabled(notifications.paused)
  }
}

/// What an account takes by email, as the notifications list them: each kind a switch with its
/// glyph, as the site's Your emails offers them (`EMAIL_STREAMS` in the contract). A prayer's email
/// comes as early as its notification, by the one Remind me in the notifications. Kept in `preferences` under `email.` keys, read as the page opens and written
/// at once; a kind never chosen takes its default.
private struct EmailsList: View {
  @Binding var chosen: [String: Bool]
  /// The address the account's email goes to, named in the footnote.
  let address: String?
  private let notifications = Notifications.shared
  /// A switch's write failed and the switch went back.
  @State private var notSaved = false

  /// How many kinds are on, each chosen or at its default.
  static func count(_ chosen: [String: Bool]) -> Int {
    streams.filter { chosen[$0.key] ?? $0.on }.count
  }

  /// `EMAIL_STREAMS`, in the notifications' order: the key, the title, the glyph, and whether it
  /// is on until chosen.
  static let streams: [(key: String, title: LocalizedStringResource, symbol: String, on: Bool)] = [
    ("email.prayer", "Prayer times", NotifyGroup.prayer.symbol, false),
    ("email.fasting", "Fasting", NotifyGroup.fasting.symbol, false),
    ("email.day.verse", "Daily verse", "text.book.closed", false),
    ("email.announcements", "Announcements", NotifyGroup.announcements.symbol, true),
    ("email.account", "Contributions", Notifications.accountStream.symbol, true),
  ]

  var body: some View {
    List {
      // Every row on the panel's tone, alike at every height of the sheet (`panelRows`).
      Group {
        Section {
          ForEach(Self.streams, id: \.key) { stream in
            Toggle(isOn: Binding(get: { on(stream.key) }, set: { value in
              let was = chosen[stream.key]
              chosen[stream.key] = value
              Task {
                let saved = await notifications.set(email: stream.key, on: value)
                guard !saved else { return }
                chosen[stream.key] = was
                notSaved = true
              }
            })) {
              Label { Text(String(localized: stream.title)) } icon: { Image(systemName: stream.symbol).foregroundStyle(WSTokens.Color.accent) }
            }
            .tint(WSTokens.Color.tinted)
          }
        } footer: {
          if let address, !address.isEmpty {
            Text("The email linked to your account is \(address).")
          }
        }
        .disabled(notifications.paused)
      }
      .panelRows()
    }
    .listStyle(.insetGrouped)
    .groupedBackground()
    .navigationTitle("Emails")
    .navigationBarTitleDisplayMode(.inline)
    .alert("Not saved.", isPresented: $notSaved) {}
    .task { if let kept = await notifications.readEmails() { chosen = kept } }
  }

  private func on(_ key: String) -> Bool {
    chosen[key] ?? Self.streams.first { $0.key == key }?.on ?? false
  }
}

/// How long before a prayer its notification and its email come, as a row of the leads.
private struct RemindMe: View {
  private let notifications = Notifications.shared

  var body: some View {
    Picker(selection: Binding(get: { notifications.lead }, set: { minutes in
      notifications.lead = minutes
      Task { await notifications.set(lead: minutes) }
    })) {
      ForEach(Notifications.leads, id: \.self) { minutes in
        Text(minutes == 0 ? String(localized: "At the time") : String(localized: "\(minutes) minutes before")).tag(minutes)
      }
    } label: {
      Label { Text("Remind me") } icon: { Image(systemName: "clock").foregroundStyle(WSTokens.Color.accent) }
    }
    // The chosen lead in the second ink, as Sound's and Emails' values beside it are, not the tint.
    .tint(WSTokens.Color.ink2)
  }
}

/// The sound notifications play, as iOS's own Sounds list: the system's, then the app's, the one
/// chosen checked. Choosing one plays it, so it is heard before it is kept.
private struct NotificationSoundPicker: View {
  @Binding var sound: String?
  @State private var preview: AVAudioPlayer?
  private let notifications = Notifications.shared

  var body: some View {
    List {
      // Every row on the panel's tone, alike at every height of the sheet (`panelRows`).
      Group {
        Section {
          row(nil, title: String(localized: "Default"))
          ForEach(Notifications.sounds, id: \.id) { option in row(option.id, title: String(localized: option.title)) }
        } footer: {
          Text("Default is the iPhone's own sound. A browser plays its own.")
        }
      }
      .panelRows()
    }
    .listStyle(.insetGrouped)
    .groupedBackground()
    .navigationTitle("Sound")
    .navigationBarTitleDisplayMode(.inline)
    .onDisappear { preview?.stop() }
  }

  private func row(_ id: String?, title: String) -> some View {
    Button {
      play(id)
      guard sound != id else { return }
      sound = id
      Task { await notifications.set(sound: id) }
    } label: {
      HStack {
        Text(title).foregroundStyle(WSTokens.Color.ink1)
        Spacer()
        if sound == id { Image(systemName: "checkmark").foregroundStyle(WSTokens.Color.accent) }
      }
      .contentShape(Rectangle())
    }
    .accessibilityAddTraits(sound == id ? .isSelected : [])
  }

  /// The sound heard as it would come; the system's has no file here. A session already set for
  /// the app's player is left as it is, so a track playing keeps its place on the Lock Screen.
  private func play(_ id: String?) {
    preview?.stop()
    guard let id, let url = Bundle.main.url(forResource: id, withExtension: "caf") else { return }
    let session = AVAudioSession.sharedInstance()
    if session.category != .playback { try? session.setCategory(.playback, options: .mixWithOthers) }
    preview = try? AVAudioPlayer(contentsOf: url)
    preview?.play()
  }
}

extension AppConfig {
  /// The site's tagline (`packages/site`, `tagline`), the message sharing the app carries.
  static let tagline = "Scripture, prayer, and reflection."

  /// A letter to us about the app, its version and the phone's system already in it, so help
  /// starts from what is running.
  @MainActor static var supportLetter: URL? {
    var parts = URLComponents()
    parts.scheme = "mailto"
    parts.path = contactEmail
    parts.queryItems = [
      .init(name: "subject", value: String(localized: "Help with the app")),
      .init(name: "body", value: "\n\n\(String(localized: "Version")) \(Bundle.main.version), iOS \(UIDevice.current.systemVersion)"),
    ]
    return parts.url
  }
}

extension Bundle {
  var version: String {
    let short = object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
    let build = object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? ""
    return "\(short) (\(build))"
  }

  /// The version alone ("4.0"), as a notice's audience names the app's versions.
  var shortVersion: String {
    object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
  }
}

#Preview { NavigationStack { SettingsView() }.previewEnvironment() }

/// The account's address under its name: the mark of the provider it signed in with before it,
/// and an address Apple's Hide My Email relays shown by its first few letters alone, since the
/// relay's random name and domain say nothing to the reader and fill the line. The whole address
/// stands in the Emails page's footnote.
private struct AccountAddress: View {
  let address: String
  let provider: String?

  /// Apple's relay for an account that hid its email.
  static func isRelay(_ address: String) -> Bool {
    address.lowercased().hasSuffix("@privaterelay.appleid.com")
  }

  /// "abcd***" for a relayed address; any other as it is.
  static func shown(_ address: String) -> String {
    guard isRelay(address), let local = address.split(separator: "@").first else { return address }
    return "\(local.prefix(4))***"
  }

  var body: some View {
    HStack(spacing: WSTokens.Space.xs) {
      switch provider {
      case "apple":
        Image(systemName: "apple.logo").imageScale(.small).frame(width: WSTokens.Icon.sm).accessibilityHidden(true)
      case "google":
        Image("Google").resizable().scaledToFit()
          .frame(width: WSTokens.Icon.sm, height: WSTokens.Icon.sm)
          .accessibilityHidden(true)
      default:
        EmptyView()
      }
      Text(Self.shown(address)).lineLimit(1)
    }
    .role(WSTokens.Role.subhead)
    .foregroundStyle(WSTokens.Color.ink3)
    .accessibilityElement(children: .combine)
    .accessibilityLabel(Self.isRelay(address) ? String(localized: "Hidden email") : address)
  }
}
