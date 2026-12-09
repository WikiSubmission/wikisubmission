import PassKit
import SwiftUI
import WSTokens

/// Donate, as the site's donate page leads (docs/Features/donate.md): the amount large, chosen on
/// a slider that steps through the amounts with a tick at each, or typed in its place as a custom
/// amount, then Apple's Donate with Apple Pay button, a contribution once charged by
/// the site through Stripe and receipted to the donor's email. Monthly and the other ways stay on
/// the site, a link at the foot. Thanks once made, in place of the choices.
struct DonateSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.openURL) private var openURL
  /// The slider's place among `Giving.amounts`, $25 to begin.
  @State private var step = 2
  /// Whether the amount is typed rather than chosen on the slider.
  @State private var custom = false
  @State private var other = ""
  @State private var giving = false
  @State private var given = false
  @State private var failure: String?
  @FocusState private var typing: Bool

  /// The contribution in cents: the slider's, or the dollars typed.
  private var cents: Int? {
    if !custom { return Giving.amounts[step] }
    guard let dollars = Self.amount(typed: other) else { return nil }
    let value = NSDecimalNumber(decimal: dollars * 100).intValue
    return Giving.range.contains(value) ? value : nil
  }

  /// The dollars typed, read whole or not at all: digits, with the locale's own decimal mark once
  /// at most. Anything else is refused, since a parser that stops at the first mark it does not
  /// know took "12,50" for 12 and "1,000" for 1.
  static func amount(typed: String, locale: Locale = .current) -> Decimal? {
    let text = typed.trimmingCharacters(in: .whitespaces)
    let parts = text.components(separatedBy: locale.decimalSeparator ?? ".")
    guard !text.isEmpty, parts.count <= 2 else { return nil }
    var plain: [String] = []
    for part in parts {
      // Digits as any keyboard types them, written as the plain ones `Decimal` reads.
      let digits = part.compactMap { $0.wholeNumberValue }.filter { (0...9).contains($0) }
      guard digits.count == part.count else { return nil }
      plain.append(digits.map { String($0) }.joined())
    }
    guard plain.contains(where: { !$0.isEmpty }) else { return nil }
    let whole = plain[0].isEmpty ? "0" : plain[0]
    let fraction = plain.count > 1 ? plain[1] : ""
    return Decimal(string: fraction.isEmpty ? whole : "\(whole).\(fraction)")
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ScrollView {
        VStack(alignment: .leading, spacing: WSTokens.Space.lg) {
          // The title a step clear of its line, as every stage's heading sets the two: a step
          // closer, a descender in the title touched the words beneath.
          VStack(alignment: .leading, spacing: WSTokens.Space.md) {
            Text(given ? "Thank you" : "Donate")
              .role(WSTokens.Role.display)
              .foregroundStyle(WSTokens.Color.ink1)
              .accessibilityAddTraits(.isHeader)
            Text(given
              ? "Your contribution keeps WikiSubmission free to read and share. A receipt is on its way to your email."
              : "WikiSubmission is free to read and share. Your contribution keeps it that way.")
              .role(WSTokens.Role.lead)
              .foregroundStyle(WSTokens.Color.ink2)
          }
          if !given { amounts }
        }
        .padding(.top, WSTokens.Space.xl)
        .padding(.bottom, WSTokens.Space.md)
      }
      .scrollIndicators(.hidden)
      .scrollBounceBehavior(.basedOnSize)
      .scrollDismissesKeyboard(.interactively)

      VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
        if given {
          Button { dismiss() } label: { Text("Done").frame(maxWidth: .infinity) }
            .primaryAction()
        } else {
          if let failure {
            Text(failure).role(WSTokens.Role.subhead).foregroundStyle(WSTokens.Color.danger)
          }
          PayWithApplePayButton(.donate) { give() }
            .payWithApplePayButtonStyle(.automatic)
            .frame(height: WSTokens.Space.hit)
            .clipShape(Capsule())
            .disabled(cents == nil || giving)
            .opacity(cents == nil ? WSTokens.Opacity.disabled : 1)
          Text("WikiSubmission is a 501(c)(3) nonprofit, and contributions are tax-deductible as the law allows. Your receipt comes to the email you pay with.")
            .role(WSTokens.Role.caption)
            .foregroundStyle(WSTokens.Color.ink3)
          // The arrow says the link leaves the app for the site, as the site's own outward links do.
          Button {
            openURL(AppConfig.siteURL.appending(path: "donate"))
          } label: {
            HStack(spacing: WSTokens.Space.xs) {
              Text("Contribute monthly or another way")
              Image(systemName: "arrow.up.right").imageScale(.small)
            }
          }
          .role(WSTokens.Role.subhead)
          .foregroundStyle(WSTokens.Color.accent)
        }
      }
      .padding(.vertical, WSTokens.Space.md)
    }
    .pageGutter(WSTokens.Space.xl)
    .frame(maxWidth: WSTokens.Screen.sheet, maxHeight: .infinity, alignment: .topLeading)
    .frame(maxWidth: .infinity)
    .background(alignment: .top) {
      GeometryReader { proxy in
        Backdrop(drawing: .lantern, prominence: 1.3, hue: WSTokens.Color.accent)
          .frame(height: proxy.size.height * 0.6)
      }
      .ignoresSafeArea()
    }
    .pageBackground()
    .presentationDetents([.large])
    .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: given)
  }

  /// The amount, large and centered: the slider's beneath it, counting as it moves with a tick at
  /// each step; or, as a custom amount, the same figure as a field to type in. The way between the
  /// two last.
  private var amounts: some View {
    VStack(spacing: WSTokens.Space.md) {
      if custom {
        HStack(spacing: 0) {
          Text("$").foregroundStyle(WSTokens.Color.ink3)
          TextField("0", text: $other)
            .keyboardType(.decimalPad)
            .focused($typing)
            .fixedSize()
            .foregroundStyle(WSTokens.Color.ink1)
        }
        .role(WSTokens.Role.numeral)
        .frame(minHeight: WSTokens.Space.hit)
        Text("From $1 to $10,000.").role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
      } else {
        Text(Self.dollars(Giving.amounts[step]))
          .role(WSTokens.Role.numeral)
          .monospacedDigit()
          .foregroundStyle(WSTokens.Color.ink1)
          .contentTransition(.numericText(value: Double(Giving.amounts[step])))
          .animation(WSTokens.Motion.Curve.settle(WSTokens.Motion.settle), value: step)
          .frame(minHeight: WSTokens.Space.hit)
          .accessibilityHidden(true)
        Slider(
          value: Binding(get: { Double(step) }, set: { step = Int($0.rounded()) }),
          in: 0...Double(Giving.amounts.count - 1),
          step: 1
        ) {
          Text("Amount")
        } minimumValueLabel: {
          Text(Self.dollars(Giving.amounts[0])).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
        } maximumValueLabel: {
          Text(Self.dollars(Giving.amounts[Giving.amounts.count - 1])).role(WSTokens.Role.caption).foregroundStyle(WSTokens.Color.ink3)
        }
        .tint(WSTokens.Color.accent)
        .haptic(.selection, trigger: step)
        .accessibilityValue(Self.dollars(Giving.amounts[step]))
        .onChange(of: step) { failure = nil }
      }
      Button(custom ? "Choose an amount" : "Custom amount") {
        custom.toggle()
        typing = custom
        failure = nil
      }
      .glassAction(size: .small)
    }
    .frame(maxWidth: .infinity)
  }

  private func give() {
    guard let cents, !giving else { return }
    typing = false
    giving = true
    failure = nil
    Task {
      let outcome = await Giving.give(cents: cents)
      giving = false
      switch outcome {
      case .given: given = true
      case .cancelled: break
      case .failed(let why): failure = why
      }
    }
  }

  /// An amount in whole dollars, "$25".
  private static func dollars(_ cents: Int) -> String {
    (Decimal(cents) / 100).formatted(.currency(code: "USD").precision(.fractionLength(0)))
  }
}

#Preview { DonateSheet().previewEnvironment() }
