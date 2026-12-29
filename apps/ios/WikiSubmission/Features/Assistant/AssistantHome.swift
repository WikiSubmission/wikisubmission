import SwiftUI
import WSTokens

/// The chat with SubmissionAI, a screen of its own on any room's stack (`Route.chat`), held as
/// Messages holds a conversation (docs/Rules/ios.md): what was asked in a bubble at the trailing
/// edge, the answer as text on the page with the verses and works it rests on beneath it, each a
/// step to that verse, and beneath the last answer the questions to carry it on. Before anything
/// is said, the site's invitation: "Ask anything." over the day's questions as a wall of brick
/// (in a chat about a verse, a sura or a work, that named over its own questions, one to a line),
/// the field already
/// holding the caret, and in the bar's More
/// what the answers draw on. While an answer is on its way, Send becomes Stop, and what
/// was written stands. Signed in, the conversation is kept by the service and found again under
/// History; a guest's lives here until the screen goes. The caution stands once, under the last
/// answer. The backdrop behind it all takes the conversation's mood.
struct AssistantHome: View {
  /// A kept conversation to carry on.
  var conversation: UUID?
  /// The scope to begin in; Everything otherwise. A search that asks brings its own; the bar's
  /// More changes it while nothing is said.
  var scope: String?
  /// A question set in the field as it opens, for the reader to send or change: a verse to
  /// explain, a search's question, a work to ask about. An offered question never sends itself.
  var prefill: String? = nil
  /// Opens with the field focused, the keyboard up: the way in was drawn as the field.
  var typing = false
  /// One Library work the answers draw on alone, as the site's Ask on a work; the field
  /// says so, and New chat lets it go.
  var work: WorkScope? = nil
  /// A search's overview the chat opens on, as its first answer, for the reader to follow up as
  /// the site's Ask a follow-up does. Nothing is asked until they do.
  var overview: AssistantClient.Opening? = nil
  /// One verse the chat is about: named in the invitation's title, the questions to ask of it in
  /// place of the day's, and the first question names it where it does not already.
  /// Like a sura or a work, it is the chat's attachment (`ChatAttachment`): over the composer
  /// until the first question carries it, then above that question.
  var verse: VerseKey? = nil
  /// One sura the chat is about, by number: the questions to ask of it in place of the day's, and
  /// the first question names it where it does not already, as the site's Ask in a sura's menu.
  var sura: Int? = nil

  /// A Library work a conversation is about: its id for the service, its title for the reader.
  struct WorkScope: Hashable {
    let id: String
    let title: String
  }

  struct Message: Identifiable {
    let id = UUID()
    let role: String
    var text: String
    var sources: [AssistantClient.Source] = []
    var failed = false
    /// Why the service did not answer, drawn as a notice rather than as an answer.
    var refusal: AssistantClient.Refusal?
    /// Stopped or failed partway, as stored.
    var cutShort = false
    /// Its text withheld: it drew on material the account can no longer read.
    var withheld = false
    /// Stopped before its first words, which may be asked again.
    var stopped = false
    /// Asked for deeper, answered in Fast since the day's deeper answers were spent, which the
    /// answer says above itself.
    var fellBack = false
    /// The send it answered, kept so a failed one can be asked again under the same name.
    var request: UUID?
    var question: String?
    /// The text set as blocks once per update, so the view never parses it again on a redraw.
    var blocks: [AiBlockText] = []
    /// A guest's answer as the service sealed it, which lets the chat be shared as its own words.
    var sealed: AssistantClient.Sealed?
    /// What the reader might ask next, written by the service a moment after the answer was done.
    var followUps: [String] = []
  }

  /// Openings for a chat, the site's (`CHAT_EXAMPLES` in `apps/web/content/assistant.ts`).
  static let openings = [
    "Why was the Quran revealed in Arabic?",
    "What does the Quran say about intercession?",
    "How should the Contact Prayers be observed?",
  ]

  @State private var draft = ""
  /// Whether the scope and work the screen was opened with are taken.
  @State private var tookRoute = false
  /// Whether a signed-in reader asks for deeper answers, chosen in the composer (`modeMenu`).
  @AppStorage(AssistantClient.deepKey) private var deep = false
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  /// Whether the backdrop, faded out after an answer, has stopped its clock.
  @State private var drawingAsleep = false
  @State private var tookConversation = false
  @State private var seeded = false
  @State private var about: VerseKey?
  /// The day's allowance in a sheet, from the bar's gauge.
  @State private var showsUsage = false
  @State private var showsAIConsent = false
  private let allowance = AllowanceStore.shared
  @State private var opening = false
  /// Settings, raised for a guest to sign in when the day's share is spent.
  @State private var showsSettings = false
  @Environment(\.pageMargin) private var margin
  /// A short screen, a phone on its side: the invitation keeps to its title and one row of
  /// questions, which is all the room above the field holds.
  @Environment(\.verticalSizeClass) private var heightClass
  @FocusState private var focused: Bool
  @Environment(\.openURL) private var openURL
  @Environment(Session.self) private var session
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @State private var asked = false
  private let scopes = Scopes.shared
  /// The chat's link, once made, in the share sheet.
  /// The chat's share sheet (`ShareChatSheet`), raised from Share under the last answer.
  @State private var sharingChat = false
  /// The deletion from the bar's More, asked first.
  @State private var deleting = false
  @State private var deleteFailed = false

  /// The conversation, held apart from the screen (`ChatSession`): resumed where the chat is
  /// opened with no subject of its own, a new one where it is opened on a verse, a work, a
  /// question, an overview or another kept conversation.
  @State private var chat: ChatSession

  init(
    conversation: UUID? = nil, scope: String? = nil, prefill: String? = nil, typing: Bool = false,
    work: WorkScope? = nil, overview: AssistantClient.Opening? = nil, verse: VerseKey? = nil,
    sura: Int? = nil
  ) {
    self.conversation = conversation
    self.scope = scope
    self.prefill = prefill
    self.typing = typing
    self.work = work
    self.overview = overview
    self.verse = verse
    self.sura = sura
    // Only read here, never changed: a view is made again on every redraw of its stack, and the
    // new conversation becomes the current one as the screen comes in (`begin`).
    // A kept conversation opened again is the one in hand where it is that one. Otherwise every
    // way in starts a new chat, except a plain one while the last is still writing its answer: it
    // comes back to that answer rather than stopping it.
    let current = ChatStore.current
    let subject = prefill?.isEmpty == false || work != nil || overview != nil || verse != nil || sura != nil
    let resumes = conversation.map { $0 == current.conversationID } ?? (!subject && current.answering)
    _chat = State(initialValue: resumes ? current : ChatSession())
  }

  // The conversation's parts, as the screen reads and writes them.
  private var messages: [Message] { get { chat.messages } nonmutating set { chat.messages = newValue } }
  private var answering: Bool { chat.answering }
  private var chosenScope: String { get { chat.chosenScope } nonmutating set { chat.chosenScope = newValue } }
  private var aboutWork: WorkScope? { get { chat.aboutWork } nonmutating set { chat.aboutWork = newValue } }
  private var aboutVerse: VerseKey? { get { chat.aboutVerse } nonmutating set { chat.aboutVerse = newValue } }
  private var aboutSura: Int? { get { chat.aboutSura } nonmutating set { chat.aboutSura = newValue } }
  private var conversationID: UUID? { get { chat.conversationID } nonmutating set { chat.conversationID = newValue } }
  private var seed: AssistantClient.Opening? { get { chat.seed } nonmutating set { chat.seed = newValue } }
  private var guestLink: (count: Int, url: URL)? { get { chat.guestLink } nonmutating set { chat.guestLink = newValue } }

  private var signedIn: Bool { session.user != nil }
  /// A deeper answer is asked for only by an account, the one the service gives it to.
  private var asksDeep: Bool { signedIn && deep }

