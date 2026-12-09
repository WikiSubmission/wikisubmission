import Supabase
import SwiftUI
import WSTokens

/// A community as a contributor keeps it, over its page: its name and its words, whether it is
/// public, its gatherings, the people to reach and the places it gathers, each opening its own
/// form. Every save goes through the site (`Contribute`), which runs the dashboard's action, so
/// what is refused here is refused in the dashboard's words. The dashboard's community sheet is
/// the illustration (`apps/web/app/dashboard/contributor/communities/physical/[id]`). What the
/// dashboard alone does: a new community, its city and area, its picture, linking a person or a
/// place another community already has, the Changes sheet and every removal that is a
/// developer's.
struct CommunityEditor: View {
  let id: String
  @Environment(\.dismiss) private var dismiss
  @State private var draft: Loadable<Draft> = .idle
  @State private var refused: String?

  struct Draft {
    var community: Kept
    var meetups: [Gathering]
    var contacts: [Person]
    var places: [Place]
  }

  struct Kept: Decodable {
    let id: String
    var name: String
    var description: String
    var published: Bool
  }

  struct Gathering: Decodable, Identifiable, Hashable {
    let id: String
    var name: String?
    var `repeat`: String?
    var weekday: Int?
    var onDate: String?
    var nth: Int?
    var fromDate: String?
    var startsAt: String?
    var endsAt: String?
    var notes: String?
    var tags: [String]?
    var locationId: String?
    var position: Int?
    /// Where it meets online, the link to join.
    var url: String?
    /// The event of the sun its start is counted from, and the minutes from it, below zero before.
    var sun: String?
    var sunOffset: Int?

    enum CodingKeys: String, CodingKey {
      case id, name, weekday, nth, notes, tags, position, url, sun
      case sunOffset = "sun_offset"
      case `repeat` = "repeat"
      case onDate = "on_date"
      case fromDate = "from_date"
      case startsAt = "starts_at"
      case endsAt = "ends_at"
      case locationId = "location_id"
    }

    static let columns = "id, name, repeat, weekday, on_date, nth, from_date, starts_at, ends_at, notes, tags, location_id, position, url, sun, sun_offset"
  }

  struct Person: Decodable, Identifiable, Hashable {
    let id: String
    var name: String?
    var phone: String?
    var email: String?
    var instagram: String?
    var discord: String?

    static let columns = "id, name, phone, email, instagram, discord"
  }

  struct Place: Decodable, Identifiable, Hashable {
    let id: String
    var name: String?
    var address: String?
    var notes: String?
    var website: String?
    var phone: String?
    var email: String?
    var instagram: String?

    static let columns = "id, name, address, notes, website, phone, email, instagram"

    /// Its label where it has one, else its address, as the page titles a place.
    var title: String {
      if let name, !name.isEmpty { return name }
      return address ?? ""
    }
  }

