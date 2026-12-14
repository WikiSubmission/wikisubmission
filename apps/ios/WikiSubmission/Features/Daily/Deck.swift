import SwiftUI
import WSTokens

/// A day's deck on the cover the router raises over the rooms (`Router.deck`, from App's root),
/// the whole screen its own, the tab bar and the mini player beneath it, as the site's deck is:
/// always dark, on the day's painting blurred and darkened behind everything. Across the top,
/// Close and a segment a card, those gone by filled and the one in hand bright. The cards stand
/// as a stack (`DeckCardView`): the one in hand at the front, the next two lower and smaller
/// behind it, held at their foot, so their edges show beneath it. A card's front is the painting
/// with the question over it, its back the answer on glass. Moving on, the card in hand is thrown
/// off to the leading side, leaning as it goes, and the next rises from the stack; going back
/// brings it in again; the card in hand follows a sideways drag and goes on when let go past a
/// little over a quarter of its width. At the foot: Previous and Next as round glass at either
/// side, the one action that leads between them (Show answer, then Next, Done on the last card,
/// which closes onto the day's reading, `Router.finishDeck`). Nothing is scored or kept: the deck opens again on its first card. Under Reduce
/// Motion the cards change in place. On iOS 18 and later the deck grows out of the day's cover and
/// a pull down shrinks it back, the system's way out of a cover, as Now Playing leaves (`DeckZoom`).
struct DeckCover: View {
  /// What the deck grows out of and shrinks back into: the day's cover (`DeckZoomSource`).
  static let zoomSource = "deck"