  var body: some View {
    ScrollViewReader { proxy in
      ScrollView {
        // A plain stack: an answer growing in a lazy one shifts what stands below it.
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          // As a thread of messages: an answer close under its question, a new question a
          // step apart from the turn before it.
          VStack(alignment: .leading, spacing: 0) {
            ForEach(messages) { message in
              let last = message.id == messages.last?.id
              let asked = shown(message)
              MessageView(
              message: message, question: asked.text, attachment: asked.subject,
              openAttachment: { openSubject($0) }, writing: answering && last,
              share: shareAction(last: last),
              followUps: last && !answering ? followUps(after: message) : [],
              ask: askFollowUp,
              retry: { retry(message) },
              useFast: {
                deep = false
                retry(message, deep: false)
              },
              signIn: { showsSettings = true }, openVerse: { about = $0 }, openDocument: openDocument
              )
              .padding(.top, message.id == messages.first?.id ? 0 : message.role == "user" ? WSTokens.Space.lg : WSTokens.Space.md)
              // A question sent rises into place from the field, as a message does; the answer's
              // bubble comes in beside it.
              .transition(reduceMotion ? .opacity : .move(edge: .bottom).combined(with: .opacity))
              .id(message.id)
            }
          }
        }
        .pageMargins()
        .padding(.vertical, WSTokens.Space.md)
        .frame(maxWidth: WSTokens.Screen.reading)
        .frame(maxWidth: .infinity)
      }
      // Before anything is said, the invitation fills the screen above the composer.
      .overlay {
        if messages.isEmpty, !opening { invitation.transition(.opacity) }
      }
      .scrollDismissesKeyboard(.interactively)
      // A question asked stands at the top, its answer unfolding beneath it.
      .onChange(of: messages.count) {
        if let asked = messages.last(where: { $0.role == "user" }) {
          withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { proxy.scrollTo(asked.id, anchor: .top) }
        }
      }
    }
    .safeAreaInset(edge: .bottom) { composer }
    .background(alignment: .top) { backdrop }
    .background(WSTokens.Color.page.ignoresSafeArea())
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.page), value: messages.isEmpty)
    .task { await begin() }
    // Left mid-answer, popped or covered, the answer goes on: the conversation is held apart
    // from the screen and stands written when the chat is opened again.
    .navigationTitle("SubmissionAI")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      // While the field is being typed in, the bar holds the checkmark that puts the keyboard
      // away, as Notes and Messages do; otherwise New chat and More.
      if focused {
        DoneItem { focused = false }
      } else {
        TrailingItems(
          canStartNew: !messages.isEmpty,
          level: allowance.allowance?.level,
          newChat: reset, usage: { showsUsage = true }
        ) { moreMenu }
      }
    }
    .sheet(isPresented: $showsAIConsent) { AIConsentSheet() }
    .sheet(isPresented: $showsUsage) { UsageSheet(signedIn: signedIn).environment(session) }
    .task {
      await Suggestions.shared.load()
      if openings.isEmpty { openings = Suggestions.shared.questions.shuffled() }
    }
    // The day's allowance, for the bar's gauge and the mode menu's count; read again once each
    // answer ends, since the service spends it while answering, after the question is added.
    .task(id: "\(signedIn) \(messages.count) \(answering)") { await allowance.load(signedIn: signedIn) }
    .sheet(item: $about) { key in
      NavigationStack { VerseSheet(key: key) }
        .environment(player).environment(router).environment(session)
        .presentationDetents([.medium, .large])
    }
    .sheet(isPresented: $showsSettings) {
      NavigationStack { SettingsView() }.environment(session).environment(player).environment(router)
    }
    .shareChatSheet(isPresented: $sharingChat, chatSharing)
    .alert("Delete this chat?", isPresented: $deleting) {
      Button("Delete", role: .destructive, action: deleteChat)
      Button("Cancel", role: .cancel) {}
    } message: {
      Text(signedIn && conversationID != nil ? "It is removed from your chats on every device. This cannot be undone." : "This cannot be undone.")
    }
    .alert("The chat was not deleted. Try again.", isPresented: $deleteFailed) {}
  }

  /// The bar's More, each item with its symbol as the system's menus set them: an account's Chats
  /// first, its kept conversations; while nothing is said, what the answers draw on, as the site's
  /// Answers from (a work asked about stands checked until a scope is chosen, which lets it go);
  /// once something is, Share chat, and Delete chat last, asked first. New chat stands in the bar.
  /// How deep an answer goes is chosen in the composer, where the next message is written
  /// (`modeMenu`).
  @ViewBuilder private var moreMenu: some View {
    Menu {
      if signedIn {
        Section { Button("Chats", systemImage: "clock.arrow.circlepath") { router.show(.conversations) } }
      }
      // The answer mode, as the field's own menu sets it, for an account.
      if signedIn { modeChoices.pickerStyle(.menu) }
      if messages.isEmpty {
        Picker(selection: scopeChoice) {
          if let aboutWork { Text(aboutWork.title).tag(Self.workTag) }
          ForEach(scopes.all) { Text($0.label).tag($0.id) }
        } label: {
          Label("Answers from", systemImage: "books.vertical")
        }
        .pickerStyle(.menu)
      } else {
        if canShare { Button("Share Chat", systemImage: "square.and.arrow.up", action: shareChat) }
        Section { Button("Delete Chat", systemImage: "trash", role: .destructive) { deleting = true } }
      }
    } label: {
      Label("More", systemImage: "ellipsis")
    }
  }

  /// The tag the work asked about stands under in the scope's picker, which no shelf's slug can be.
  private static let workTag = ":work"

  /// The scope chosen in More: the work asked about while there is one, and a scope chosen lets it go.
  private var scopeChoice: Binding<String> {
    Binding(
      get: { aboutWork == nil ? chosenScope : Self.workTag },
      set: { picked in
        guard picked != Self.workTag else { return }
        aboutWork = nil
        chosenScope = picked
      }
    )
  }

  /// The backdrop behind the chat, subtle throughout and always in the accent's violet, there only
  /// while it has something to say: quiet behind the invitation; from the send to its first words
  /// a little stronger and quicker, never a change of color; as the words come it settles fainter
  /// still; once the answer is done it fades slowly away, leaving the reader with the words, and
  /// stands still until the next question or a new chat brings it back (`BackdropGlide` eases its
  /// strength, the clock its pace).
  private var backdrop: some View {
    let phase = drawingPhase
    return Backdrop(
      prominence: 1,
      pace: phase == .awaiting ? 2.2 : (phase == .writing ? 1.4 : 1),
      hue: WSTokens.Color.accent
    )
    .frame(height: WSTokens.Figure.hero * (messages.isEmpty ? 2.2 : 1.6))
    .opacity(phase.opacity)
    .ignoresSafeArea(edges: .top)
    // Quick to rise as the question goes, slow to settle as the words come, slowest to leave.
    .animation(phase.curve, value: phase)
    // Faded out, its clock stops too, so a long read costs nothing.
    .transformEnvironment(\.decorativeMotion) { if drawingAsleep { $0 = false } }
    .task(id: phase) {
      guard phase == .rest else { drawingAsleep = false; return }
      try? await Task.sleep(for: .seconds(WSTokens.Motion.trace))
      if !Task.isCancelled { drawingAsleep = true }
    }
  }

  /// Where the conversation stands, for the backdrop.
  private var drawingPhase: DrawingPhase {
    if messages.isEmpty { .invite } else if awaiting { .awaiting } else if answering { .writing } else { .rest }
  }

  /// An answer asked for whose first words have not come yet.
  private var awaiting: Bool {
    answering && messages.last.map { $0.role == "assistant" && $0.text.isEmpty } == true
  }

  /// Before anything is said, as the site's chat invites: the sparkle and "Ask anything." standing
  /// in the middle on the backdrop, and above the composer, where the thumb is, the day's questions
  /// as a wall that runs the screen's full width, then what the question draws on. A question
  /// pressed fills the field for the reader to send or change; nothing is sent for them. On a short
  /// screen the sparkle is left out and the wall is one row, so nothing spills under the bar above
  /// or the field below.
  /// A chat about a verse, a sura or a work is invited the same way, named in the title, the subject
  /// itself shown only as the attachment over the composer. Its own few questions stand one to a
  /// line, in their order, at the edge the attachment and the field keep; dealt into a wall they
  /// stood ragged, a row wider than the page.
  private var invitation: some View {
    let short = heightClass == .compact
    return VStack(spacing: short ? WSTokens.Space.sm : WSTokens.Space.lg) {
      Spacer(minLength: short ? WSTokens.Space.sm : WSTokens.Space.lg)
      VStack(spacing: WSTokens.Space.sm) {
        if !short { Image(systemName: "sparkles").font(.largeTitle).foregroundStyle(WSTokens.Color.ink1) }
        (aboutWork.map { Text("Ask about \($0.title)") }
          ?? aboutVerse.map { Text("Ask about \($0.description)") }
          ?? aboutSura.map { Text("Ask about Sura \($0)") }
          ?? Text("Ask anything."))
          .role(WSTokens.Role.title).foregroundStyle(WSTokens.Color.ink1)
          .multilineTextAlignment(.center)
          // A work's long title wraps, up to three lines, rather than cut to one when the keyboard
          // leaves the invitation less room.
          .lineLimit(3)
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityAddTraits(.isHeader)
        if signedIn { modeMenu { modePill } }
      }
      .frame(maxWidth: .infinity)
      .pageMargins()
      Spacer(minLength: short ? WSTokens.Space.sm : WSTokens.Space.lg)
      Group {
        if let asked = subjectOpenings, !short {
          VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
            ForEach(asked, id: \.self) { question in
              Button(question) { take(question) }.glassAction(size: .small)
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .pageMargins()
        } else {
          Bricks(items: subjectOpenings ?? openings, rows: short ? 1 : 3, weight: \.count, pick: take) { Text($0) }
        }
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel("Questions to ask")
      // A question of one's own being written sends the day's away; an empty field brings them back.
      .opacity(draft.isEmpty ? 1 : 0)
      .allowsHitTesting(draft.isEmpty)
      .accessibilityHidden(!draft.isEmpty)
      .animation(.easeOut(duration: WSTokens.Motion.fast), value: draft.isEmpty)
      .padding(.bottom, WSTokens.Space.sm)
    }
    .frame(maxWidth: WSTokens.Screen.reading)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }

  /// The questions to ask of what the chat is about; nil for one about everything.
  private var subjectOpenings: [String]? {
    aboutWork != nil ? Self.workOpenings : aboutVerse.map(Self.verseOpenings) ?? aboutSura.map(Self.suraOpenings)
  }

  /// What the conversation is about, as the chat attaches it; nil for one about everything.
  private var subject: ChatSubject? { ChatSubject(work: aboutWork, verse: aboutVerse, sura: aboutSura) }

  /// A message as the chat shows it: a question as it was typed and, on the one that carried the
  /// conversation's subject, that subject as its attachment. The first question carries it; one
  /// sent with its subject named ahead of it carries that one, as the site's `shownQuestions`.
  private func shown(_ message: Message) -> (text: String, subject: ChatSubject?) {
    guard message.role == "user" else { return (message.text, nil) }
    if let split = ChatSubject.split(message.text) { return (split.question, split.subject) }
    let first = messages.first(where: { $0.role == "user" })?.id == message.id
    return (message.text, first ? subject : nil)
  }

  /// An attachment pressed: a verse's sheet over the chat, or the sura in the reader. A work's
  /// attachment opens nothing, since the chat holds the work's id and not its address.
  private func openSubject(_ subject: ChatSubject) {
    switch subject {
    case .verse(let key): about = key
    case .sura(let n): router.show(.sura(n))
    case .work: break
    }
  }

  /// The subject over the composer before anything is asked, at the field's leading end as
  /// Messages sets an attachment waiting to be sent; its dismiss lets the subject go, and the chat
  /// is about everything again. Gone once the first question carries it.
  @ViewBuilder private var waitingAttachment: some View {
    if messages.isEmpty, !opening, let subject {
      ChatAttachment(subject: subject, dismiss: {
        withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) {
          aboutWork = nil
          aboutVerse = nil
          aboutSura = nil
        }
      })
      .frame(maxWidth: .infinity, alignment: .leading)
      .transition(.opacity)
    }
  }

  /// The questions a chat about one sura opens with, as the site's (`suraOpenings` in
  /// `apps/web/content/assistant.ts`).
  static func suraOpenings(_ n: Int) -> [String] {
    [
      String(localized: "Summarize sura \(n)."),
      String(localized: "What are the main themes of sura \(n)?"),
      String(localized: "What is the context of sura \(n)?"),
      String(localized: "How does sura \(n) apply today?"),
    ]
  }

  /// The questions a chat about one verse opens with, as the site's (`verseOpenings` in
  /// `apps/web/content/assistant.ts`).
  static func verseOpenings(_ key: VerseKey) -> [String] {
    let verse = key.description
    return [
      VerseCopy.question([key]),
      String(localized: "What is the context of verse \(verse)?"),
      String(localized: "Which verses relate to \(verse)?"),
      String(localized: "How does \(verse) apply today?"),
    ]
  }

  /// The questions offered under the last answer: the ones the service wrote from the question
  /// and the answer, as the site offers them. None come, none show.
  private func followUps(after message: Message) -> [String] {
    guard message.role == "assistant", message.refusal == nil, !message.withheld, !message.stopped else { return [] }
    return message.followUps
  }

  /// A question of the day, taken into the field with the caret after it, for the reader to send.
  private func take(_ question: String) {
    draft = question
    focused = true
  }

  @State private var openings: [String] = Suggestions.shared.questions.shuffled()

  /// The questions a chat about one work opens with: any work answers them, where the day's are
  /// about the whole of the library. The site offers the same (`WORK_OPENINGS`).
  private static let workOpenings = [
    String(localized: "Summarize it"),
    String(localized: "Its main points"),
    String(localized: "The verses it cites"),
    String(localized: "Who wrote it"),
    String(localized: "Explain it simply"),
    String(localized: "What it argues"),
    String(localized: "Its strongest evidence"),
    String(localized: "Words it explains"),
    String(localized: "What it asks of the reader"),
    String(localized: "How it ties to the Quran"),
  ]

  /// What the empty field says: a follow-up once something is said, else the work asked about, else anything.
  private var prompt: String {
    if !messages.isEmpty { return String(localized: "Ask a follow-up") }
    if let aboutVerse { return String(localized: "Ask about \(aboutVerse.description)") }
    if let aboutSura { return String(localized: "Ask about Sura \(aboutSura)") }
    if let aboutWork { return String(localized: "Ask about \(aboutWork.title)") }
    return String(localized: "Ask anything")
  }

  /// The field as Messages sets it: one capsule of glass at the page's margins that rounds into
  /// a card as the question grows to five lines, the prompt in the third ink, and Send rising
  /// inside its trailing end only once there is something to send (Stop while an answer is on its
  /// way). At its leading end, for an account, how deep the next answer goes (`modeMenu`), as
  /// ChatGPT sets its mode; a guest, never given a deeper answer, has the sparkle there. While it
  /// is typed in, its rim takes the accent, the live state of a field; while the next answer goes
  /// deeper, the rim keeps the accent and the glass takes its wash, so it is never sent deeper
  /// unawares. Over it, before anything is asked, what the chat is about (`waitingAttachment`).
  private var composer: some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Space.hit / 2, style: .continuous)
    let showsButton = canSend || answering
    let rim: Color = asksDeep ? WSTokens.Color.accent : (focused ? WSTokens.Color.accent.opacity(0.6) : .clear)
    let field = HStack(alignment: .bottom, spacing: WSTokens.Space.xs) {
      if signedIn {
        // Its room only: the menu itself stands over it at the top (below), so it keeps to the
        // first line as the question grows while Send keeps to the last. A frame reaching for
        // the full height here would stretch the whole row down the screen.
        modeGlyph.hidden()
      } else {
        Image(systemName: "sparkles")
          .font(.body)
          .foregroundStyle(focused ? WSTokens.Color.accent : WSTokens.Color.ink3)
          .frame(width: WSTokens.Space.lg, height: WSTokens.Space.hit)
          .padding(.leading, WSTokens.Space.sm)
          .accessibilityHidden(true)
      }
      TextField(
        "",
        text: $draft,
        prompt: Text(prompt).foregroundStyle(WSTokens.Color.ink3),
        axis: .vertical
      )
      .role(WSTokens.Role.body)
      .foregroundStyle(WSTokens.Color.ink1)
      .lineLimit(1...5)
      .focused($focused)
      .padding(.vertical, (WSTokens.Space.hit - WSTokens.Role.body.lineHeight) / 2)
      .frame(minHeight: WSTokens.Space.hit)
      .submitLabel(.send)
      .onSubmit(send)
      .accessibilityLabel(prompt)
      if showsButton {
        sendButton.transition(.scale(scale: 0.6).combined(with: .opacity))
      } else {
        Spacer().frame(width: WSTokens.Space.sm)
      }
    }
    .overlay(alignment: .topLeading) { if signedIn { modeMenu { modeGlyph } } }
    .floatingGlass(in: shape, tint: asksDeep ? WSTokens.Color.accentWash : nil)
    .overlay(shape.strokeBorder(rim, lineWidth: WSTokens.hairline * 2))
    .contentShape(shape)
    .onTapGesture { focused = true }
    .animation(WSTokens.Motion.Spring.light, value: showsButton)
    .animation(.easeOut(duration: WSTokens.Motion.fast), value: focused)
    // The mode's capsule grows from its glyph; under Reduce Motion it simply stands changed.
    .animation(reduceMotion ? nil : WSTokens.Motion.Spring.light, value: asksDeep)
    return VStack(spacing: WSTokens.Space.xs) {
      waitingAttachment
      field
    }
    .pageMargins()
    .padding(.top, WSTokens.Space.sm)
    .padding(.bottom, WSTokens.Space.xs)
    // The page rises to meet the composer, so an answer scrolling under it fades rather than
    // running into the field.
    .background(
      LinearGradient(colors: [WSTokens.Color.page.opacity(0), WSTokens.Color.page], startPoint: .top, endPoint: UnitPoint(x: 0.5, y: 0.45))
        .ignoresSafeArea()
    )
  }

  /// Send, or while an answer is on its way, Stop, as Messages and the site's dock hold it.
  private var sendButton: some View {
    let ink: Color = answering ? WSTokens.Color.page : (canSend ? WSTokens.Color.accentInk : WSTokens.Color.ink3)
    let fill: Color = answering ? WSTokens.Color.ink1 : (canSend ? WSTokens.Color.tinted : WSTokens.Color.fill)
    let action: () -> Void = answering ? stop : send
    return Button(action: action) {
      Image(systemName: answering ? "stop.fill" : "arrow.up")
        .font(answering ? Font.footnote.weight(.semibold) : Font.body.weight(.semibold))
        .foregroundStyle(ink)
        .frame(width: WSTokens.Space.hitSm, height: WSTokens.Space.hitSm)
        .background(fill, in: Circle())
        .contentTransition(.symbolEffect(.replace))
    }
    .buttonStyle(.plain)
    .padding(WSTokens.Space.xs)
    .disabled(!canSend && !answering)
    .accessibilityLabel(answering ? "Stop" : "Send")
  }

  private var canSend: Bool {
    !answering && !opening && !draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
  }

  /// How deep the next answer goes, the site's Fast turned the other way, chosen as ChatGPT
  /// chooses its mode: a press opens Fast and Deeper, each with its symbol and a line on what it
  /// does, the one chosen checked, and beneath them how many deeper answers the day has left.
  /// The menu keeps its order opening upward, so Fast stands first wherever it opens.
  /// Fast and Deeper, each with its symbol and a line on what it does, the one chosen checked:
  /// the field's mode menu holds them inline, More as a submenu.
  private var modeChoices: some View {
    Picker(selection: $deep) {
      Label {
        Text("Fast")
        Text("Quick answers")
      } icon: {
        Image(systemName: "bolt")
      }
      .tag(false)
      Label {
        Text("Deeper")
        Text("Reads more before it answers, slower")
      } icon: {
        Image(systemName: "brain")
      }
      .tag(true)
    } label: {
      Label("Mode", systemImage: asksDeep ? "brain" : "bolt")
    }
  }

  private func modeMenu<Face: View>(@ViewBuilder label: () -> Face) -> some View {
    Menu {
      modeChoices
        .pickerStyle(.inline)
        .labelsHidden()
      if let left = deeperLeft {
        Section { Text(left == 0 ? "No deeper answers left today" : "\(left) deeper answers left today") }
      }
    } label: {
      label().contentShape(Rectangle())
    }
    .menuOrder(.fixed)
    .menuIndicator(.hidden)
    .accessibilityLabel("Answer mode")
    .accessibilityValue(asksDeep ? "Deeper" : "Fast")
  }

  /// The mode at the field's leading end, its glyph alone in a circle in the accent: Fast on the
  /// plain fill; Deeper on the accent's wash. It is set in from the field's rounded
  /// end as far as it stands from its top. The invitation names it (`modePill`).
  private var modeGlyph: some View {
    Image(systemName: asksDeep ? "brain" : "bolt")
      .contentTransition(.symbolEffect(.replace))
      .role(WSTokens.Role.labelSm, weight: .semibold)
      .foregroundStyle(WSTokens.Color.accent)
      .frame(width: WSTokens.Space.hitXs, height: WSTokens.Space.hitXs)
      .background(asksDeep ? WSTokens.Color.accentWash : WSTokens.Color.fill, in: Circle())
      .frame(height: WSTokens.Space.hit)
      .padding(.leading, (WSTokens.Space.hit - WSTokens.Space.hitXs) / 2)
  }

  /// The mode named under "Ask anything." before anything is said, so the reader knows which it
  /// is before the first question: the composer's glyph with its name, in the same tones, opening
  /// the same menu.
  private var modePill: some View {
    HStack(spacing: WSTokens.Space.xs / 2) {
      Image(systemName: asksDeep ? "brain" : "bolt")
        .contentTransition(.symbolEffect(.replace))
      Text(asksDeep ? "Deeper" : "Fast")
    }
    .role(WSTokens.Role.labelSm, weight: .semibold)
    .foregroundStyle(asksDeep ? WSTokens.Color.accent : WSTokens.Color.ink2)
    .padding(.horizontal, WSTokens.Space.sm)
    .frame(height: WSTokens.Space.hitXs)
    .background(asksDeep ? WSTokens.Color.accentWash : WSTokens.Color.fill, in: Capsule())
  }

  /// Deeper answers left today, where the account's allowance is read and gives any.
  private var deeperLeft: Int? {
    guard allowance.signedIn, let day = allowance.allowance, day.deeper > 0 else { return nil }
    return day.deeperLeft
  }

  // MARK: The conversation

  /// As the screen opens: the scopes, the conversation to carry on, or the offered question once,
  /// set in the field.
  private func begin() async {
    ChatStore.adopt(chat)
    // A search's overview stands as the first answer at once, the field ready for the follow-up.
    if !seeded, let overview {
      seeded = true
      seed = overview
      var answer = Message(role: "assistant", text: overview.text, sources: overview.sources)
      answer.blocks = AiBlockText.set(overview.text, sources: overview.sources, cards: .whole)
      answer.sealed = overview.sealed
      messages = [Message(role: "user", text: overview.question), answer]
      // Signed in, it is a saved conversation at once, in Chats and shareable before anything is
      // written; where that fails, the first message carries the overview as before.
      if signedIn {
        let id = UUID()
        conversationID = id
        Task {
          await scopes.load()
          if (try? await AssistantClient.open(conversation: id, opening: overview, scope: scope ?? chosenScope, work: aboutWork?.id)) != nil,
            conversationID == id {
            seed = nil
          }
        }
      }
    }
    // The field takes the focus once the screen has come in (a focus asked for during the push
    // is dropped), not after the scopes are read.
    if typing, !asked, prefill?.isEmpty ?? true {
      asked = true
      Task {
        try? await Task.sleep(for: .seconds(WSTokens.Motion.page))
        focused = true
      }
    }
    await scopes.load()
    // The way in's scope and work once: the screen appears again after whatever was pushed over
    // it, and a scope chosen in More or a work let go stays as it was left.
    if !tookRoute {
      tookRoute = true
      // A conversation resumed keeps what it was about.
      if messages.isEmpty {
        if let scope { chosenScope = scope }
        if let work { aboutWork = work }
        if let verse { aboutVerse = verse }
        if let sura { aboutSura = sura }
      }
    }
    if !tookConversation, let conversation, signedIn, conversation != conversationID {
      tookConversation = true
      await load(conversation)
      return
    }
    if !asked, let prefill, !prefill.isEmpty {
      asked = true
      draft = prefill
      focused = true
    }
  }

  /// A kept conversation, in place of what is here.
  private func load(_ id: UUID) async {
    opening = true
    defer { opening = false }
    do {
      let stored = try await Conversations.messages(id)
      conversationID = id
      aboutWork = try? await Conversations.work(of: id)
      messages = stored.map { turn in
        var message = Message(role: turn.role, text: turn.withheld == true ? "" : turn.text, sources: turn.sources ?? [])
        message.cutShort = turn.status != "done"
        message.withheld = turn.withheld == true
        return message
      }
      // The last answer, cut short, can be asked again: under its own send, so the service puts
      // the new answer in its place.
      if let last = stored.last, last.role == "assistant", last.status != "done", stored.count >= 2,
        let request = (try? await Conversations.requests(id))?[last.seq] {
        messages[messages.count - 1].request = request
        messages[messages.count - 1].question = stored[stored.count - 2].text
      }
    } catch {
      messages = [Message(role: "assistant", text: String(localized: "This conversation could not be opened just now."), failed: true)]
    }
  }

  /// A new conversation: nothing said, the scope free again, the work let go.
  /// Deletes the chat: a kept conversation from the account, then the screen starts over; a
  /// guest's, kept nowhere, simply goes.
  private func deleteChat() {
    guard signedIn, let id = conversationID else { return reset() }
    stop()
    Task {
      do {
        try await Conversations.remove(id)
        reset()
      } catch {
        deleteFailed = true
      }
    }
  }

  private func reset() {
    tookConversation = true
    stop()
    messages = []
    conversationID = nil
    aboutWork = nil
    aboutVerse = nil
    aboutSura = nil
    guestLink = nil
    seed = nil
    draft = ""
  }

  /// Whether the chat can be shared as it stands: a kept conversation once anything is answered;
  /// a guest's when every answer is whole and sealed (an answer drawn on protected material has
  /// no seal and keeps the chat off any link), as the site's `guestShareable` asks.
  private var canShare: Bool {
    guard !answering, messages.first?.role == "user", messages.contains(where: { $0.role == "assistant" }),
      messages.allSatisfy({ !$0.failed && !$0.withheld && !$0.stopped && !$0.cutShort })
    else { return false }
    if signedIn { return conversationID != nil }
    return messages.allSatisfy { $0.role != "assistant" || $0.sealed != nil }
  }

  /// Share, under the last answer alone and only while the chat can be shared: it opens the share
  /// sheet, as the site's Share this chat does, rather than making a link at once.
  private func shareAction(last: Bool) -> (() -> Void)? {
    guard last, canShare else { return nil }
    return shareChat
  }

  private func shareChat() {
    guard canShare else { return }
    sharingChat = true
  }

  /// What the share sheet works on: a kept conversation's link, which carries on to the newer
  /// messages and is taken back with Stop sharing, or a guest's copy of the chat as it stands,
  /// made again once more is said.
  private var chatSharing: ShareChatSheet.Sharing {
    if signedIn, let conversationID {
      return .init(
        current: { try? await Conversations.sharedLink(conversationID) },
        make: { try await Conversations.share(conversationID) },
        stop: { try await Conversations.unshare(conversationID) },
        note: "Anyone with the link can read this chat as it is now. Answers drawn from material only the team can read are left out."
      )
    }
    let count = messages.count
    return .init(
      current: { guestLink?.count == count ? guestLink?.url : nil },
      make: {
        let turns = messages.map { AssistantClient.SharedTurn(role: $0.role, text: $0.text, sealed: $0.sealed) }
        let share = try await AssistantClient.shareGuest(scope: chosenScope, work: aboutWork?.id, turns: turns)
        let url = Conversations.link(share)
        guestLink = (count, url)
        return url
      },
      stop: nil,
      note: "Anyone with the link can read this chat as it is now. The link stays as it is; sharing again after more is said makes a new one."
    )
  }

  /// A document cited opens in the app, over the chat, which the way back returns to.
  private func openDocument(_ route: Route) { router.show(route) }

  private func send() {
    let question = draft.trimmingCharacters(in: .whitespacesAndNewlines)
    guard canSend else { return }
    guard AIConsent.allowed() else {
      focused = false
      showsAIConsent = true
      return
    }
    draft = ""
    // The keyboard goes as the question does, so the answer has the screen.
    focused = false
    ask(Self.naming(question, aboutVerse, sura: aboutSura, first: messages.isEmpty), request: UUID(), deep: asksDeep)
  }

  /// A follow-up pressed beneath an answer, asked at once as if it were typed and sent; the field
  /// keeps what was being written in it.
  private func askFollowUp(_ question: String) {
    guard !answering, !opening else { return }
    guard AIConsent.allowed() else {
      focused = false
      showsAIConsent = true
      return
    }
    focused = false
    ask(Self.naming(question, aboutVerse, sura: aboutSura, first: messages.isEmpty), request: UUID(), deep: asksDeep)
  }

  /// A chat's first question about its verse or its sura names it where it does not already, so
  /// the service knows what "it" is: "About verse 2:255: What does the throne mean?", "About sura
  /// 78: What is it about?", as the site's (`aboutVerse`, `aboutSura`).
  static func naming(_ question: String, _ verse: VerseKey?, sura: Int? = nil, first: Bool) -> String {
    guard first else { return question }
    if let verse {
      return names(question, verse) ? question : ChatSubject.verseLead(verse.description) + question
    }
    if let sura {
      return names(question, sura: sura) ? question : ChatSubject.suraLead(String(sura)) + question
    }
    return question
  }

  /// Whether the words name the sura by its number, "sura 78" in "Is Sura 78 about the Day?",
  /// never in "sura 780" or "sura 78:1", as the site's `namesSura`.
  static func names(_ text: String, sura: Int) -> Bool {
    text.range(of: "\\bsura\\s+\(sura)(?![\\d:])", options: [.regularExpression, .caseInsensitive]) != nil
  }

  /// Whether the words name the verse's key itself, not a longer number around it: "79:18" in
  /// "Is 79:18 literal?", never in "79:180" or "179:18", as the site's `namesVerse`.
  static func names(_ text: String, _ verse: VerseKey) -> Bool {
    let key = verse.description
    var from = text.startIndex
    while let found = text.range(of: key, range: from..<text.endIndex) {
      let before = found.lowerBound == text.startIndex ? nil : text[text.index(before: found.lowerBound)]
      let after = found.upperBound == text.endIndex ? nil : text[found.upperBound]
      let bound: (Character?) -> Bool = { c in c.map { !$0.isNumber && $0 != ":" } ?? true }
      if bound(before), bound(after) { return true }
      from = text.index(after: found.lowerBound)
    }
    return false
  }

  /// Ends the answer on its way (`ChatSession.stop`).
  private func stop() { chat.stop() }

  /// A failed answer asked again, under the same request, so the service replaces it; `deep`
  /// where the retry chooses the model itself, as Ask in fast mode does.
  private func retry(_ message: Message, deep: Bool? = nil) {
    guard AIConsent.allowed() else { showsAIConsent = true; return }
    guard !answering, let question = message.question, let request = message.request,
      let index = messages.firstIndex(where: { $0.id == message.id })
    else { return }
    // The question stays; the failed answer and the question that came with it go.
    messages.remove(at: index)
    if index > 0, messages[index - 1].role == "user" { messages.remove(at: index - 1) }
    ask(question, request: request, deep: deep ?? asksDeep)
  }

  private func ask(_ question: String, request: UUID, deep: Bool) {
    chat.ask(question, request: request, deep: deep, signedIn: signedIn)
  }
}