  var body: some View {
    NavigationStack {
      LoadState(state: draft, retry: load) { d in
        Form {
          Section("Community") {
            NavigationLink {
              FieldForm(title: "Name", value: d.community.name, limit: 80) { try await Contribute.call("setCommunity", .string(id), .string("name"), .string($0)) }
            } label: {
              LabeledContent("Name", value: d.community.name)
            }
            NavigationLink {
              FieldForm(title: "About", value: d.community.description, limit: 1000, paragraph: true) { try await Contribute.call("setCommunity", .string(id), .string("description"), .string($0)) }
            } label: {
              LabeledContent("About", value: d.community.description.isEmpty ? String(localized: "None") : d.community.description)
                .lineLimit(1)
            }
            Toggle("Public", isOn: Binding(
              get: { d.community.published },
              set: { on in save { try await Contribute.call("setCommunity", .string(id), .string("published"), .string(on ? "true" : "false")) } }
            ))
          }
          Section("Gatherings") {
            ForEach(d.meetups) { meetup in
              NavigationLink(meetup.name?.isEmpty == false ? meetup.name! : String(localized: "Gathering")) {
                GatheringForm(community: id, meetup: meetup, places: d.places)
              }
            }
            .onMove { from, to in
              var ids = d.meetups.map(\.id)
              ids.move(fromOffsets: from, toOffset: to)
              save { try await Contribute.call("reorderMeetups", .string(id), .array(ids.map(AnyJSON.string))) }
            }
            NavigationLink { GatheringForm(community: id, meetup: nil, places: d.places) } label: { AddRow("Add a gathering") }
          }
          Section("Contact persons") {
            ForEach(d.contacts) { person in
              NavigationLink(person.name?.isEmpty == false ? person.name! : String(localized: "Contact")) {
                PersonForm(community: id, person: person)
              }
            }
            .onMove { from, to in
              var ids = d.contacts.map(\.id)
              ids.move(fromOffsets: from, toOffset: to)
              save { try await Contribute.call("reorderContacts", .string(id), .array(ids.map(AnyJSON.string))) }
            }
            NavigationLink { PersonForm(community: id, person: nil) } label: { AddRow("Add a contact") }
          }
          Section("Places") {
            ForEach(d.places) { place in
              NavigationLink(place.title) { PlaceForm(community: id, place: place) }
            }
            NavigationLink { AddressSearch(community: id) } label: { AddRow("Add a place") }
          }
        }
        // A form pushed over this one saves and comes back; what it changed is read again.
        .onAppear { Task { await load() } }
      }
      .navigationTitle(draft.value?.community.name ?? "")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } }
        ToolbarItem(placement: .primaryAction) { EditButton() }
      }
      .refusal($refused)
    }
    .task { await load() }
  }

  /// A save made from this form itself (the toggle, an order), then the draft read again.
  private func save(_ work: @escaping () async throws -> Void) {
    Task {
      do { try await work() } catch { refused = error.localizedDescription }
      await load()
    }
  }

  private func load() async {
    if draft.value == nil { draft = .loading }
    do {
      struct PersonRow: Decodable { let contacts: Person? }
      struct PlaceRow: Decodable { let locations: Place? }
      async let community: [Kept] = Backend.client.from("communities")
        .select("id, name, description, published").eq("id", value: id).limit(1).execute().value
      async let meetups: [Gathering] = Backend.client.from("community_meetups")
        .select(Gathering.columns).eq("community_id", value: id)
        .order("position").order("weekday").order("starts_at").order("id").execute().value
      async let people: [PersonRow] = Backend.client.from("community_contacts")
        .select("position, contacts(\(Person.columns))")
        .eq("community_id", value: id).order("position").order("contact_id").execute().value
      async let places: [PlaceRow] = Backend.client.from("community_locations")
        .select("position, locations(\(Place.columns))")
        .eq("community_id", value: id).order("position").order("location_id").execute().value
      guard let kept = try await community.first else {
        draft = .failed(String(localized: "There is no such community."))
        return
      }
      draft = .loaded(Draft(
        community: kept,
        meetups: try await meetups,
        contacts: try await people.compactMap(\.contacts),
        places: try await places.compactMap(\.locations)
      ))
    } catch {
      if draft.value == nil { draft = .failed(error.loadMessage) }
    }
  }
}

private extension View {
  /// What the site refused, said once in its own words.
  func refusal(_ message: Binding<String?>) -> some View {
    alert(
      message.wrappedValue ?? "",
      isPresented: Binding(get: { message.wrappedValue != nil }, set: { if !$0 { message.wrappedValue = nil } })
    ) {
      Button("OK", role: .cancel) {}
    }
  }
}

/// A form's field under its own name: the name leads the row and stays while the field is
/// empty, so an example in the field ("handle") is never read as what the field is.
/// The row that adds a record to a list of the editor's, as Contacts adds a phone: the plus in
/// the accent before its words, so it reads as the action among the rows it follows.
private struct AddRow: View {
  let title: LocalizedStringKey

