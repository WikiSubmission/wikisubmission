import SwiftUI
import WSTokens

/// After a sign-in, for an account that has not given its religion: the welcome, then the question,
/// as the site's religion dialog asks it: one of the religions, and Continue gives it. Not now
/// leaves it for a later sign-in.
struct ReligionStep: View {
  /// Moves on, with the religion given, or none.
  let done: (Religion?) -> Void
  /// On the way in it greets; from Settings it is a sheet, named inline in its bar with Close at
  /// the leading end, as every sheet is.
  var greets = true
  @Environment(Session.self) private var session
  @State private var choice: Religion?
  @State private var saving = false
  @State private var confirmsRemoval = false
  @State private var failed = false
  @State private var appeared = false

  /// Whether the parts stand. On the way in they enter one after another; as a sheet they stand
  /// from the first frame and rise with the sheet (`CommunityStep.staged`).
  private var staged: Bool { appeared || !greets }

  var body: some View {
    if greets {
      page
    } else {
      NavigationStack {
        page
          .pageBackground()
          .navigationTitle("Religion")
          .navigationBarTitleDisplayMode(.inline)
          .toolbar {
            ToolbarItem(placement: .topBarLeading) {
              Button("Close", systemImage: "xmark") { done(nil) }
            }
          }
      }
    }
  }

  private var page: some View {
    VStack(alignment: .leading, spacing: 0) {
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          if greets {
            WelcomeHeading(name: session.firstName)
              .entering(appeared, after: 0.3, rise: false)
          }
          VStack(alignment: .leading, spacing: WSTokens.Space.xs) {
            // As a sheet the bar names it.
            if greets {
              Text("What is your religion?")
                .role(WSTokens.Role.heading)
                .foregroundStyle(WSTokens.Color.ink1)
            }
            Text("It is yours to give, and you can change or remove it any time.")
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.ink2)
          }
          .entering(staged, after: 0.7)
          ChoiceRows(items: Religion.allCases, selection: $choice, disabled: saving) { Text($0.label) }
            .entering(staged, after: 0.95)
        }
        .padding(.top, greets ? WSTokens.Space.xl : WSTokens.Space.md)
        .padding(.bottom, WSTokens.Space.md)
      }
      .scrollIndicators(.hidden)
      // Room either side for what draws past its frame (a switch's glass, a card's edge), so the
      // scroll's bounds at the page's margin never trim it; the content keeps its place.
      .contentMargins(.horizontal, WSTokens.Space.sm, for: .scrollContent)
      .bareScrollEdges()
      .padding(.horizontal, -WSTokens.Space.sm)
      .scrollBounceBehavior(.basedOnSize)
      // The card's corners clear the scroll's edges rather than being cut by them.
      .contentMargins(.vertical, WSTokens.Space.xs, for: .scrollContent)

      VStack(spacing: WSTokens.Space.sm) {
        if failed {
          Text("Not saved. Try again.").role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.danger)
        }
        Button {
          if let choice { Task { await save(choice) } }
        } label: {
          BusyLabel(title: "Continue", busy: saving)
        }
        .primaryAction()
        .disabled(choice == nil || saving)
        // From Settings, with a religion given, Remove is the second button: the sheet's way out
        // is Close in its bar, and taking the religion back is what this button is for.
        if !greets, session.profile?.religion != nil {
          Button(role: .destructive) { confirmsRemoval = true } label: {
            Text("Remove").frame(maxWidth: .infinity)
          }
          .glassAction(destructive: true)
          .disabled(saving)
          .confirmationDialog("Remove your religion?", isPresented: $confirmsRemoval, titleVisibility: .visible) {
            Button("Remove", role: .destructive) { Task { await remove() } }
          } message: {
            if session.profile?.communityID != nil { Text("Your community goes with it.") }
          }
        } else if greets {
          Button { done(nil) } label: { Text("Not now").frame(maxWidth: .infinity) }
            .glassAction()
            .disabled(saving)
        }
      }
      .padding(.vertical, WSTokens.Space.md)
      .entering(staged, after: 1.15)
    }
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    .onAppear {
      appeared = true
      // From Settings, the religion given stands chosen, so it can be changed or let go.
      if !greets, choice == nil { choice = session.profile?.religion.flatMap(Religion.init(stored:)) }
    }
  }

  /// Taken back through `remove_religion`, the community with it.
  private func remove() async {
    saving = true
    failed = false
    do {
      try await session.removeReligion()
      done(nil)
    } catch {
      failed = true
    }
    saving = false
  }

  /// Given through `set_religion`, the account's own.
  private func save(_ choice: Religion) async {
    saving = true
    failed = false
    do {
      try await session.setReligion(choice)
      done(choice)
    } catch {
      failed = true
    }
    saving = false
  }
}