/// The words of an answer on their way that are not yet on the screen: a class, so gathering
/// them redraws nothing, which is why they are gathered.
@MainActor private final class Unshown {
  var text = ""
}

/// The current conversation with SubmissionAI, one at a time: a chat opened plainly while it is
/// still answering takes it up again, and any other new chat takes its place, ending any answer
/// the old one had on its way.
@MainActor enum ChatStore {
  static private(set) var current = ChatSession()

  /// The conversation a chat screen shows becomes the current one as it comes in.
  static func adopt(_ chat: ChatSession) {
    guard current !== chat else { return }
    current.stop()
    current = chat
  }
}

/// The system's leave for an answer on its way to go on once the app is no longer in front: about
/// half a minute, which most answers finish within. Without it the app is suspended in seconds and
/// the connection the answer comes over is lost, while the service writes on.
@MainActor private final class BackgroundTime {
  private var task = UIBackgroundTaskIdentifier.invalid

  init() {
    task = UIApplication.shared.beginBackgroundTask(withName: "SubmissionAI answer") { [weak self] in
      // Out of time: handed back, or the system ends the app.
      MainActor.assumeIsolated { self?.end() }
    }
  }

  func end() {
    guard task != .invalid else { return }
    UIApplication.shared.endBackgroundTask(task)
    task = .invalid
  }
}