  init(_ title: LocalizedStringKey) { self.title = title }

  var body: some View {
    Label {
      Text(title)
    } icon: {
      Image(systemName: "plus.circle.fill")
    }
    .foregroundStyle(WSTokens.Color.accent)
  }
}

private struct Field: View {
  let title: LocalizedStringKey
  @Binding var text: String
  var prompt = ""
  /// The most the site keeps, where it holds the field to a length; the typing stops there.
  var limit: Int?

  init(_ title: LocalizedStringKey, text: Binding<String>, prompt: String = "", limit: Int? = nil) {
    self.title = title
    _text = text
    self.prompt = prompt
    self.limit = limit
  }

  var body: some View {
    LabeledContent(title) {
      TextField(title, text: $text, prompt: prompt.isEmpty ? nil : Text(prompt))
        .multilineTextAlignment(.trailing)
        .onChange(of: text) { _, new in
          if let limit, new.count > limit { text = String(new.prefix(limit)) }
        }
    }
  }
}

/// One field of a record: its words, Save. The site checks the value and says why where it
/// refuses; the limit here only stops the typing where the site would.
private struct FieldForm: View {
  let title: LocalizedStringKey
  let value: String
  let limit: Int
  var paragraph = false
  let save: (String) async throws -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var text = ""
  @State private var saving = false
  @State private var refused: String?

  var body: some View {
    Form {
      TextField(title, text: $text, axis: paragraph ? .vertical : .horizontal)
        .lineLimit(paragraph ? 4...12 : 1...1)
        .onChange(of: text) { _, new in if new.count > limit { text = String(new.prefix(limit)) } }
    }
    .navigationTitle(title)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .confirmationAction) {
        Button("Save") {
          saving = true
          Task {
            do {
              try await save(text.trimmingCharacters(in: .whitespacesAndNewlines))
              dismiss()
            } catch { refused = error.localizedDescription }
            saving = false
          }
        }
        .disabled(saving || text == value)
      }
    }
    .onAppear { text = value }
    .refusal($refused)
  }
}

/// A gathering: its name, when it falls, its time (on the clock, or by the sun), where, the link
/// to join where it meets online, its tags and its notes, as the dashboard's dialog asks them. A
/// new one is added whole; a kept one saves what changed.
private struct GatheringForm: View {
  let community: String
  let meetup: CommunityEditor.Gathering?
  let places: [CommunityEditor.Place]
  @Environment(\.dismiss) private var dismiss
  @State private var name = ""
  @State private var repeats = "weekly"
  @State private var weekday = 5
  @State private var nth = 1
  @State private var date = Date.now
  @State private var starts = Self.clock("13:00")
  @State private var ends = Self.clock("14:00")
  @State private var hasEnd = false
  /// Whether it starts on the clock or by the sun ("clock", "sunrise", "sunset"), and for the
  /// sun how many minutes before or after the event, as the dashboard's time fields hold them.
  @State private var by = "clock"
  @State private var minutes = 60
  @State private var side = "before"
  /// The time as the form opened on it, so a kept gathering saves its time only when it changed.
  @State private var openedTime: [String: String] = [:]
  @State private var link = ""
  @State private var place = ""
  @State private var tags = ""
  @State private var notes = ""
  @State private var saving = false
  @State private var removing = false
  @State private var refused: String?
  /// A new gathering once the site has added it, as it was sent: a Save after a later step was
  /// refused updates this one rather than adding a second.
  @State private var added: CommunityEditor.Gathering?
  /// The places to choose from: the community's as the form opened, and any added from the form
  /// itself (`AddressSearch`), so a place for a new gathering is one flow, not a step back.
  @State private var choices: [CommunityEditor.Place] = []

