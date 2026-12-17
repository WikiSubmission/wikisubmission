import SwiftUI
import WSTokens

/// UIKit's search presentation can crash when an iPad app runs on Mac.
/// Keep the field in the page there, without creating a UISearchController.
enum AppSearch {
  static var usesInlineField: Bool { ProcessInfo.processInfo.isiOSAppOnMac }

  /// Makes a field active once its screen has settled: a field asked for as the view is built is
  /// shown but never takes the keyboard.
  static func activate(_ field: Binding<Bool>) async {
    try? await Task.sleep(for: .milliseconds(600))
    field.wrappedValue = true
  }

  /// Takes the keyboard down, the field keeping its words: a suggestion chosen runs its search,
  /// and a keyboard left up sent Return as a second search.
  @MainActor static func lowerKeyboard() {
    UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
  }
}

/// From iOS 18 the system's field is made active through its search focus, which moves the keyboard
/// as well; `isPresented` alone showed the field without the keyboard. Before it, `isPresented`.
private struct SystemSearch: ViewModifier {
  @Binding var text: String
  var presented: Binding<Bool>
  let placement: SearchFieldPlacement
  let prompt: Text
  @FocusState private var focused: Bool

  @ViewBuilder
  func body(content: Content) -> some View {
    if #available(iOS 18, *) {
      content
        .searchable(text: $text, placement: placement, prompt: prompt)
        .searchFocused($focused)
        .onChange(of: presented.wrappedValue) { _, value in focused = value }
        .onChange(of: focused) { _, value in presented.wrappedValue = value }
    } else {
      content.searchable(text: $text, isPresented: presented, placement: placement, prompt: prompt)
    }
  }
}

extension View {
  func appSearchable(
    text: Binding<String>, isPresented: Binding<Bool>? = nil,
    placement: SearchFieldPlacement = .automatic, prompt: LocalizedStringKey
  ) -> some View {
    appSearchable(text: text, isPresented: isPresented, placement: placement, prompt: Text(prompt))
  }

  func appSearchable(
    text: Binding<String>, isPresented: Binding<Bool>? = nil,
    placement: SearchFieldPlacement = .automatic, prompt: Text
  ) -> some View {
    modifier(AppSearchField(text: text, presented: isPresented, placement: placement, prompt: prompt))
  }

  /// A list's search behind its bar's own button: opened, the field stands under the title with the
  /// keyboard up and stays there as the list scrolls, where the system's drawer goes away with the
  /// scroll; closing it clears the words. The screen's bar holds the button that opens it
  /// (`BarSearchItem`). A screen that runs its search on Return hears it with `onSubmit`, set after this.
  func barSearch(text: Binding<String>, isOpen: Binding<Bool>, prompt: LocalizedStringKey) -> some View {
    barSearch(text: text, isOpen: isOpen, prompt: Text(prompt))
  }

  func barSearch(text: Binding<String>, isOpen: Binding<Bool>, prompt: Text) -> some View {
    modifier(BarSearch(text: text, open: isOpen, prompt: prompt))
  }

  /// Where the field is the page's own (Mac, iPad on Mac), the scroll's soft edge under it is left
  /// off: with the field set as a bar over the list, the edge blurred the results as one tall veil.
  @ViewBuilder
  func appSearchEdges() -> some View {
    if #available(iOS 26, *), AppSearch.usesInlineField {
      scrollEdgeEffectHidden(true, for: .top)
    } else {
      self
    }
  }

  @ViewBuilder
  func appSearchSuggestions<Suggestions: View>(@ViewBuilder _ suggestions: () -> Suggestions) -> some View {
    if AppSearch.usesInlineField { self } else { searchSuggestions(suggestions) }
  }
}

private struct AppSearchField: ViewModifier {
  @Binding var text: String
  var presented: Binding<Bool>?
  let placement: SearchFieldPlacement
  let prompt: Text
  @FocusState private var focused: Bool
  /// The page's margin, so the field stands in line with the chips and cards under it.
  @Environment(\.pageMargin) private var margin

