import SwiftUI
import WSTokens

/// A notification opened in full: an announcement, whose words are the point rather than a screen
/// they lead to. Kept from the tap (`Notifications.notice`), since the alert
/// is all the app has of it.
struct OpenedNotification: Identifiable, Equatable, Sendable {
  let id = UUID()
  /// Its stream, which names the kind: `announcements`, or `notice` for a notice the app raises.
  let stream: String
  let title: String
  let body: String
  /// An announcement's call to action: where it leads, and its button's words where it has them.
  let link: String?
  let actionLabel: String?

  /// The streams opened in a sheet. The day's verse opens the Daily reading, a prayer or a fast its
  /// tab, and news of edit access (`account`) the community it names or Permissions, by their
  /// paths.
  static let streams: Set<String> = ["announcements"]

}

/// The sheet a tapped announcement opens, and a notice of high priority as it first
/// arrives (`heading` Notice): Notification in the bar with Close, its title,
/// its words in full as a notice sets them (`NoticeText`, so a link in them works), and an
/// announcement's call to action as the one button that leads, "Read more" where it was given no
/// words, as the site's composer offers. The button closes the sheet and goes where the link does.
struct NotificationSheet: View {
  let opened: OpenedNotification
  var heading: LocalizedStringKey = "Notification"
  let follow: (String) -> Void
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.md) {
          Text(opened.title)
            .role(WSTokens.Role.heading)
            .foregroundStyle(WSTokens.Color.ink1)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
          NoticeText(text: opened.body) { link in
            dismiss()
            follow(link)
          }
          .textSelection(.enabled)
          if let link = opened.link {
            Button(opened.actionLabel ?? String(localized: "Read more")) {
              dismiss()
              follow(link)
            }
            .primaryAction()
            .padding(.top, WSTokens.Space.xs)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .pageMargins()
        .padding(.vertical, WSTokens.Space.md)
      }
      .pageBackground()
      .navigationTitle(heading)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
      }
    }
    .presentationDetents([.medium, .large])
  }
}