  /// The site's limits on a gathering's name and notes (`MEETUP_FIELDS`).
  private static let nameLimit = 60
  private static let notesLimit = 500
  private static let linkLimit = 300
  /// The furthest a start may stand from its event of the sun (`SUN_OFFSET_MAX`).
  private static let sunLimit = 360

  /// The Gregorian calendar in the phone's language and zone: the database's dates and days of
  /// the week are Gregorian whatever calendar the phone keeps.
  private static let gregorian: Calendar = {
    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = .current
    calendar.timeZone = .current
    return calendar
  }()

  var body: some View {
    Form {
      Section {
        Field("Name", text: $name, prompt: "Friday prayer, Study circle", limit: Self.nameLimit)
      }
      Section("When") {
        Picker("Repeats", selection: $repeats) {
          Text("Once").tag("once")
          Text("Every day").tag("daily")
          Text("Every week").tag("weekly")
          Text("Every other week").tag("fortnightly")
          Text("Every month").tag("monthly")
        }
        if repeats == "once" {
          DatePicker("Date", selection: $date, displayedComponents: .date)
        } else if repeats == "fortnightly" {
          DatePicker("First date", selection: $date, displayedComponents: .date)
        } else if repeats != "daily" {
          if repeats == "monthly" {
            Picker("Which", selection: $nth) {
              Text("First").tag(1)
              Text("Second").tag(2)
              Text("Third").tag(3)
              Text("Fourth").tag(4)
              Text("Last").tag(-1)
            }
          }
          Picker("Day", selection: $weekday) {
            ForEach(Array(Self.gregorian.weekdaySymbols.enumerated()), id: \.offset) { index, day in
              Text(day).tag(index)
            }
          }
        }
      }
      Section("Time") {
        Picker("Starts", selection: $by) {
          Text("On the clock").tag("clock")
          Text("By sunrise").tag("sunrise")
          Text("By sunset").tag("sunset")
        }
        if by == "clock" {
          DatePicker("Starts at", selection: $starts, displayedComponents: .hourAndMinute)
          Toggle("Ends", isOn: $hasEnd)
          if hasEnd { DatePicker("Ends at", selection: $ends, displayedComponents: .hourAndMinute) }
        } else {
          Stepper(value: $minutes, in: 0...Self.sunLimit, step: 5) {
            Text("\(minutes) minutes").monospacedDigit()
          }
          Picker("Of the event", selection: $side) {
            Text("Before").tag("before")
            Text("After").tag("after")
          }
        }
      }
      Section("Where") {
        Picker("Place", selection: $place) {
          Text("None").tag("")
          ForEach(choices) { Text($0.title).tag($0.id) }
        }
        // A place the community has not listed yet is added here and chosen as it lands, with
        // no way back to the community to add it first.
        NavigationLink {
          AddressSearch(community: community) { made in
            choices.append(made)
            place = made.id
          }
        } label: {
          AddRow("New place")
        }
        Field("Link", text: $link, prompt: "https://, where it meets online", limit: Self.linkLimit)
          .textInputAutocapitalization(.never)
          .autocorrectionDisabled()
          .keyboardType(.URL)
      }
      Section {
        Field("Tags", text: $tags, prompt: "Recitations, Open to all")
        TextField("Notes", text: $notes, axis: .vertical).lineLimit(3...8)
          .onChange(of: notes) { _, new in if new.count > Self.notesLimit { notes = String(new.prefix(Self.notesLimit)) } }
      } footer: {
        Text("Tags are set apart by commas.")
      }
      if meetup != nil {
        Section {
          Button("Remove gathering", role: .destructive) { removing = true }
        }
      }
    }
    .navigationTitle(meetup == nil ? "New gathering" : "Gathering")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .confirmationAction) {
        Button("Save", action: save).disabled(saving || name.trimmingCharacters(in: .whitespaces).isEmpty)
      }
    }
    .confirmationDialog("Remove this gathering?", isPresented: $removing, titleVisibility: .visible) {
      Button("Remove", role: .destructive) {
        guard let meetup else { return }
        run { try await Contribute.call("removeMeetup", .string(meetup.id)) }
      }
    }
    .onAppear(perform: open)
    .refusal($refused)
  }

  /// The form as the gathering stands, once.
  private func open() {
    if choices.isEmpty { choices = places }
    if openedTime.isEmpty { openedTime = timeWords }
    guard let meetup, name.isEmpty else { return }
    name = meetup.name ?? ""
    repeats = meetup.repeat ?? "weekly"
    weekday = meetup.weekday ?? 5
    nth = meetup.nth ?? 1
    if let day = Self.day(repeats == "once" ? meetup.onDate : meetup.fromDate) { date = day }
    if let at = meetup.startsAt { starts = Self.clock(at) }
    if let at = meetup.endsAt, !at.isEmpty {
      ends = Self.clock(at)
      hasEnd = true
    }
    if let sun = meetup.sun, ["sunrise", "sunset"].contains(sun) {
      by = sun
      minutes = abs(meetup.sunOffset ?? 0)
      side = (meetup.sunOffset ?? 0) > 0 ? "after" : "before"
    }
    openedTime = timeWords
    link = meetup.url ?? ""
    place = meetup.locationId ?? ""
    tags = (meetup.tags ?? []).joined(separator: ", ")
    notes = meetup.notes ?? ""
  }

  /// Its time, as the dashboard's time fields send it (`TimeDraft`): the start and the end on
  /// the clock, or the event of the sun with the minutes from it and which side.
  private var timeWords: [String: String] {
    [
      "by": by,
      "starts": Self.time(of: starts),
      "ends": by == "clock" && hasEnd ? Self.time(of: ends) : "",
      "minutes": String(minutes),
      "side": side,
    ]
  }

  /// The link as the site keeps one: https where none was typed (`websiteKept`).
  private var linked: String {
    let typed = link.trimmingCharacters(in: .whitespacesAndNewlines)
    return typed.isEmpty || typed.lowercased().hasPrefix("http://") || typed.lowercased().hasPrefix("https://") ? typed : "https://\(typed)"
  }

  /// When it falls, as the dashboard's schedule fields send it.
  private var when: AnyJSON {
    .object([
      "repeat": .string(repeats),
      "weekday": .string(String(weekday)),
      "nth": .string(String(nth)),
      "on_date": .string(repeats == "once" ? Self.words(of: date) : ""),
      "from_date": .string(repeats == "fortnightly" ? Self.words(of: date) : ""),
    ])
  }

  private var tagList: [String] {
    tags.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
  }

  private var whereDraft: AnyJSON {
    .object(["value": .string(place), "shown": .string(choices.first { $0.id == place }?.title ?? "")])
  }

  private func save() {
    let named = name.trimmingCharacters(in: .whitespaces)
    let noted = notes.trimmingCharacters(in: .whitespacesAndNewlines)
    let from = Self.time(of: starts)
    let to = by == "clock" && hasEnd ? Self.time(of: ends) : ""
    let listed = AnyJSON.array(tagList.map(AnyJSON.string))
    let tagged = tagList
    let timed = timeWords
    let time = AnyJSON.object(timed.mapValues(AnyJSON.string))
    let wasTimed = openedTime
    let url = linked
    run {
      guard let kept = meetup ?? added else {
        let made = try await Contribute.call("addMeetup", .string(community), .object([
          "name": .string(named), "time": time, "url": .string(url),
          "when": when, "tags": listed, "where": whereDraft,
        ]))
        guard let id = made.id else { return }
        // Kept before the notes are sent, so a refusal there leaves one gathering to update.
        added = CommunityEditor.Gathering(
          id: id, name: named, startsAt: from, endsAt: to, tags: tagged, locationId: place.isEmpty ? nil : place,
          url: url.isEmpty ? nil : url
        )
        openedTime = timed
        if !noted.isEmpty {
          try await Contribute.call("setMeetup", .string(id), .string(community), .string("notes"), .string(noted))
        }
        return
      }
      let id = AnyJSON.string(kept.id)
      let home = AnyJSON.string(community)
      if named != (kept.name ?? "") { try await Contribute.call("setMeetup", id, home, .string("name"), .string(named)) }
      // The schedule is one save: a repeat and what it needs go together or the row is refused.
      try await Contribute.call("setMeetupWhen", id, home, when)
      // The time is one save too: the start and the end on the clock together, or the start by
      // the sun, which the site gives the clock time it comes to today.
      if timed != wasTimed { try await Contribute.call("setMeetupTime", id, home, time) }
      if url != (kept.url ?? "") { try await Contribute.call("setMeetup", id, home, .string("url"), .string(url)) }
      if tagged != (kept.tags ?? []) { try await Contribute.call("setMeetupTags", id, home, listed) }
      if place != (kept.locationId ?? "") { try await Contribute.call("setMeetupPlace", id, home, whereDraft) }
      if noted != (kept.notes ?? "") { try await Contribute.call("setMeetup", id, home, .string("notes"), .string(noted)) }
    }
  }

  /// A save or a removal, then back to the community; a refusal stays on the form.
  private func run(_ work: @escaping () async throws -> Void) {
    saving = true
    Task {
      do {
        try await work()
        dismiss()
      } catch { refused = error.localizedDescription }
      saving = false
    }
  }

  /// A time of day as the database holds it ("13:00:00") on today, for the picker.
  private static func clock(_ time: String) -> Date {
    let parts = time.split(separator: ":").compactMap { Int($0) }
    guard parts.count >= 2 else { return .now }
    return Calendar.current.date(bySettingHour: parts[0], minute: parts[1], second: 0, of: .now) ?? .now
  }

  /// The picker's time as the site reads it, "13:00".
  private static func time(of date: Date) -> String {
    let parts = Calendar.current.dateComponents([.hour, .minute], from: date)
    return String(format: "%02d:%02d", parts.hour ?? 0, parts.minute ?? 0)
  }

  /// A date as the database holds it ("2026-11-20"), read in the Gregorian calendar whatever the
  /// phone's own.
  private static func day(_ words: String?) -> Date? {
    let parts = (words ?? "").split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    return gregorian.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12))
  }

  private static func words(of date: Date) -> String {
    let parts = gregorian.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
  }
}

