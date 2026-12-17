import SwiftUI
import WSTokens

/// The city prayer times and fasting are timed for, asked before notifications so their reminders
/// have a clock. The map fills the step's room (`PlaceMap`): it is set by moving the map under its
/// pin, by the phone's location, which then follows the person (`PlaceFollower`), or by a city
/// typed, from the map's bar. The phone's location leads, kept at once with the step moving on, since
/// it is where the person is; a city typed is shown under the pin first, and Continue, the second
/// choice, keeps the city under it and moves on. Not now leaves it to Practices and Settings. A
/// city the account brought back is under the pin from the start, so Continue keeps it as it is.
struct CityStep: View {
  let done: () -> Void
  @Environment(Session.self) private var session
  @State private var locator = Locator()
  @State private var choosing = false
  /// A city typed, handed to the map to be shown under its pin.
  @State private var shown: PracticePlace?
  /// The place under the pin, which Continue keeps; nil while the map moves or names nothing.
  @State private var underPin: PracticePlace?
  @State private var saving = false
  @State private var appeared = false

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        Text("Your city")
          .role(WSTokens.Role.display)
          .foregroundStyle(WSTokens.Color.ink1)
        Text("Prayer times and fasting are timed for it. It stays on this phone, and with your account when you sign in.")
          .role(WSTokens.Role.lead)
          .foregroundStyle(WSTokens.Color.ink2)
        if locator.problem != nil {
          Text(locator.problem == .off ? "Location is off for WikiSubmission. Choose a city instead." : "Your location was not found. Choose a city instead.")
            .role(WSTokens.Role.subhead)
            .foregroundStyle(WSTokens.Color.ink3)
            .transition(.opacity)
        }
      }
      .padding(.top, WSTokens.Space.xl)
      .entering(appeared, after: 0.4)
      .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: locator.problem)

      // The map in the room between the words and the buttons, opening where the phone is where
      // that is allowed. Its bar names the place; Continue below keeps it.
      PlaceMap(
        initial: LocalStore.shared.contents.place,
        shown: shown,
        action: nil,
        // Let go first, so the same city typed again after the map was moved is shown again.
        search: {
          shown = nil
          choosing = true
        },
        reads: { underPin = $0 }
      )
      .frame(minHeight: WSTokens.Figure.section, maxHeight: .infinity)
      .padding(.top, WSTokens.Space.lg)
      .entering(appeared, after: 0.6)
      .disabled(locator.isLocating || saving)

      VStack(spacing: WSTokens.Space.sm) {
        Button {
          // Where the phone is needs no second look on the map: it is kept, and the step moves on.
          Task { if let place = await locator.locate() { await keep(place, located: true) } }
        } label: {
          ZStack {
            Label("Use my location", systemImage: "location.fill").opacity(locator.isLocating ? 0 : 1)
            if locator.isLocating { ThinkingStar(color: nil) }
          }
          .frame(maxWidth: .infinity)
        }
        .primaryAction()
        .disabled(locator.isLocating || saving)
        Button {
          guard let underPin else { return }
          if Session.same(underPin, LocalStore.shared.contents.place) { return done() }
          Task { await keep(underPin, located: false) }
        } label: {
          BusyLabel(title: "Continue", busy: saving)
        }
        .glassAction()
        .disabled(underPin == nil || locator.isLocating || saving)
        Button(action: done) {
          Text("Not now").frame(maxWidth: .infinity)
        }
        .glassAction()
        .disabled(locator.isLocating || saving)
      }
      .padding(.vertical, WSTokens.Space.md)
      .entering(appeared, after: 0.8)
    }
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    .onAppear { appeared = true }
    .sheet(isPresented: $choosing) {
      CitySearch { place in
        Task {
          // The sheet lowers first, so the map's move to the city is seen.
          try? await Task.sleep(for: .seconds(0.45))
          shown = place
        }
      }
    }
  }

  private func keep(_ place: PracticePlace, located: Bool) async {
    saving = true
    defer { saving = false }
    await session.keepPlace(place, follows: located).value
    done()
  }
}

#Preview { CityStep {}.background(WSTokens.Color.page).previewEnvironment() }
