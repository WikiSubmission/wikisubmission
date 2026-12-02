import SwiftUI
import WSTokens

/// The one way to ask someone signed out to sign in for an action they pressed, in place of the
/// action, set as the welcome sets its ways in, so it reads as the app's own moment rather than a
/// form: the mark, Sign in large beneath it, a line saying what signing in is for ("Sign in to
/// suggest a change to Tucson."), the ways in (`SignInButtons`), and what signing in agrees to.
/// A glass close at the top's trailing end, as a sheet's own. It lowers itself the moment an
/// account is in, before the arrival rises over the app, so the two never stand one over the
/// other; the screen beneath reads the person's standing again, and the action they pressed is
/// there to press. Reserved for this, so an action never drops someone into Settings.
struct SignInSheet: View {
  /// What signing in is for, as one sentence.
  let reason: String
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
        VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
          Image("Mark")
            .resizable()
            .scaledToFit()
            .frame(width: 56, height: 56) // tokens-allow: the mark's size on a sign-in sheet
            .accessibilityHidden(true)
          Text("Sign in")
            .role(WSTokens.Role.title)
            .foregroundStyle(WSTokens.Color.ink1)
            .accessibilityAddTraits(.isHeader)
          Text(reason)
            .role(WSTokens.Role.body)
            .foregroundStyle(WSTokens.Color.ink2)
            .fixedSize(horizontal: false, vertical: true)
        }
        VStack(spacing: WSTokens.Space.sm) {
          SignInButtons { dismiss() }
          if let error = session.error {
            Text(error)
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.danger)
              .multilineTextAlignment(.center)
          }
          Text(OnboardingView.agreement)
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink3)
            .tint(WSTokens.Color.accent)
            .multilineTextAlignment(.center)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(WSTokens.Space.lg)
      .padding(.top, WSTokens.Space.sm)
    }
    .scrollBounceBehavior(.basedOnSize)
    .overlay(alignment: .topTrailing) {
      Button("Close", systemImage: "xmark") { dismiss() }
        .labelStyle(.iconOnly)
        .floatingControl(round: true)
        .padding(WSTokens.Space.md)
    }
    .pageBackground()
    // Lowered as soon as an account is in, whichever way it came, so the arrival that follows a
    // sign-in never rises behind this sheet.
    .onChange(of: session.user?.id) { _, id in
      if id != nil { dismiss() }
    }
    .presentationDetents([.medium, .large])
    .presentationDragIndicator(.visible)
  }
}