  @ViewBuilder
  func body(content: Content) -> some View {
    if AppSearch.usesInlineField {
      content.safeAreaInset(edge: .top, spacing: 0) {
        InlineSearchField(text: $text, prompt: prompt, focused: $focused)
        .padding(.horizontal, margin)
        .padding(.vertical, WSTokens.Space.xs)
        .background(WSTokens.Color.page)
      }
      .onAppear { if presented?.wrappedValue == true { focused = true } }
      .onChange(of: presented?.wrappedValue) { _, value in
        if let value { focused = value }
      }
      .onChange(of: focused) { _, value in presented?.wrappedValue = value }
    } else if let presented {
      content.modifier(SystemSearch(text: $text, presented: presented, placement: placement, prompt: prompt))
    } else {
      content.searchable(text: $text, placement: placement, prompt: prompt)
    }
  }
}

/// The button that opens a bar's search (`barSearch`), away while the field stands.
struct BarSearchItem: ToolbarContent {
  let title: Text
  @Binding var isOpen: Bool

  init(_ title: LocalizedStringKey, isOpen: Binding<Bool>) {
    self.init(Text(title), isOpen: isOpen)
  }

  init(_ title: Text, isOpen: Binding<Bool>) {
    self.title = title
    _isOpen = isOpen
  }

  var body: some ToolbarContent {
    if !isOpen {
      ToolbarItem(placement: .topBarTrailing) {
        Button {
          withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { isOpen = true }
        } label: {
          Label { title } icon: { Image(systemName: "magnifyingglass") }
        }
      }
    }
  }
}

private struct BarSearch: ViewModifier {
  @Binding var text: String
  @Binding var open: Bool
  let prompt: Text
  @FocusState private var focused: Bool
  /// Whether the keyboard came up for this opening: the field appears again each time its screen is
  /// come back to, and raised the keyboard over it.
  @State private var raised = false
  @Environment(\.pageMargin) private var margin

  func body(content: Content) -> some View {
    content.pinnedBar {
      if open {
        HStack(spacing: WSTokens.Space.sm) {
          InlineSearchField(text: $text, prompt: prompt, focused: $focused)
          Button("Close search", systemImage: "xmark") {
            focused = false
            text = ""
            withAnimation(WSTokens.Motion.Curve.settle(WSTokens.Motion.fast)) { open = false }
          }
          .labelStyle(.iconOnly)
          .glassAction(size: .regular)
          .buttonBorderShape(.circle)
        }
        .padding(.horizontal, margin)
        .padding(.vertical, WSTokens.Space.xs)
        .onAppear {
          guard !raised else { return }
          raised = true
          focused = true
        }
        .transition(.opacity)
      }
    }
    .onChange(of: open) { _, now in if !now { raised = false } }
  }
}

/// The search field set in the page rather than the navigation bar: where the system's field
/// cannot be (an iPad app on a Mac), a search opened from a bar's button (`barSearch`), or a screen
/// with no bar to hold it (the onboarding's steps).
struct InlineSearchField: View {
  @Binding var text: String
  let prompt: Text
  var focused: FocusState<Bool>.Binding

  var body: some View {
    HStack(spacing: WSTokens.Space.sm) {
      Image(systemName: "magnifyingglass").foregroundStyle(WSTokens.Color.ink3)
      TextField(text: $text, prompt: prompt) { prompt }
        .textFieldStyle(.plain)
        .submitLabel(.search)
        .autocorrectionDisabled()
        .textInputAutocapitalization(.never)
        .focused(focused)
      if !text.isEmpty {
        Button("Clear search", systemImage: "xmark.circle.fill") { text = "" }
          .labelStyle(.iconOnly)
          .buttonStyle(.plain)
      }
    }
    .padding(WSTokens.Space.sm)
    .glassSurface()
  }
}
