import SwiftUI
import WSTokens

/// The way to suggest a change to anything the app shows, one sheet for every kind with the words
/// of its case (`ChangeSuggestion.Kind`), as the site's `SuggestChange`: a field for what should change,
/// a line naming the thing, and Send, which hands it to whoever keeps it. The database's refusal
/// (five already open, say) stands in the footer in the line's place. `sent` is told once it has
/// gone, so the button that opened it can say so.
struct SuggestionSheet: View {
  let kind: ChangeSuggestion.Kind
  /// The thing as the database names it: a community's id.
  let subject: String
  /// The thing as a reader knows it: "Tucson".
  let what: String
  var sent: () -> Void = {}
  @Environment(\.dismiss) private var dismiss
  @State private var words = ""
  @State private var sending = false
  @State private var refused: String?

  var body: some View {
    NavigationStack {
      Form {
        Section {
          TextField(kind.placeholder, text: $words, prompt: Text(kind.placeholder), axis: .vertical).lineLimit(4...8)
        } footer: {
          Text(refused ?? kind.note(what))
            .foregroundStyle(refused == nil ? WSTokens.Color.ink2 : WSTokens.Color.danger)
        }
      }
      .navigationTitle(kind.action)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Send") {
            sending = true
            Task {
              do {
                try await ChangeSuggestion.submit(kind, subject: subject, body: words)
                sent()
                dismiss()
              } catch { refused = error.localizedDescription }
              sending = false
            }
          }
          .disabled(sending || words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
      }
    }
    .presentationDetents([.medium])
  }
}
