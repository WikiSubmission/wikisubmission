import AuthenticationServices
import SwiftUI
import WSTokens

/// The ways in, stacked at one width, as the site's sign-in page has them: Apple, then Google.
struct SignInButtons: View {
  var signedIn: () -> Void = {}
  /// Google's button's height as the glass draws it, which Apple's takes, so the two stand as one
  /// pair whatever padding the system's glass gives.
  @State private var height: CGFloat?

  var body: some View {
    VStack(spacing: WSTokens.Space.sm) {
      SignInWithAppleButton(signedIn: signedIn, height: height)
      SignInWithGoogleButton(signedIn: signedIn)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
    }
  }
}

/// Apple's own button, in the appearance that matches the page.
struct SignInWithAppleButton: View {
  var signedIn: () -> Void = {}
  /// Its height, where it stands beside Google's; the large hit height alone.
  var height: CGFloat?
  @Environment(Session.self) private var session
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    AuthenticationServices.SignInWithAppleButton(.continue) { request in
      session.prepare(request)
    } onCompletion: { result in
      Task {
        await session.complete(result)
        if session.user != nil { signedIn() }
      }
    }
    .signInWithAppleButtonStyle(scheme == .dark ? .white : .black)
    // The system's button keeps the style it was made with, so it is made again when the
    // appearance changes.
    .id(scheme)
    .frame(height: height ?? WSTokens.Space.hitLg)
    .clipShape(Capsule())
  }
}

/// Google's, on the app's own glass action beside Apple's: Google's mark before the label, set
/// semibold as every action is, the full width, at the glass's own height, which Apple's takes.
struct SignInWithGoogleButton: View {
  var signedIn: () -> Void = {}
  @Environment(Session.self) private var session

  var body: some View {
    Button {
      Task {
        await session.signInWithGoogle()
        if session.user != nil { signedIn() }
      }
    } label: {
      HStack(spacing: WSTokens.Space.sm) {
        Image("Google")
          .resizable()
          .scaledToFit()
          .frame(width: WSTokens.Icon.md, height: WSTokens.Icon.md)
        Text("Continue with Google")
      }
      // At the lead role, a weight up: the size Apple's own button sets its label in, so the two
      // read as a pair rather than a large button and a small one.
      .role(WSTokens.Role.lead, weight: .semibold)
      .frame(maxWidth: .infinity)
    }
    .glassAction(size: .large)
  }
}