  let day: QuranDay
  @Environment(Session.self) private var session
  @Environment(Player.self) private var player
  @Environment(Router.self) private var router
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.pageMargin) private var margin
  /// The card in hand, by its place in the deck.
  @State private var place = 0
  /// The cards turned to their backs, by place; each stays as it was left while the deck is open.
  @State private var turned: Set<Int> = []
  /// How far the card in hand is pulled aside, in points.
  @State private var drag: CGFloat = 0
  @State private var about: VerseKey?
  /// The question Ask puts to SubmissionAI, in its sheet over the deck.
  @State private var asking: Question?

  /// A card's question as the chat's sheet takes it.
  struct Question: Identifiable {
    let text: String
    var id: String { text }
  }

  private var cards: [DeckCard] { day.cards }
  private var last: Bool { place >= cards.count - 1 }

  /// How far each card behind stands below the one before it.
  private static let peek = WSTokens.Space.md
  /// How many cards show behind the one in hand.
  private static let behind = 2
  /// A pull past this share of the card's width moves on when let go.
  private static let fling: CGFloat = 0.28
  /// Points of pull to a degree of lean.
  private static let tilt: CGFloat = 24

  /// The stack's moves: a spring a little under the page's length, settling without a bounce
  /// that would read as play.
  private var motion: Animation? {
    reduceMotion ? nil : .spring(duration: WSTokens.Motion.page, bounce: 0.12)
  }

  var body: some View {
    VStack(spacing: 0) {
      bar
      if cards.isEmpty {
        EmptyState("No cards for this day.")
          .pageMargins()
          .padding(.top, WSTokens.Space.lg)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      } else {
        stack
          .padding(.horizontal, margin)
          .padding(.top, WSTokens.Space.sm)
        foot
      }
    }
    .background { backdrop }
    .environment(\.colorScheme, .dark)
    .haptic(.selection, trigger: place)
    .sheet(item: $about) { key in
      NavigationStack { VerseSheet(key: key) }
        .environment(session)
        .environment(player)
        .environment(router)
    }
    // SubmissionAI rises over the deck with the card's question ready to send, as the verse does,
    // so lowering it returns to the same card on the same side.
    .sheet(item: $asking) { question in
      NavigationStack { AssistantHome(conversation: nil, scope: nil, prefill: question.text, typing: true) }
        .environment(session)
        .environment(player)
        .environment(router)
    }
  }

  private func close() { router.deck = nil }

  // MARK: The backdrop and the bar

  /// The day's painting behind everything, blurred past recognition and darkened, so the cards
  /// stand in its colors.
  private var backdrop: some View {
    ZStack {
      WSTokens.Color.page
      DailyArt(chapter: day.chapter, seed: day.date, pixels: 400, shade: .none)
        .scaleEffect(1.2)
        .blur(radius: WSTokens.Space.xl)
      Color.black.opacity(0.45)
    }
    .ignoresSafeArea()
    .accessibilityHidden(true)
  }

  /// Close, then a segment a card: those gone by filled, the one in hand bright.
  private var bar: some View {
    HStack(spacing: WSTokens.Space.md) {
      Button("Close", systemImage: "xmark", action: close)
        .labelStyle(.iconOnly)
        .font(.subheadline.weight(.bold))
        .foregroundStyle(WSTokens.Color.accentInk)
        .frame(width: WSTokens.Space.hitSm + 4, height: WSTokens.Space.hitSm + 4)
        .mediaGlass(in: Circle())
        .contentShape(Circle())
        .buttonStyle(.plain)
      if !cards.isEmpty {
        HStack(spacing: WSTokens.Space.xs) {
          ForEach(cards.indices, id: \.self) { i in
            Capsule()
              .fill(WSTokens.Color.accentInk.opacity(i < place ? 0.6 : i == place ? 1 : 0.22))
              .frame(height: WSTokens.hairline * 4)
          }
        }
        .animation(motion, value: place)
        .accessibilityElement()
        .accessibilityLabel(Text("Card \(place + 1) of \(cards.count)"))
      }
    }
    .padding(.top, WSTokens.Space.sm)
    .pageMargins()
  }

  // MARK: The stack

  /// The cards from the one gone by to the last showing behind, drawn last first so each stands
  /// over those after it and the one gone by over them all.
  private var stack: some View {
    GeometryReader { space in
      let width = min(space.size.width, WSTokens.Screen.reading)
      let height = space.size.height - Self.peek * CGFloat(Self.behind)
      let shown = max(0, place - 1)...min(cards.count - 1, place + Self.behind + 1)
      ZStack(alignment: .top) {
        ForEach(shown.reversed(), id: \.self) { index in
          let offset = index - place
          DeckCardView(
            card: cards[index], chapter: day.chapter, seed: day.date, title: day.theme,
            held: offset == 0, turned: turned.contains(index), turn: { turn(index) },
            openVerse: { about = $0 }, ask: { asking = Question(text: cards[index].front) }
          )
          .frame(width: width, height: max(0, height))
          .scaleEffect(scale(offset), anchor: .bottom)
          .rotationEffect(.degrees(lean(offset)), anchor: .bottom)
          .offset(x: shift(offset, width: width), y: rise(offset))
          .opacity(shows(offset) ? 1 : 0)
          .allowsHitTesting(offset == 0)
          .accessibilityHidden(offset != 0)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .contentShape(Rectangle())
      // A sideways pull takes the card in hand; up and down stays the back's own scroll.
      .simultaneousGesture(
        DragGesture(minimumDistance: 12)
          .onChanged { value in
            guard abs(value.translation.width) > abs(value.translation.height) else { return }
            drag = value.translation.width
          }
          .onEnded { value in
            // Only a pull that took the card moves on; a scroll that drifted sideways does not.
            guard drag != 0 else { return }
            let pulled = value.translation.width
            let flung = value.predictedEndTranslation.width
            let onward = pulled < 0 ? 1 : -1
            let goes = abs(pulled) > width * Self.fling || abs(flung) > width * 0.6
            withAnimation(motion) {
              if goes, cards.indices.contains(place + onward) { place += onward }
              drag = 0
            }
          }
      )
    }
    .accessibilityAction(named: Text("Next")) { forward() }
    .accessibilityAction(named: Text("Previous")) { step(-1) }
  }

  private func scale(_ offset: Int) -> CGFloat {
    switch offset {
    case ..<1: 1
    case 1: 0.94
    default: 0.88
    }
  }

  private func rise(_ offset: Int) -> CGFloat {
    CGFloat(min(max(offset, 0), Self.behind)) * Self.peek
  }

  private func shift(_ offset: Int, width: CGFloat) -> CGFloat {
    offset < 0 ? -width * 1.15 : offset == 0 ? drag : 0
  }

  private func lean(_ offset: Int) -> Double {
    offset < 0 ? -10 : offset == 0 ? Double(drag / Self.tilt) : 0
  }

  private func shows(_ offset: Int) -> Bool { offset >= 0 && offset <= Self.behind }

  private func turn(_ index: Int) {
    if turned.contains(index) { turned.remove(index) } else { turned.insert(index) }
  }

  // MARK: The foot

  /// Previous and Next as round glass at either side, the one action that leads between them: Show
  /// answer while the card shows its front, then Next, Done on the last card. One height throughout.
  private var foot: some View {
    HStack(spacing: WSTokens.Space.sm) {
      Button { step(-1) } label: { Label("Previous", systemImage: "chevron.left") }
        .labelStyle(.iconOnly)
        .glassAction(size: .large)
        .buttonBorderShape(.circle)
        .disabled(place == 0)
      Button {
        if turned.contains(place) { forward() } else { turn(place) }
      } label: {
        Group {
          if !turned.contains(place) { Text("Show answer") } else if last { Text("Done") } else { Text("Next") }
        }
        .lineLimit(1)
        .frame(maxWidth: .infinity)
      }
      .primaryAction(size: .large)
      Button(action: forward) { Label(last ? "Done" : "Next", systemImage: "chevron.right") }
        .labelStyle(.iconOnly)
        .glassAction(size: .large)
        .buttonBorderShape(.circle)
    }
    .padding(.top, WSTokens.Space.md)
    .padding(.bottom, WSTokens.Space.sm)
    .pageMargins()
  }

  private func forward() {
    if last { router.finishDeck() } else { step(1) }
  }

  /// The card before or after: the one in hand thrown off, or brought back in.
  private func step(_ by: Int) {
    let next = min(max(0, place + by), cards.count - 1)
    guard next != place else { return }
    withAnimation(motion) { place = next }
  }
}

/// A card of the deck. Its front is the day's painting, darkened toward its foot as the day's
/// cover is, with the question over it at the title's size and a turn glyph in its corner; a
/// card behind the one in hand shows its painting alone, so no question shows through as the one
/// in hand turns. A tap on the front turns it over on its upright axis, as the site's deck turns,
/// a cross fade under Reduce Motion. The back is the card's own solid surface, as the site's is, since glass
/// turned in perspective draws wrongly (docs/Rules/ios.md): the
/// question small, the answer at the heading's size where it is short, then Ask (which raises
/// SubmissionAI over the deck with the question) beside Verses, which folds the reader's own verse
/// cards (`StudyVerse`, each opening its sheet, open to begin with), then each deeper question in the accent
/// dropping its answer and verses open beneath it.
/// The back scrolls inside the card, so the card keeps its size in the stack, and a tap on it
/// turns nothing, so its verses can be read and selected.
private struct DeckCardView: View {
  let card: DeckCard
  let chapter: Int?
  let seed: String
  let title: String
  /// The card in hand; those behind it are the deck, their painting alone.
  let held: Bool
  let turned: Bool
  let turn: () -> Void
  let openVerse: (VerseKey) -> Void
  let ask: () -> Void
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  /// How far the card has turned over: 0 the question facing the reader, 180 the answer.
  @State private var angle: Double
  /// Whether the answer is the face drawn: it changes at the turn's midpoint, when the card stands
  /// edge on, so each face is seen on its own half of the turn.
  @State private var backShown: Bool
  /// The deeper questions dropped open, by their place among the card's.
  @State private var open: Set<Int> = []
  /// Whether the verses the answer rests on are open beneath it: folded to begin with, so the
  /// answer reads alone until they are asked for.
  @State private var seeing = false

  /// An answer short enough to stand at the heading's size; a longer one reads at the lead's.
  private static let shortAnswer = 140

  /// The card's answer's role, its deeper answers set at it too: the heading's where it is short.
  private static func answerRole(_ answer: String) -> WSTokens.TextRole {
    answer.count <= shortAnswer ? WSTokens.Role.heading : WSTokens.Role.lead
  }

  init(
    card: DeckCard, chapter: Int?, seed: String, title: String, held: Bool, turned: Bool,
    turn: @escaping () -> Void, openVerse: @escaping (VerseKey) -> Void, ask: @escaping () -> Void
  ) {
    self.card = card
    self.chapter = chapter
    self.seed = seed
    self.title = title
    self.held = held
    self.turned = turned
    self.turn = turn
    self.openVerse = openVerse
    self.ask = ask
    _angle = State(initialValue: turned ? 180 : 0)
    _backShown = State(initialValue: turned)
  }

  private var shape: RoundedRectangle {
    RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
  }

  var body: some View {
    // The card turning over on its upright axis, seen in perspective, as a card in the hand turns:
    // each face shown on its own half of the turn, the answer drawn already turned so it reads
    // the right way round once it faces the reader. Narrowed flat with no perspective it had
    // squeezed the words; a blur from one face to the other did not read as a turn.
    ZStack {
      frontFace.modifier(FaceTurn(angle: angle, back: false, shown: !backShown, still: reduceMotion))
      backFace.modifier(FaceTurn(angle: angle, back: true, shown: backShown, still: reduceMotion))
    }
    .onChange(of: turned) { _, now in flip(to: now) }
  }

  // MARK: The front

  private var frontFace: some View {
    DailyArt(chapter: chapter, seed: seed, pixels: 1200, shade: .foot)
      .overlay(alignment: .bottomLeading) {
        if held {
          VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
            Text(verbatim: title)
              .role(WSTokens.Role.labelSm, weight: .semibold)
              .foregroundStyle(WSTokens.Color.accentInk.opacity(0.8))
            Text(verbatim: card.front)
              .role(WSTokens.Role.title)
              .foregroundStyle(WSTokens.Color.accentInk)
              .fixedSize(horizontal: false, vertical: true)
              .accessibilityAddTraits(.isHeader)
          }
          .padding(WSTokens.Space.md + WSTokens.Space.xs)
        }
      }
      .overlay(alignment: .topTrailing) {
        if held {
          Image(systemName: "arrow.triangle.2.circlepath")
            .font(.footnote.weight(.semibold))
            .foregroundStyle(WSTokens.Color.accentInk.opacity(0.8))
            .padding(WSTokens.Space.md)
            .accessibilityHidden(true)
        }
      }
      // The words on the card come and go with it, never on a motion of their own: under the
      // stack's spring they faded and slid in apart from the card that carries them.
      .transaction { $0.animation = nil }
      // The cards behind are the deck, not to be read: they step back into the dark.
      .overlay { if !held { Color.black.opacity(0.4) } }
      .clipShape(shape)
      .contentShape(shape)
      .onTapGesture {
        Haptics.play(.press)
        turn()
      }
      .accessibilityElement(children: .combine)
      .accessibilityAction(named: Text("Show answer"), turn)
  }

  // MARK: The back

  private var backFace: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: WSTokens.Space.md) {
        Text(verbatim: card.front)
          .role(WSTokens.Role.labelSm, weight: .semibold)
          .foregroundStyle(WSTokens.Color.ink3)
          .fixedSize(horizontal: false, vertical: true)
        Text(verbatim: card.back)
          .role(Self.answerRole(card.back))
          .foregroundStyle(WSTokens.Color.ink1)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)
          .textSelection(.enabled)
        // Ask first after the answer, the card's own question to carry on, then the fold over its
        // verses, in one row.
        HStack(spacing: WSTokens.Space.sm) {
          Button(action: ask) { Label("Ask", systemImage: "sparkles").lineLimit(1) }
            .glassAction(size: .small)
            .accessibilityHint(Text("Asks SubmissionAI this card's question"))
          if !card.verses.isEmpty { seeVerses }
        }
        if seeing { verses(card.verses).transition(.opacity) }
        // A hairline sets the deeper questions apart from the card's own answer and its actions.
        if !card.deeper.isEmpty { Divider() }
        ForEach(Array(card.deeper.enumerated()), id: \.offset) { index, more in
          question(more, at: index)
        }
      }
      .padding(WSTokens.Space.md + WSTokens.Space.xs)
    }
    .scrollBounceBehavior(.basedOnSize)
    .scrollIndicators(.hidden)
    // Solid, as the site's back is: glass turned in perspective drew wrongly and stuttered.
    .solidSurface()
    .clipShape(shape)
    .accessibilityAction(named: Text("Show question"), turn)
    // The card in hand reads its verses, and its deeper questions', before it is turned, so each
    // fold over them opens on the verses whole rather than on bare keys.
    .task(id: held) {
      guard held else { return }
      await StudyVerses.readAhead(card.verses + card.deeper.flatMap(\.verses))
    }
  }

  /// Verses, in the glass with its chevron leading, after Ask: the verses the answer rests on stand
  /// folded; pressed, they drop open beneath the row and the chevron turns up. They open once their
  /// text is read, read ahead as the card came into the hand and so rarely waited on.
  private var seeVerses: some View {
    Button {
      if seeing {
        fold(open: false)
      } else {
        Task {
          await StudyVerses.readAhead(card.verses)
          fold(open: true)
        }
      }
    } label: {
      HStack(spacing: WSTokens.Space.xs) {
        Image(systemName: "chevron.down")
          .rotationEffect(.degrees(seeing ? 180 : 0))
        card.verses.count == 1 ? Text("Verse") : Text("Verses")
      }
      .lineLimit(1)
    }
    .glassAction(size: .small)
    .accessibilityValue(seeing ? Text("Shown") : Text("Folded"))
  }

  private func fold(open: Bool) {
    withAnimation(reduceMotion ? nil : WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) { seeing = open }
  }

  /// A deeper question as words in the accent, a chevron after them (`FoldLabel`), quieter than the glass
  /// of Verses, so the one control in the glass stands apart: pressed, its answer, set as the card's
  /// answer is, and its verses fall open beneath it on the card itself, and pressed again they fold.
  private func question(_ more: DeckCard, at index: Int) -> some View {
    let shown = open.contains(index)
    return VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      // At the card's own leading edge, lined up with the answer above it.
      FoldLabel(title: Text(verbatim: more.front), open: shown, color: WSTokens.Color.accent) {
        withAnimation(reduceMotion ? nil : WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) {
          if shown { open.remove(index) } else { open.insert(index) }
        }
      }
      if shown {
        VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
          Text(verbatim: more.back)
            // At the card's own answer's size, so every answer on the back reads alike.
            .role(Self.answerRole(card.back))
            .foregroundStyle(WSTokens.Color.ink1)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .textSelection(.enabled)
          verses(more.verses)
        }
        .transition(.opacity)
      }
    }
  }

  /// The verses an answer rests on, each the reader's own verse card opening its sheet.
  private func verses(_ keys: [VerseKey]) -> some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
      ForEach(keys, id: \.self) { key in StudyVerse(key: key, open: openVerse) }
    }
  }

  /// The card turned over evenly over a page's turn, easing in and out, so both halves of the turn
  /// are seen: on the settle curve the question spun edge on in a tenth of a second and read as a
  /// blur. The turn is the system's own rotation, and the face drawn changes once, at its midpoint,
  /// on a delayed step: worked out each frame instead (an `Animatable` face), both faces, the
  /// painting and the glass, were drawn again on every frame of the turn, and it stuttered where
  /// the site's turn, a transform alone, runs smooth. Under Reduce Motion one face fades into the
  /// other in place.
  private func flip(to now: Bool) {
    if reduceMotion {
      withAnimation(.easeOut(duration: WSTokens.Motion.settle)) { backShown = now }
      angle = now ? 180 : 0
    } else {
      withAnimation(WSTokens.Motion.Curve.turn(WSTokens.Motion.turn)) { angle = now ? 180 : 0 }
      // The turn's curve is even, so half its time is the card edge on.
      withAnimation(.linear(duration: 0.001).delay(WSTokens.Motion.turn / 2)) { backShown = now }
    }
  }
}