/// A conversation held apart from the screen that shows it, so an answer on its way goes on when
/// the chat is popped or covered by a screen pushed over it, and stands written when the chat is
/// opened again: what was said, the answer on its way, and what the conversation is about.
@MainActor @Observable final class ChatSession {
  var messages: [AssistantHome.Message] = []
  private(set) var answering = false
  var chosenScope = Scope.everything.id
  var aboutWork: AssistantHome.WorkScope?
  var aboutVerse: VerseKey?
  /// The sura it was begun about, by number.
  var aboutSura: Int?
  var conversationID: UUID?
  /// The overview opened on, handed to the service with a kept conversation's first message so
  /// it keeps it as its own, then let go.
  var seed: AssistantClient.Opening?
  /// A guest's link and how many messages it holds: the link stands as the chat stood, so it is
  /// shared again until more is said.
  var guestLink: (count: Int, url: URL)?
  /// The answer on its way, so Stop can end it.
  @ObservationIgnored private var inFlight: Task<Void, Never>?
  /// The message the field waits on. Once its answer is done the field is let go while the stream
  /// is read on for the follow-ups, so an ask that ends later never lets go of a newer one.
  @ObservationIgnored private var asking: UUID?
  /// Its words come but not yet set on the screen, so Stop can set them before it ends.
  private let unshown = Unshown()

