import SwiftUI
import WSTokens

/// For someone coming from the old app: what it left that is worth keeping, each row chosen to
/// begin with, then Keep (Add to your account when signed in) or Start fresh. Nothing from the old
/// app becomes theirs until they answer here, and either answer lets the rest go (`EarlierApp`).
/// The old app had no way to follow the phone, so its city can give way to Use live location,
/// which the city step offers: the city where the phone is, which then moves with it.
struct EarlierStep: View {
  let found: EarlierApp
  let done: () -> Void
  @Environment(Session.self) private var session
  @State private var keepsBookmarks = true
  @State private var keepsPlace = true
  @State private var appeared = false
  @State private var locator = Locator()
  /// Where the phone is, once Use live location has found it, in place of the earlier city.
  @State private var located: PracticePlace?

  /// The city kept with Keep: the phone's own place where it was found, else the earlier app's.
  private var city: PracticePlace? { located ?? found.place }

  private var withNotes: Int { found.bookmarks.filter { $0.note?.isEmpty == false }.count }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
            Text("From your earlier app")
              .role(WSTokens.Role.display)
              .foregroundStyle(WSTokens.Color.ink1)
            Text(session.user != nil ? "Choose what to add to your account." : "Choose what to keep on this phone.")
              .role(WSTokens.Role.lead)
              .foregroundStyle(WSTokens.Color.ink2)
          }
          .entering(appeared, after: 0.4)
          VStack(spacing: 0) {
            if !found.bookmarks.isEmpty {
              CheckRow(
                title: "Bookmarks",
                detail: withNotes > 0
                  ? String(localized: "\(found.bookmarks.count) kept, \(withNotes) with notes")
                  : String(localized: "\(found.bookmarks.count) kept"),
                on: $keepsBookmarks
              )
            }
            if !found.bookmarks.isEmpty, city != nil {
              Rectangle().fill(WSTokens.Color.hairline1).frame(height: WSTokens.hairline).padding(.leading, WSTokens.Space.md)
            }
            if let city {
              CheckRow(title: "Prayer city", detail: city.label, on: $keepsPlace)
            }
          }
          .cardSurface(radius: WSTokens.Radius.card)
          .entering(appeared, after: 0.8)
          if found.place != nil, located == nil {
            locate
              .entering(appeared, after: 0.95)
          }
        }
        .padding(.top, WSTokens.Space.xl)
        .padding(.bottom, WSTokens.Space.md)
      }
      .scrollIndicators(.hidden)
      // Room either side for the card's edge, so the scroll's bounds at the page's margin never
      // trim it; the content keeps its place.
      .contentMargins(.horizontal, WSTokens.Space.sm, for: .scrollContent)
      .bareScrollEdges()
      .padding(.horizontal, -WSTokens.Space.sm)
      .scrollBounceBehavior(.basedOnSize)
      .contentMargins(.vertical, WSTokens.Space.xs, for: .scrollContent)

      VStack(spacing: WSTokens.Space.sm) {
        Button {
          keep(bookmarks: keepsBookmarks, place: keepsPlace)
        } label: {
          Text(session.user != nil ? "Add to your account" : "Keep").frame(maxWidth: .infinity)
        }
        .primaryAction()
        .disabled(locator.isLocating || (!(keepsBookmarks && !found.bookmarks.isEmpty) && !(keepsPlace && city != nil)))
        Button {
          keep(bookmarks: false, place: false)
        } label: {
          Text("Start fresh").frame(maxWidth: .infinity)
        }
        .glassAction()
        .disabled(locator.isLocating)
      }
      .padding(.vertical, WSTokens.Space.md)
      .entering(appeared, after: 1.1)
    }
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    .onAppear { appeared = true }
  }

  /// Use live location, under the card: the phone's city in place of the earlier one, chosen;
  /// where location is off or no fix came, one line says so and the earlier city stands.
  private var locate: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
      Button {
        Task {
          guard let place = await locator.locate() else { return }
          withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle)) {
            located = place
            keepsPlace = true
          }
        }
      } label: {
        Label("Use live location", systemImage: "location.north.circle")
          .opacity(locator.isLocating ? 0 : 1)
          .overlay { if locator.isLocating { ThinkingStar(color: nil) } }
      }
      .glassAction(size: .small)
      .disabled(locator.isLocating)
      if let problem = locator.problem {
        Text(problem == .off ? "Location is off for WikiSubmission." : "Your location was not found.")
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.ink3)
          .transition(.opacity)
      }
    }
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: locator.problem)
  }

  /// The choice is kept at once on the phone; what goes up to an account follows on its own, after
  /// the sign-in's sync, while the onboarding moves on.
  private func keep(bookmarks: Bool, place: Bool) {
    let found = found
    let session = session
    let city = place ? city : nil
    let follows = located != nil
    Task { await EarlierApp.keep(found, bookmarks: bookmarks, place: city, follows: follows, session: session) }
    done()
  }
}

/// One thing that can be kept: its name, what it holds, and the check while it is chosen.
private struct CheckRow: View {
  let title: LocalizedStringKey
  let detail: String
  @Binding var on: Bool

  var body: some View {
    Button {
      on.toggle()
    } label: {
      HStack {
        VStack(alignment: .leading, spacing: 2) {
          Text(title).role(WSTokens.Role.label).foregroundStyle(WSTokens.Color.ink1)
          Text(detail).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.ink3)
        }
        Spacer(minLength: WSTokens.Space.sm)
        if on {
          Image(systemName: "checkmark")
            .font(.body.weight(.semibold))
            .foregroundStyle(WSTokens.Color.accent)
            .accessibilityHidden(true)
        }
      }
      .padding(.horizontal, WSTokens.Space.md)
      .padding(.vertical, WSTokens.Space.sm)
      .frame(minHeight: WSTokens.Space.hit)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(on ? .isSelected : [])
  }
}

#Preview {
  EarlierStep(
    found: EarlierApp(
      bookmarks: [.verse(VerseKey(chapter: 2, verse: 255), note: "The throne")],
      place: .init(label: "Tucson", latitude: 32.2, longitude: -110.9, timeZone: "America/Phoenix")
    )
  ) {}
  .background(WSTokens.Color.page)
  .previewEnvironment()
}
