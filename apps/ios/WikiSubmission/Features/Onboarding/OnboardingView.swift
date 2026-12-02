import SwiftUI
import WSTokens

/// The first launch: the mark and the name, a line typed out in the middle of the screen on the
/// choice beneath it, then the ways in. Nothing is asked here, and the rooms are not toured: the
/// app shows itself, and what the phone needs is set up in the stages after (`GateView`). It is
/// the gate's first content, over the gate's backdrop, and enters in order: the title, then the line
/// as it is typed, with the ways in as the typing begins, as Explore's sections come in.
struct OnboardingView: View {
  /// Continue as guest; a sign-in moves the gate on by itself.
  let done: () -> Void
  @Environment(Session.self) private var session
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var appeared = false
  /// How much of the line is typed.
  @State private var typed = 0

  /// The line, as Explore's greeting is set: what signing in does, in the first ink, and the
  /// other way in, in the second.
  private static let line = Greeting.Line(
    lead: String(localized: "Sign in, and what you keep follows you."),
    rest: String(localized: "Or come in as a guest.")
  )

  /// What signing in or coming in as a guest agrees to, each document a link to the site's page.
  /// What signing in agrees to, with its links: here and on every sign-in sheet (`SignInSheet`).
  static var agreement: AttributedString {
    var text = AttributedString(localized: "By continuing, you agree to our Terms of Service and Privacy Policy.")
    if let terms = text.range(of: String(localized: "Terms of Service")) {
      text[terms].link = AppConfig.siteURL.appending(path: "legal/terms")
    }
    if let privacy = text.range(of: String(localized: "Privacy Policy")) {
      text[privacy].link = AppConfig.siteURL.appending(path: "legal/privacy")
    }
    return text
  }

  /// When each part enters, in seconds after the screen appears: the title once the backdrop has
  /// formed most of the way, then the typing, with the ways in as it begins. The title is still
  /// arriving as the typing starts.
  private enum Cue {
    static let title = 0.6
    static let words = title + 0.5
  }

  var body: some View {
    VStack(spacing: 0) {
      GeometryReader { proxy in
        ScrollView {
          VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
              Image("Mark")
                .resizable()
                .scaledToFit()
                .frame(width: 72, height: 72) // tokens-allow: the mark's size on the welcome
                .accessibilityHidden(true)
              Text("WikiSubmission")
                .role(WSTokens.Role.hero)
                .foregroundStyle(WSTokens.Color.ink1)
            }
            .entering(appeared, after: Cue.title)
            // The line stands in the middle of what is left, between the title and the ways in.
            Spacer(minLength: WSTokens.Space.xl)
            TypedText(text: Self.line.text, shown: typed, lead: Self.line.lead.count)
              .role(WSTokens.Role.title)
              .foregroundStyle(WSTokens.Color.ink1)
              .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: WSTokens.Space.xl)
          }
          // At the leading edge however short, as the stages after it stand.
          .frame(maxWidth: .infinity, alignment: .leading)
          .pageGutter(WSTokens.Space.xl)
          .padding(.top, WSTokens.Space.xl * 2)
          .padding(.bottom, WSTokens.Space.lg)
          .frame(maxWidth: WSTokens.Screen.sheet)
          .frame(maxWidth: .infinity)
          // At least the screen's height, so the spacers have room to share; taller text scrolls.
          .frame(minHeight: proxy.size.height)
        }
      }
      .scrollIndicators(.hidden)
      .scrollBounceBehavior(.basedOnSize)
      // With no indicator, the content fades out above the ways in, so more below reads as more.
      .mask {
        VStack(spacing: 0) {
          Color.black
          LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom)
            .frame(height: WSTokens.Space.lg)
        }
      }

      VStack(spacing: WSTokens.Space.sm) {
        SignInButtons()
        Button(action: done) {
          Text("Continue as guest").frame(maxWidth: .infinity)
        }
        .glassAction()
        if let error = session.error {
          Text(error)
            .role(WSTokens.Role.subhead)
            .foregroundStyle(WSTokens.Color.danger)
            .multilineTextAlignment(.center)
        }
        Text(Self.agreement)
          .role(WSTokens.Role.caption)
          .foregroundStyle(WSTokens.Color.ink3)
          .tint(WSTokens.Color.accent)
          .multilineTextAlignment(.center)
      }
      .pageGutter(WSTokens.Space.xl)
      .padding(.top, WSTokens.Space.sm)
      .padding(.bottom, WSTokens.Space.md)
      .frame(maxWidth: WSTokens.Screen.sheet)
      .frame(maxWidth: .infinity)
      .entering(appeared, after: Cue.words)
    }
    .onAppear { appeared = true }
    .task {
      if !reduceMotion { try? await Task.sleep(for: .seconds(Cue.words)) }
      await TypedText.type(Self.line.text, into: $typed, instantly: reduceMotion)
    }
  }
}

#Preview { OnboardingView {}.background(WSTokens.Color.page).previewEnvironment() }