/// A person to reach: their name and the ways. A new one is added by name and linked to the
/// community, then given the rest.
private struct PersonForm: View {
  let community: String
  let person: CommunityEditor.Person?
  @Environment(\.dismiss) private var dismiss
  @State private var name = ""
  @State private var phone = ""
  @State private var email = ""
  @State private var instagram = ""
  @State private var discord = ""
  @State private var saving = false
  @State private var removing = false
  @State private var refused: String?
  /// A new contact once the site has added it by name: a Save after a later step was refused
  /// updates this one rather than adding a second.
  @State private var added: CommunityEditor.Person?

  var body: some View {
    Form {
      Section {
        Field("Name", text: $name).textContentType(.name)
      }
      Section("Ways to reach them") {
        Field("Phone", text: $phone).keyboardType(.phonePad).textContentType(.telephoneNumber)
        Field("Email", text: $email).keyboardType(.emailAddress).textContentType(.emailAddress)
          .textInputAutocapitalization(.never).autocorrectionDisabled()
        Field("Instagram", text: $instagram, prompt: "handle").textInputAutocapitalization(.never).autocorrectionDisabled()
        Field("Discord", text: $discord, prompt: "username").textInputAutocapitalization(.never).autocorrectionDisabled()
      }
      if person != nil {
        Section {
          Button("Remove from this community", role: .destructive) { removing = true }
        }
      }
    }
    .navigationTitle(person == nil ? "New contact" : "Contact")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .confirmationAction) {
        Button("Save", action: save).disabled(saving || name.trimmingCharacters(in: .whitespaces).isEmpty)
      }
    }
    .confirmationDialog("Remove this contact from the community?", isPresented: $removing, titleVisibility: .visible) {
      Button("Remove", role: .destructive) {
        guard let person else { return }
        run { try await Contribute.call("unlinkContact", .string(community), .string(person.id)) }
      }
    }
    .onAppear {
      guard let person, name.isEmpty else { return }
      name = person.name ?? ""
      phone = person.phone ?? ""
      email = person.email ?? ""
      instagram = person.instagram ?? ""
      discord = person.discord ?? ""
    }
    .refusal($refused)
  }

  private func save() {
    let kept = person ?? added
    let fields: [(key: String, now: String, was: String)] = [
      ("name", name, kept?.name ?? ""),
      ("phone", phone, kept?.phone ?? ""),
      ("email", email, kept?.email ?? ""),
      ("instagram", instagram, kept?.instagram ?? ""),
      ("discord", discord, kept?.discord ?? ""),
    ].map { ($0.0, $0.1.trimmingCharacters(in: .whitespaces), $0.2) }
    run {
      var id = kept?.id
      var named = false
      if id == nil {
        id = try await Contribute.call("addContact", .string(community), .string(fields[0].now)).id
        if let id { added = CommunityEditor.Person(id: id, name: fields[0].now) }
        named = true
      }
      guard let id else { throw ContributeRefused(message: String(localized: "Not saved.")) }
      // A contact just added has its name already; the rest are sent where they hold something new.
      for field in fields where field.now != field.was && !(named && field.key == "name") {
        try await Contribute.call("setContact", .string(id), .string(field.key), .string(field.now))
      }
    }
  }

  private func run(_ work: @escaping () async throws -> Void) {
    saving = true
    Task {
      do {
        try await work()
        dismiss()
      } catch { refused = error.localizedDescription }
      saving = false
    }
  }
}