  /// Ends the answer on its way, marked stopped with Try again, as the service keeps it. What it
  /// had written stands, every word that had come included; one stopped before its first words
  /// says so, as the site's does (`STOPPED`).
  func stop() {
    guard let task = inFlight else { return }
    inFlight = nil
    asking = nil
    task.cancel()
    answering = false
    if let i = messages.lastIndex(where: { $0.role == "assistant" }), messages[i].request != nil, !messages[i].failed {
      if !unshown.text.isEmpty {
        messages[i].text += unshown.text
      }
      // Set whole whether or not more had come: a last line held back as a card to be stands now.
      messages[i].blocks = AiBlockText.set(messages[i].text, sources: messages[i].sources, cards: .whole)
      if messages[i].text.isEmpty { messages[i].text = String(localized: "Stopped.") }
      messages[i].stopped = true
    }
    unshown.text = ""
  }

  func ask(_ question: String, request: UUID, deep: Bool, signedIn: Bool, fellBack: Bool = false) {
    typealias Message = AssistantHome.Message
    let turns = messages.filter { !$0.failed && !$0.withheld }.map { AssistantClient.Turn(role: $0.role, text: $0.text) }
    if signedIn, conversationID == nil { conversationID = UUID() }
    let conversation = signedIn ? conversationID : nil
    var pending = Message(role: "assistant", text: "")
    pending.request = request
    pending.question = question
    pending.fellBack = fellBack
    // Animated, so the question and the bubble that answers it come in rather than appear.
    withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) {
      messages.append(Message(role: "user", text: question))
      messages.append(pending)
    }
    let id = pending.id
    asking = id
    answering = true
    // Felt as the question goes, and again as the answer is written or fails.
    Haptics.play(.tap)
    inFlight = Task { [self] in
      @MainActor func letGo() {
        guard asking == id else { return }
        asking = nil
        answering = false
        inFlight = nil
      }
      defer { if !Task.isCancelled { letGo() } }
      // A look at another app does not cut the answer off.
      let away = BackgroundTime()
      defer { away.end() }
      // Tokens are gathered and shown a few times a second, so a long answer is not set again
      // on every word.
      let buffer = unshown
      buffer.text = ""
      var shown = Date.distantPast
      @MainActor func flush(force: Bool = false) {
        guard !buffer.text.isEmpty, force || Date.now.timeIntervalSince(shown) > 0.08 else { return }
        if let i = messages.firstIndex(where: { $0.id == id }) {
          messages[i].text += buffer.text
          messages[i].blocks = AiBlockText.set(messages[i].text, cards: .writing)
        }
        buffer.text = ""
        shown = .now
      }
      // The answer as the conversation keeps it, set where the stream never brought it.
      @MainActor func show(_ turn: Conversations.Stored) {
        guard let i = messages.firstIndex(where: { $0.id == id }) else { return }
        buffer.text = ""
        let withheld = turn.withheld == true
        messages[i].text = withheld ? "" : turn.text
        messages[i].sources = turn.sources ?? []
        messages[i].blocks = AiBlockText.set(messages[i].text, sources: messages[i].sources, cards: .whole)
        messages[i].withheld = withheld
        messages[i].cutShort = turn.status != "done"
        if turn.status == "done" {
          seed = nil
          Haptics.play(.success)
        }
      }
      // The longest the service holds a reader for one answer (`reserve_ai_chat`), past which
      // nothing more is waited for.
      let began = Date.now
      let lease: TimeInterval = deep ? 300 : 150
      sending: while !Task.isCancelled {
        // Why this send ended without an answer, where it did.
        var ended: AssistantClient.Refusal?
        do {
          for try await part in AssistantClient.chat(message: question, turns: turns, scope: chosenScope, work: aboutWork?.id, deep: deep, translation: ReaderSettings.shared.primary, conversation: conversation, request: request, seed: seed) {
            if Task.isCancelled { break }
            guard let i = messages.firstIndex(where: { $0.id == id }) else { break }
            switch part {
            case .text(let text):
              buffer.text += text
              flush()
            case .reset:
              buffer.text = ""
              messages[i].text = ""
            case .done(let text, let sources, let sealed):
              buffer.text = ""
              messages[i].text = text
              messages[i].blocks = AiBlockText.set(text, sources: sources, cards: .whole)
              messages[i].sources = sources
              messages[i].sealed = sealed
              // The conversation is kept with its opening now; later messages carry none.
              seed = nil
              Haptics.play(.success)
              // The field is free now; the follow-ups may still come.
              letGo()
            case .followUps(let questions):
              messages[i].followUps = questions
            case .refused(let refusal) where refusal.deepSpent && deep:
              // The day's deeper answers are spent: the chat turns to Fast and asks again itself,
              // once this send has let go of the field, the answer saying so above it.
              buffer.text = ""
              UserDefaults.standard.set(false, forKey: AssistantClient.deepKey)
              let turn = messages.count - 2
              Task { [self] in
                guard !answering, messages.indices.contains(turn + 1), messages[turn + 1].id == id else { return }
                messages.removeSubrange(turn...)
                ask(question, request: request, deep: false, signedIn: signedIn, fellBack: true)
              }
              return
            case .refused(let refusal):
              buffer.text = ""
              ended = refusal
            }
          }
          if !Task.isCancelled { flush(force: true) }
        } catch {
          // The connection was lost, as it is when the app stays away past its background time.
          ended = .unanswered
        }
        guard let refusal = ended, !Task.isCancelled else { break sending }
        // Held: the service is still writing an answer for this reader, most often this send's
        // own, begun before the connection was lost.
        let held = refusal.reason == "busy"
        let lost = refusal == AssistantClient.Refusal.unanswered
        // The service writes on after a connection is lost and keeps what it wrote, so a kept
        // conversation is read for the answer, and looked at again while it is being written.
        var saved: Conversations.Stored?
        if let conversation, held || lost || refusal.error == "input" {
          var state = await kept(request, in: conversation)
          while held || lost, let now = state, now.asked, now.answer == nil,
            Date.now.timeIntervalSince(began) < lease, !Task.isCancelled {
            try? await Task.sleep(for: .seconds(2))
            state = await kept(request, in: conversation)
          }
          saved = state?.answer
        }
        if Task.isCancelled { break sending }
        // Whole, it is the answer. Cut short, it stands as it is unless the reader is waiting on
        // a send of their own, which goes again below and replaces it.
        if let saved, saved.status == "done" || !held {
          show(saved)
          break sending
        }
        // The service says how long to wait; the send goes again once it has, the dots still
        // going, rather than the reader being told to wait and press.
        if held, Date.now.timeIntervalSince(began) < lease {
          try? await Task.sleep(for: .seconds(max(1, refusal.retryAfter ?? 2)))
          continue sending
        }
        if let i = messages.firstIndex(where: { $0.id == id }) {
          messages[i].text = refusal.words
          messages[i].refusal = refusal
          messages[i].failed = true
          Haptics.play(.failure)
        }
        break sending
      }
    }
  }

  /// What a kept conversation holds of one send: whether its question arrived, and its answer once
  /// the service has kept one. Nil where the conversation could not be read.
  private func kept(_ request: UUID, in conversation: UUID) async -> (asked: Bool, answer: Conversations.Stored?)? {
    guard let sends = try? await Conversations.requests(conversation),
      let stored = try? await Conversations.messages(conversation)
    else { return nil }
    let mine = stored.filter { sends[$0.seq] == request }
    return (asked: !mine.isEmpty, answer: mine.last(where: { $0.role == "assistant" }))
  }
}

