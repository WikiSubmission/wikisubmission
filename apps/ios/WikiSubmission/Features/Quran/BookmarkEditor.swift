import SwiftUI
import WSTokens

/// A bookmark's note and tags, the site's `BookmarkEditor`: the note, then every tag in use as a
/// row to file it under or take it from, and a field for a new one, which Return files it under
/// (and Save, if it is still being typed). Save writes both (`Bookmarks.edit`), here and on the
/// account.
struct BookmarkEditor: View {
  let bookmark: LocalStore.Bookmark
  /// Every tag in use across the bookmarks, A to Z.
  let known: [String]
  let signedIn: Bool
  @Environment(\.dismiss) private var dismiss
  @State private var note: String
  @State private var tags: [String]
  @State private var typed = ""
  /// The note's field, which takes the keyboard when there is no note yet: opened from Add Note,
  /// writing it is the reason the sheet is up.
  @FocusState private var writing: Bool

  init(bookmark: LocalStore.Bookmark, known: [String], signedIn: Bool) {
    self.bookmark = bookmark
    self.known = known
    self.signedIn = signedIn
    _note = State(initialValue: bookmark.note ?? "")
    _tags = State(initialValue: bookmark.tags)
  }

  private var shown: [String] { known + tags.filter { !known.contains($0) } }
  private var full: Bool { tags.count >= LocalStore.Bookmark.tagLimit }
  private var changed: Bool {
    note.trimmingCharacters(in: .whitespacesAndNewlines) != (bookmark.note ?? "") || filed != bookmark.tags
  }

  /// The tags with the one still being typed, which Save files it under too.
  private var filed: [String] {
    guard let tag = LocalStore.Bookmark.tidy([typed]).first, !full else { return tags }
    let same = shown.first { $0.caseInsensitiveCompare(tag) == .orderedSame } ?? tag
    return LocalStore.Bookmark.tidy(tags + [same])
  }

  var body: some View {
    Form {
      Section("Note") {
        TextField("Note", text: $note, axis: .vertical)
          .lineLimit(3...8)
          .focused($writing)
      }
      Section("Tags") {
        ForEach(shown, id: \.self) { tag in
          let on = tags.contains(tag)
          Button {
            tags = on ? tags.filter { $0 != tag } : LocalStore.Bookmark.tidy(tags + [tag])
          } label: {
            HStack {
              Text(tag).foregroundStyle(WSTokens.Color.ink1)
              Spacer()
              if on { Image(systemName: "checkmark").foregroundStyle(WSTokens.Color.accent) }
            }
            .contentShape(Rectangle())
          }
          .disabled(full && !on)
          .accessibilityAddTraits(on ? .isSelected : [])
        }
        TextField("New Tag", text: $typed)
          .submitLabel(.done)
          .onSubmit(add)
          .disabled(full)
      }
    }
    // A field asked for focus as the sheet rises is shown but never takes the keyboard; once it
    // has settled, it does.
    .task {
      guard (bookmark.note ?? "").isEmpty else { return }
      try? await Task.sleep(for: .milliseconds(500))
      writing = true
    }
    .navigationTitle("Note and Tags")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
      ToolbarItem(placement: .confirmationAction) { Button("Save", action: save).disabled(!changed) }
    }
  }

  /// Files the bookmark under the tag typed; one in use by another spelling, as it is spelled.
  private func add() {
    tags = filed
    typed = ""
  }

  private func save() {
    Bookmarks.edit(bookmark.kind, bookmark.ref, note: note, tags: filed, signedIn: signedIn)
    dismiss()
  }
}