/// A place the community gathers: its notes and its ways to reach it. Its address is chosen
/// when it is added (`AddressSearch`); a place moved is a new place.
private struct PlaceForm: View {
  let community: String
  let place: CommunityEditor.Place
  @Environment(\.dismiss) private var dismiss
  @State private var notes = ""
  @State private var website = ""
  @State private var phone = ""
  @State private var email = ""
  @State private var instagram = ""
  @State private var opened = false
  @State private var saving = false
  @State private var removing = false
  @State private var refused: String?

  var body: some View {
    Form {
      Section("Address") {
        Text(place.address ?? "").foregroundStyle(WSTokens.Color.ink2)
      }
      Section("Notes") {
        TextField("Notes", text: $notes, prompt: Text("Room B3, upstairs."), axis: .vertical).lineLimit(2...6)
      }
      Section("Ways to reach it") {
        Field("Website", text: $website, prompt: "https://").keyboardType(.URL)
          .textInputAutocapitalization(.never).autocorrectionDisabled()
        Field("Phone", text: $phone).keyboardType(.phonePad)
        Field("Email", text: $email).keyboardType(.emailAddress)
          .textInputAutocapitalization(.never).autocorrectionDisabled()
        Field("Instagram", text: $instagram, prompt: "handle").textInputAutocapitalization(.never).autocorrectionDisabled()
      }
      Section {
        Button("Remove from this community", role: .destructive) { removing = true }
      }
    }
    .navigationTitle("Place")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .confirmationAction) { Button("Save", action: save).disabled(saving) }
    }
    .confirmationDialog("Remove this place from the community?", isPresented: $removing, titleVisibility: .visible) {
      Button("Remove", role: .destructive) {
        run { try await Contribute.call("unlinkLocation", .string(community), .string(place.id)) }
      }
    }
    .onAppear {
      guard !opened else { return }
      opened = true
      notes = place.notes ?? ""
      website = place.website ?? ""
      phone = place.phone ?? ""
      email = place.email ?? ""
      instagram = place.instagram ?? ""
    }
    .refusal($refused)
  }

  private func save() {
    let fields: [(key: String, now: String, was: String)] = [
      ("notes", notes, place.notes ?? ""),
      ("website", website, place.website ?? ""),
      ("phone", phone, place.phone ?? ""),
      ("email", email, place.email ?? ""),
      ("instagram", instagram, place.instagram ?? ""),
    ].map { ($0.0, $0.1.trimmingCharacters(in: .whitespacesAndNewlines), $0.2) }
    run {
      for field in fields where field.now != field.was {
        try await Contribute.call("setLocation", .string(place.id), .string(field.key), .string(field.now))
      }
    }
  }

  private func run(_ work: @escaping () async throws -> Void) {
    saving = true
    Task {
      do {
        try await work()
        dismiss()
      } catch { refused = error.localizedDescription }
      saving = false
    }
  }
}