/// One turn: what was asked in a bubble of glass; an answer as text, its sources beneath it as
/// capsules, each a step to where it is; while it is on its way, the typing indicator.
private struct MessageView: View {
  @Environment(\.pageMargin) private var margin
  @State private var copied = false
  let message: AssistantHome.Message
  /// A question as it was typed, its subject's lead taken off (`ChatSubject.split`).
  var question = ""
  /// The subject a question carried, riding above its bubble as an attachment.
  var attachment: ChatSubject?
  /// Opens what an attachment names.
  var openAttachment: (ChatSubject) -> Void = { _ in }
  /// Still being written, so it offers nothing to do with it yet.
  var writing = false
  /// Opens the chat's share sheet; offered under the last answer only, since the link holds them all.
  var share: (() -> Void)?
  /// The questions offered beneath the last answer, to carry the conversation on.
  var followUps: [String] = []
  /// Asks one, as if it were typed and sent.
  var ask: (String) -> Void = { _ in }
  let retry: () -> Void
  /// Asks again for a quick answer, where the day's deeper ones are spent.
  let useFast: () -> Void
  let signIn: () -> Void
  let openVerse: (VerseKey) -> Void
  let openDocument: (Route) -> Void

  var body: some View {
    Group {
      if message.fellBack {
        VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
          // Plain words above the answer, so the turn to Fast is never missed or taken for a fault.
          Label("Today's deeper answers are used. Answered in Fast.", systemImage: "bolt")
            .role(WSTokens.Role.subhead)
            .foregroundStyle(WSTokens.Color.ink2)
          turn
        }
      } else {
        turn
      }
    }
    // The dots give way to the first words with a fade, as a reply replaces its typing bubble.
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: message.text.isEmpty)
  }

  @ViewBuilder private var turn: some View {
    if let refusal = message.refusal {
      RefusalNotice(refusal: refusal, retry: message.request != nil ? retry : nil, useFast: message.request != nil ? useFast : nil, signIn: signIn)
    } else if message.role == "user" {
      asked
    } else if message.withheld {
      Text("This answer drew on material your account can no longer read.")
        .role(WSTokens.Role.subhead)
        .foregroundStyle(WSTokens.Color.ink3)
    } else if message.text.isEmpty || (message.stopped && message.text == String(localized: "Stopped.")),
      message.cutShort || message.stopped {
      // An answer with nothing written: a notice, as a refusal stands, rather than a bare line.
      UnfinishedNotice(stopped: message.stopped, retry: message.request != nil ? retry : nil)
    } else if message.text.isEmpty {
      AnswerWait().transition(.opacity)
    } else {
      // Set as a topic's account is: its text, then its sources and what to do with it, a step apart.
      VStack(alignment: .leading, spacing: WSTokens.Space.md) {
        AiBlocks(
          blocks: message.blocks.isEmpty ? AiBlockText.set(message.text, sources: message.sources, cards: .whole) : message.blocks,
          ink: message.failed ? WSTokens.Color.danger : message.stopped ? WSTokens.Color.ink3 : WSTokens.Color.ink1,
          writing: writing,
          openVerse: openVerse
        )
        .textSelection(.enabled)
        .modifier(CitationLinks(openVerse: openVerse, openDocument: openDocument))
        if message.cutShort || message.stopped {
          // Said plainly beneath what was written, with the way to ask again where there is one.
          HStack(spacing: WSTokens.Space.sm) {
            Text(message.stopped ? "Stopped" : "Cut short")
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink3)
            if message.request != nil {
              Button("Try again", systemImage: "arrow.clockwise", action: retry).glassAction(size: .small)
            }
          }
        }
        if !message.sources.isEmpty {
          AiSourceRows(sources: message.sources, bleed: margin, openVerse: openVerse, openDocument: openDocument)
        }
        if finished { actions }
        if finished, !followUps.isEmpty { related }
      }
      .transition(.opacity)
    }
  }

  /// A question in a bubble of glass, keeping to the trailing side as a message sent does, never
  /// the full width; the subject it carried rides above it there, as an attachment sent with a
  /// message does in Messages.
  private var asked: some View {
    let text = question.isEmpty ? message.text : question
    return VStack(alignment: .trailing, spacing: WSTokens.Space.xs) {
      if let attachment {
        ChatAttachment(subject: attachment, open: { openAttachment(attachment) })
      }
      Text(text)
        .role(WSTokens.Role.body)
        .foregroundStyle(WSTokens.Color.ink1)
        .reads(text, fills: false)
        .padding(.horizontal, WSTokens.Space.md)
        .padding(.vertical, WSTokens.Space.sm)
        .glassSurface()
        .textSelection(.enabled)
    }
    .padding(.leading, WSTokens.Space.xl * 1.5)
    .frame(maxWidth: .infinity, alignment: .trailing)
  }

  /// What to ask next, a part of its own beneath the answer set as its sources' parts are: a quiet
  /// label, then each question whole on a row of its own under a hairline, wrapping where it is
  /// long, an arrow at its end. A press asks it. As the site's (`FollowUps`).
  private var related: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      Text("Related").role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
        .accessibilityAddTraits(.isHeader)
      VStack(spacing: 0) {
        ForEach(followUps, id: \.self) { question in
          Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline)
          Button { ask(question) } label: {
            HStack(spacing: WSTokens.Space.sm) {
              Text(question)
                .role(WSTokens.Role.body)
                .foregroundStyle(WSTokens.Color.ink1)
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
              Image(systemName: "arrow.right")
                .role(WSTokens.Role.labelSm)
                .foregroundStyle(WSTokens.Color.ink3)
            }
            .padding(.vertical, WSTokens.Space.sm)
            .frame(minHeight: WSTokens.Space.hit)
            .contentShape(Rectangle())
          }
          .buttonStyle(.plain)
          .accessibilityHint("Asks it")
        }
      }
    }
    .padding(.top, WSTokens.Space.sm)
  }

  /// A whole answer, written to its end.
  private var finished: Bool {
    !writing && !message.failed && !message.stopped && !message.cutShort && !message.text.isEmpty
  }

  /// What to do with an answer once written, small pills beneath it with their words, as the
  /// site's are: Copy, and under the last, Share the chat.
  private var actions: some View {
    HStack(spacing: WSTokens.Space.xs) {
      Button {
        UIPasteboard.general.string = message.text
        copied = true
      } label: {
        Label {
          Text(copied ? "Copied" : "Copy")
        } icon: {
          Image(systemName: copied ? "checkmark" : "doc.on.doc").contentTransition(.symbolEffect(.replace))
        }
      }
      .glassAction(size: .small)
      if let share {
        Button("Share", systemImage: "square.and.arrow.up", action: share)
          .glassAction(size: .small)
          .accessibilityLabel("Share this chat")
      }
    }
    .task(id: copied) {
      guard copied else { return }
      try? await Task.sleep(for: .seconds(WSTokens.Motion.pause))
      copied = false
    }
  }

}

