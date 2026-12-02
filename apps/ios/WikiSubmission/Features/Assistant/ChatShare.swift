import SwiftUI
import UIKit
import WSTokens

/// A chat's link, made when asked for, handed to the system's share sheet.
struct SharedLink: Identifiable {
  let url: URL
  var id: URL { url }
}

/// The system's share sheet for a link made only once asked for, which `ShareLink` cannot wait on.
struct ActivitySheet: UIViewControllerRepresentable {
  let items: [Any]

  func makeUIViewController(context: Context) -> UIActivityViewController {
    UIActivityViewController(activityItems: items, applicationActivities: nil)
  }

  func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

extension View {
  /// The share sheet for a link once there is one, at the height the system gives it.
  func shareSheet(_ link: Binding<SharedLink?>) -> some View {
    sheet(item: link) { link in
      ActivitySheet(items: [link.url])
        .presentationDetents([.medium, .large])
        .ignoresSafeArea()
    }
  }
}

/// Sharing a chat, as the site's Share this chat card does it, drawn as the account card is: a card
/// with the share glyph in a round fill (the accent's wash once there is a link), what stands (Not
/// shared, or Shared with the link's address beneath) and the one action that leads at its
/// trailing end, Create link and then Copy link. Beneath it, quiet, Share (the system's sheet), Open
/// link and, for a kept conversation, Stop sharing; then the line on who can read it. Nothing is
/// shared until the reader asks. A kept conversation's link carries on to the newer messages each
/// time it is shared or copied; a guest's is a copy as the chat stood, with no owner, so it cannot
/// be taken back. Opened from the chat and from Chats.
struct ShareChatSheet: View {
  /// What the sheet works on.
  struct Sharing {
    /// The link already made, if any, read as the sheet opens.
    let current: () async -> URL?
    /// Makes the link, or carries it on to the chat as it stands now.
    let make: () async throws -> URL
    /// Takes the link away; nil where it cannot be (a guest's copy).
    let stop: (() async throws -> Void)?
    let note: LocalizedStringKey
  }

  let sharing: Sharing
  /// The link as it now stands, or nil once sharing stops, for Chats to mark the row.
  var changed: (URL?) -> Void = { _ in }
  @Environment(\.dismiss) private var dismiss
  @Environment(\.openURL) private var openURL
  @State private var link: URL?
  @State private var reading = true
  @State private var busy = false
  @State private var copied = false
  @State private var why: LocalizedStringKey?
  @State private var system: SharedLink?

  var body: some View {
    VStack(alignment: .leading, spacing: WSTokens.Space.md) {
      if reading {
        ThinkingStar(label: "Loading")
      } else {
        card
        if let link {
          FlowLayout(spacing: WSTokens.Space.sm, lineSpacing: WSTokens.Space.sm) {
            Button("Share", systemImage: "square.and.arrow.up") {
              run { system = SharedLink(url: try await made()) }
            }
            .glassAction(size: .small)
            Button("Open link", systemImage: "safari") { openURL(link) }
              .glassAction(size: .small)
            if let stop = sharing.stop {
              Button("Stop sharing") {
                run {
                  try await stop()
                  self.link = nil
                  copied = false
                  changed(nil)
                }
              }
              .glassAction(size: .small, destructive: true)
            }
          }
          .disabled(busy)
        }
        Text(sharing.note).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
      }
      if let why {
        Text(why).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.danger)
      }
      Spacer(minLength: 0)
    }
    .pageMargins()
    .padding(.vertical, WSTokens.Space.md)
    .frame(maxWidth: .infinity, alignment: .leading)
    .navigationTitle("Share this chat")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .topBarLeading) {
        Button("Close", systemImage: "xmark") { dismiss() }
      }
    }
    .shareSheet($system)
    .task {
      link = await sharing.current()
      reading = false
    }
  }

  /// What stands, and the action that leads: Create link, then Copy link.
  private var card: some View {
    HStack(spacing: WSTokens.Space.md) {
      Image(systemName: "square.and.arrow.up")
        .font(.body.weight(.semibold))
        .foregroundStyle(link == nil ? WSTokens.Color.ink2 : WSTokens.Color.accent)
        .frame(width: WSTokens.Space.hit, height: WSTokens.Space.hit)
        .background(link == nil ? WSTokens.Color.fill : WSTokens.Color.accentWash, in: Circle())
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) {
        Text(link == nil ? "Not shared" : "Shared")
          .role(WSTokens.Role.label)
          .foregroundStyle(WSTokens.Color.ink1)
        Text(link.map(Self.address) ?? String(localized: "Make a link to share it."))
          .role(WSTokens.Role.caption)
          .foregroundStyle(WSTokens.Color.ink3)
          .lineLimit(1)
          .truncationMode(.middle)
          .textSelection(.enabled)
      }
      Spacer(minLength: WSTokens.Space.sm)
      if link == nil {
        Button("Create link") { run { _ = try await made() } }
          .primaryAction(size: .small)
      } else {
        Button(copied ? "Copied" : "Copy link") {
          run {
            UIPasteboard.general.url = try await made()
            copied = true
          }
        }
        .primaryAction(size: .small, feel: .success)
      }
    }
    .disabled(busy)
    .padding(WSTokens.Space.md)
    .glassSurface()
  }

  /// A link as the card says it: its host and path, without the scheme.
  private static func address(_ url: URL) -> String {
    (url.host() ?? "") + url.path()
  }

  /// The link made or carried on to the chat as it stands, kept and told to Chats.
  private func made() async throws -> URL {
    let url = try await sharing.make()
    link = url
    changed(url)
    return url
  }

  /// One action at a time; a failure says so beneath, and the sheet stays as it was.
  private func run(_ work: @escaping () async throws -> Void) {
    guard !busy else { return }
    busy = true
    why = nil
    Task {
      defer { busy = false }
      do { try await work() } catch { why = "That did not work. Try again." }
    }
  }
}

extension View {
  /// The share sheet for a chat, at half the screen.
  func shareChatSheet(isPresented: Binding<Bool>, _ sharing: ShareChatSheet.Sharing, changed: @escaping (URL?) -> Void = { _ in }) -> some View {
    sheet(isPresented: isPresented) {
      NavigationStack { ShareChatSheet(sharing: sharing, changed: changed) }
        .presentationDetents([.medium])
    }
  }
}