/// A new place by its address: what is typed is suggested by the site, which asks Google, and
/// the one chosen is resolved there and linked to the community. From a gathering's form, the
/// place made is handed back (`added`) so the gathering can choose it at once.
private struct AddressSearch: View {
  let community: String
  var added: ((CommunityEditor.Place) -> Void)? = nil
  @Environment(\.dismiss) private var dismiss
  @State private var query = ""
  @State private var found: [Suggestion] = []
  @State private var adding = false
  @State private var refused: String?
  /// Why the last lookup failed, in the site's or the connection's words.
  @State private var failed: String?
  /// The last lookup answered with no place, which the site also answers where Google failed.
  @State private var none = false

  struct Suggestion: Identifiable, Hashable {
    let value: String
    let label: String
    var id: String { value }
  }

  var body: some View {
    Form {
      Section {
        TextField("Address", text: $query).textContentType(.fullStreetAddress).autocorrectionDisabled()
      }
      Section {
        ForEach(found) { place in
          Button(place.label) { add(place) }.disabled(adding)
        }
      } footer: {
        if let failed {
          Text(failed).foregroundStyle(WSTokens.Color.danger)
        } else if none {
          Text("No address found.").foregroundStyle(WSTokens.Color.ink2)
        }
      }
    }
    .navigationTitle("New place")
    .navigationBarTitleDisplayMode(.inline)
    // Asked a moment after the typing rests, the newest words alone.
    .task(id: query) {
      let words = query.trimmingCharacters(in: .whitespaces)
      guard words.count >= 3 else {
        found = []
        failed = nil
        none = false
        return
      }
      try? await Task.sleep(for: .milliseconds(350))
      guard !Task.isCancelled else { return }
      do {
        let reply = try await Contribute.call("suggestAddresses", .string(words))
        guard !Task.isCancelled else { return }
        found = (reply.value?.arrayValue ?? []).compactMap { item in
          guard let value = item.objectValue?["value"]?.stringValue, let label = item.objectValue?["label"]?.stringValue else { return nil }
          return Suggestion(value: value, label: label)
        }
        failed = nil
        none = found.isEmpty
      } catch {
        // A lookup cancelled by more typing is no failure; the next one answers.
        guard !Task.isCancelled else { return }
        found = []
        failed = error.localizedDescription
        none = false
      }
    }
    .refusal($refused)
  }

  private func add(_ place: Suggestion) {
    adding = true
    Task {
      do {
        let reply = try await Contribute.call("addLocation", .string(community), .string(place.value))
        // Titled by the suggestion's words until the editor reads the resolved address back.
        if let id = reply.id {
          added?(CommunityEditor.Place(id: id, name: "", address: place.label, notes: nil, website: nil, phone: nil, email: nil, instagram: nil))
        }
        dismiss()
      } catch { refused = error.localizedDescription }
      adding = false
    }
  }
}