/// An answer that ended before its first words, stopped by the reader or cut short, as a notice
/// on glass beside the refusals: what happened, and Try again where it can be asked again.
private struct UnfinishedNotice: View {
  let stopped: Bool
  let retry: (() -> Void)?

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      Text(stopped ? "Stopped before the answer began." : "The answer ended before it was written.")
        .role(WSTokens.Role.body)
        .foregroundStyle(WSTokens.Color.ink1)
      if let retry {
        Button("Try again", systemImage: "arrow.clockwise", action: retry).glassAction(size: .small)
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .glassSurface()
    .accessibilityElement(children: .contain)
  }
}

/// Why the service did not answer, as a notice on glass rather than an answer in the danger
/// ink: the words, the reset as its own line (a time set as a date, never read as a verse), and
/// what to do, Sign in for a guest whose share is spent, Ask in fast mode where the
/// day's deeper ones are (the site's Use Fast), or Try again where asking again helps.
private struct RefusalNotice: View {
  let refusal: AssistantClient.Refusal
  let retry: (() -> Void)?
  let useFast: (() -> Void)?
  let signIn: () -> Void
  @Environment(Session.self) private var session

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      Text(refusal.words)
        .role(WSTokens.Role.body)
        .foregroundStyle(WSTokens.Color.ink1)
      if refusal.limited {
        HStack(spacing: WSTokens.Space.xs) {
          Text("Resets").role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
          if let reset = refusal.reset {
            Text(reset, format: Clock.saysMinutes(reset)
              ? .dateTime.month(.abbreviated).day().hour().minute()
              : .dateTime.month(.abbreviated).day().hour())
              .role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
          } else {
            Text("at midnight UTC").role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink2)
          }
        }
      }
      if refusal.asksSignIn, session.user == nil {
        Button("Sign in", systemImage: "person.crop.circle", action: signIn).primaryAction(size: .small)
      } else if refusal.deepSpent, let useFast {
        Button("Ask in fast mode", action: useFast).glassAction(size: .small)
      } else if refusal.retryable, let retry {
        Button("Try again", action: retry).glassAction(size: .small)
      }
    }
    .padding(WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .glassSurface()
    .accessibilityElement(children: .contain)
  }
}

