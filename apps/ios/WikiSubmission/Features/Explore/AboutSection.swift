import SwiftUI
import WSTokens

/// The foot of Explore, the work's own card closing the page: a window's light on a wall, crossed
/// by the shade of leaves (the `window` drawing, which no room takes), with the mark and the name
/// at its foot, which opens the site in Safari's sheet (`SafariSheet`); beneath it the ways to stand with the work as four glass capsules in two rows,
/// each with its glyph: Donate (a
/// contribution with Apple Pay where the phone has it, `DonateSheet`, else the site's donate page),
/// Contact (a letter to us with the app's version in it), Share (the app's place in the App Store)
/// and Review (the App Store's page for one); the version last. The accent stays with the actions
/// above that lead, so none of the four takes it.
struct AboutSection: View {
  @Environment(\.openURL) private var openURL
  @Environment(\.colorScheme) private var scheme
  @State private var donating = false
  @State private var visiting = false

  private let columns = [GridItem(.flexible(), spacing: WSTokens.Space.sm), GridItem(.flexible(), spacing: WSTokens.Space.sm)]

  var body: some View {
    VStack(spacing: WSTokens.Space.md) {
      // A window's light on a wall, the one drawing no room takes, so the card closes the page
      // on a picture of its own, on the ground the Ask card stands on (`DrawnGround`) and in the
      // page's appearance as it is: forced dark on a gray card, the light read faint. It stops
      // drawing once scrolled past (`Backdrop`). The mark and the name stand together at its foot,
      // below the light.
      let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
      Button { visiting = true } label: {
        Color.clear
          .aspectRatio(2.2, contentMode: .fit)
          .background {
            DrawnGround { Backdrop(drawing: .window, prominence: scheme == .light ? 3 : 2.5, fade: false) }
          }
          .overlay(alignment: .bottomLeading) {
            HStack(spacing: WSTokens.Space.sm) {
              Image("Mark")
                .resizable()
                .scaledToFit()
                .frame(width: WSTokens.Space.hitSm, height: WSTokens.Space.hitSm)
                .accessibilityHidden(true)
              Text("WikiSubmission")
                .role(WSTokens.Role.heading)
                .foregroundStyle(WSTokens.Color.ink1)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            }
            .padding(WSTokens.Space.md)
          }
          .clipShape(shape)
          .overlay(shape.strokeBorder(WSTokens.Color.hairline1, lineWidth: WSTokens.hairline / 2))
          .contentShape(shape)
      }
      .buttonStyle(.plain)
      .accessibilityElement(children: .combine)
      .accessibilityLabel("WikiSubmission")
      .accessibilityHint("Opens wikisubmission.org")

      LazyVGrid(columns: columns, spacing: WSTokens.Space.sm) {
        Button {
          if Giving.available { donating = true } else { openURL(AppConfig.siteURL.appending(path: "donate")) }
        } label: {
          Label("Donate", systemImage: "heart").frame(maxWidth: .infinity)
        }
        .glassAction(size: .small)
        // The letter and the share's words are Settings' About rows' too (`AppConfig`).
        Button {
          if let letter = AppConfig.supportLetter { openURL(letter) }
        } label: {
          Label("Contact", systemImage: "envelope").frame(maxWidth: .infinity)
        }
        .glassAction(size: .small)
        ShareLink(
          item: AppConfig.appStoreURL,
          subject: Text("WikiSubmission"),
          message: Text("WikiSubmission: \(AppConfig.tagline)")
        ) {
          Label("Share", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity)
        }
        .glassAction(size: .small)
        Button {
          openURL(AppConfig.appStoreReviewURL)
        } label: {
          Label("Review", systemImage: "star").frame(maxWidth: .infinity)
        }
        .glassAction(size: .small)
      }

      Text("Version \(Bundle.main.version)")
        .role(WSTokens.Role.caption)
        .monospacedDigit()
        .foregroundStyle(WSTokens.Color.ink3)
        .padding(.top, WSTokens.Space.xs)
    }
    .frame(maxWidth: .infinity)
    .pageMargins()
    .padding(.vertical, WSTokens.Space.md)
    .padding(.top, WSTokens.Space.lg)
    .sheet(isPresented: $donating) { DonateSheet() }
    .sheet(isPresented: $visiting) { SafariSheet(url: AppConfig.siteURL).ignoresSafeArea() }
  }
}

#Preview { ScrollView { AboutSection() }.previewEnvironment() }