/// One face of a card turning over: turned with the card about its upright axis in perspective,
/// the back a half turn ahead so it faces the reader at 180, and drawn only while `shown`, taking
/// no touch and read by no one while it faces away. `still`, under Reduce Motion: no turn, the
/// faces fading one into the other.
private struct FaceTurn: ViewModifier {
  let angle: Double
  let back: Bool
  let shown: Bool
  let still: Bool

  func body(content: Content) -> some View {
    content
      .rotation3DEffect(
        .degrees(still ? 0 : (back ? angle - 180 : angle)),
        axis: (x: 0, y: 1, z: 0),
        // The site's perspective (forty steps of xl) over a card about a third its height: at a
        // fifth the turn read nearly flat, as a squeeze rather than a card turning over.
        perspective: 0.3
      )
      .opacity(shown ? 1 : 0)
      .allowsHitTesting(shown)
      .accessibilityHidden(!shown)
  }
}

#Preview {
  let json = #"""
    {"date": "2026-11-24", "theme": "Joseph and his brothers", "kind": "passage", "cover_chapter": 12,
     "passage_from": "12:4", "passage_to": "12:20",
     "cards": [
       {"front": "What did Joseph see in his dream?",
        "back": "Eleven planets, the sun and the moon, all prostrating before him.", "verses": ["12:4"],
        "deeper": [{"front": "When does the dream come true?",
                    "back": "At the end of the sura, when his parents are raised upon the throne.",
                    "verses": ["12:100"]}]},
       {"front": "What did Jacob tell Joseph to do with the dream?",
        "back": "To keep it from his brothers, lest they plot against him.", "verses": ["12:5"], "deeper": []}
     ]}
    """#
  let day = try! JSONDecoder().decode(QuranDay.self, from: Data(json.utf8))
  DeckCover(day: day).previewEnvironment()
}

/// The namespace the deck zooms in, given by the root to the rooms (`RootView`); none before
/// iOS 18 or outside the app (a preview).
private struct DeckZoomKey: EnvironmentKey {
  static var defaultValue: Namespace.ID? { nil }
}

extension EnvironmentValues {
  var deckZoom: Namespace.ID? {
    get { self[DeckZoomKey.self] }
    set { self[DeckZoomKey.self] = newValue }
  }
}

/// The place the deck grows out of, on iOS 18 and later, where the root gave its namespace;
/// nothing before it. A deck opened from elsewhere (after Learn's sheet) zooms from no place,
/// which the system draws as the cover rising, and still leaves under a pull down.
struct DeckZoomSource: ViewModifier {
  @Environment(\.deckZoom) private var namespace

  func body(content: Content) -> some View {
    if #available(iOS 18, *), let namespace {
      content.matchedTransitionSource(id: DeckCover.zoomSource, in: namespace)
    } else {
      content
    }
  }
}

/// The deck's cover zooming out of the day's cover, so a pull down shrinks it back and closes it,
/// on iOS 18 and later; before it the cover rises and Close or Done takes it away.
struct DeckZoom: ViewModifier {
  let namespace: Namespace.ID

  func body(content: Content) -> some View {
    if #available(iOS 18, *) {
      content.navigationTransition(.zoom(sourceID: DeckCover.zoomSource, in: namespace))
    } else {
      content
    }
  }
}