/// The checkmark that puts the keyboard away: the system's prominent glass on iOS 26, as Notes
/// sets its Done, a plain checkmark before it.
private struct DoneItem: ToolbarContent {
  let done: () -> Void

  var body: some ToolbarContent {
    ToolbarItem(placement: .topBarTrailing) {
      if #available(iOS 26, *) {
        Button("Done", systemImage: "checkmark", action: done).buttonStyle(.glassProminent).tint(WSTokens.Color.tinted)
      } else {
        Button("Done", systemImage: "checkmark", action: done)
      }
    }
  }
}

/// The bar's trailing controls, each its own on iOS 26 rather than one grouped glass: the usage
/// gauge, History when signed in, and More, the chat's menu (`moreMenu`).
private struct TrailingItems<More: View>: ToolbarContent {
  /// Whether there is a conversation to leave for a new one; with none, New chat is not in the bar.
  /// It comes and goes only on a send (while typing the bar is the keyboard's Done anyway), New
  /// chat itself and Delete chat after its question, never while More's menu is open, which an
  /// item added under it had ended the app for on iOS 26 (`usageItem`).
  let canStartNew: Bool
  /// How near the day's limit is, which tints the usage glyph; nil until it is read.
  let level: AllowanceStore.Level?
  let newChat: () -> Void
  let usage: () -> Void
  @ViewBuilder let more: () -> More

  /// The usage glyph, a gauge in the level's tone: green with plenty, amber past half, red near
  /// the end, so the eye is drawn as the day's messages run down. It stands from the first frame,
  /// quiet until the day is read: an item put in the bar later rebuilt it, and More's menu, open
  /// at that moment, lost the button it closes back into, which ended the app on iOS 26.
  private var usageItem: some View {
    Button("Usage", systemImage: "gauge.with.needle", action: usage)
      .tint(level?.tone ?? WSTokens.Color.ink3)
      .symbolRenderingMode(.hierarchical)
      .accessibilityValue(level.map { $0 == .ample ? "Plenty left" : $0 == .half ? "Running low" : "Nearly out" } ?? "")
  }

  /// New chat, as Messages and Notes keep compose in the bar.
  private var newChatItem: some View {
    Button("New Chat", systemImage: "square.and.pencil", action: newChat)
  }

  var body: some ToolbarContent {
    // The usage gauge first, then New chat beside More at the trailing end, the chats themselves
    // in More.
    if #available(iOS 26, *) {
      ToolbarItem(placement: .topBarTrailing) { usageItem }
      ToolbarSpacer(.fixed, placement: .topBarTrailing)
      if canStartNew {
        ToolbarItem(placement: .topBarTrailing) { newChatItem }
        ToolbarSpacer(.fixed, placement: .topBarTrailing)
      }
      ToolbarItem(placement: .topBarTrailing) { more() }
    } else {
      ToolbarItemGroup(placement: .topBarTrailing) {
        usageItem
        if canStartNew { newChatItem }
        more()
      }
    }
  }
}

#Preview { NavigationStack { AssistantHome() }.previewEnvironment() }

/// Where the chat stands, for its backdrop: inviting the first question, awaiting an answer's first
/// words, writing it, or at rest once it is done.
private enum DrawingPhase {
  case invite, awaiting, writing, rest

  var opacity: Double {
    switch self {
    case .invite: 0.55
    case .awaiting: 0.7
    case .writing: 0.35
    case .rest: 0
    }
  }

  var curve: Animation {
    switch self {
    case .invite, .awaiting: .easeOut(duration: WSTokens.Motion.page)
    case .writing: .easeInOut(duration: WSTokens.Motion.pause * 2)
    case .rest: .easeInOut(duration: WSTokens.Motion.trace)
    }
  }
}

/// An answer on its way: the typing indicator, and once the wait runs long a plain line beneath
/// it, so a slow answer reads as still coming, as the site's (`STILL_WORKING`).
private struct AnswerWait: View {
  @State private var long = false

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      TypingIndicator()
      if long {
        Text("Still working. Some answers take a minute.")
          .role(WSTokens.Role.caption)
          .foregroundStyle(WSTokens.Color.ink3)
          .transition(.opacity)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .task {
      try? await Task.sleep(for: .seconds(10))
      withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { long = true }
    }
  }
}
