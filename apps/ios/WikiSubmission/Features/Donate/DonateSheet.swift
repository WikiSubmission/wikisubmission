import PassKit
import SwiftUI
import WSTokens

/// Donate, as the site's donate page leads (docs/Features/donate.md): the amount large, chosen on
/// a slider that steps through the amounts with a tick at each, or typed in its place as a custom
/// amount, then Apple's Donate with Apple Pay button, a contribution once charged by
/// the site through Stripe and receipted to the donor's email. Monthly and the other ways stay on
/// the site, a link at the foot. Once made, thanks in place of the choices (`DonationThanks`): the
/// amount where the slider's figure stood, marked received, over a short receipt.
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
  /// What was charged, in cents, once it is: the contribution's own amount, which for one
  /// confirmed from an earlier try is not the slider's.
  @State private var charged: Int?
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
          VStack(alignment: .leading, spacing: WSTokens.Space.sm) {
            Text(given ? "Thank you" : "Donate")
              .role(WSTokens.Role.display)
              .foregroundStyle(WSTokens.Color.ink1)
              .accessibilityAddTraits(.isHeader)
            Text(given
              ? "Your contribution keeps WikiSubmission free to read and share."
              : "WikiSubmission is free to read and share. Your contribution keeps it that way.")
              .role(WSTokens.Role.lead)
              .foregroundStyle(WSTokens.Color.ink2)
          }
          if given {
            DonationThanks(cents: charged)
          } else {
            amounts
          }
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
      case .given(let amount):
        charged = amount
        given = true
      case .cancelled: break
      case .failed(let why): failure = why
      }
    }
  }

  /// An amount in dollars, "$25", with its cents only where it has any ("$12.50").
  fileprivate static func dollars(_ cents: Int) -> String {
    (Decimal(cents) / 100).formatted(.currency(code: "USD").precision(.fractionLength(cents % 100 == 0 ? 0 : 2)))
  }
}

/// What stands in the choices' place once a contribution is made: the amount where the slider's
/// figure stood, marked received, then the contribution's facts as a short receipt, and the line
/// on its tax status that stood under the button. Each part enters after the one before, so the
/// sheet settles into its thanks rather than changing all at once.
private struct DonationThanks: View {
  /// The contribution in cents, where it says it.
  let cents: Int?
  @State private var appeared = false

  var body: some View {
    VStack(spacing: WSTokens.Space.lg) {
      VStack(spacing: WSTokens.Space.xs) {
        if let cents {
          Text(DonateSheet.dollars(cents))
            .role(WSTokens.Role.numeral)
            .monospacedDigit()
            .foregroundStyle(WSTokens.Color.ink1)
            .frame(minHeight: WSTokens.Space.hit)
        }
        HStack(spacing: WSTokens.Space.xs) {
          Image(systemName: "checkmark.circle.fill").foregroundStyle(WSTokens.Color.success)
          Text("Received").foregroundStyle(WSTokens.Color.ink2)
        }
        .role(WSTokens.Role.label)
      }
      .frame(maxWidth: .infinity)
      .accessibilityElement(children: .combine)
      .entering(appeared, after: 0.1)

      // Rows grouped as a list groups them stand on the solid card (`solidSurface`).
      VStack(spacing: 0) {
        fact("Date", Date.now.formatted(date: .long, time: .omitted))
        Rectangle()
          .fill(WSTokens.Color.hairline1)
          .frame(height: WSTokens.hairline)
          .padding(.leading, WSTokens.Space.md)
        fact("Receipt", String(localized: "Sent to your email"))
      }
      .solidSurface()
      .entering(appeared, after: 0.3)

      Text("WikiSubmission is a 501(c)(3) nonprofit, and contributions are tax-deductible as the law allows.")
        .role(WSTokens.Role.caption)
        .foregroundStyle(WSTokens.Color.ink3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .entering(appeared, after: 0.5)
    }
    .onAppear { appeared = true }
  }

  /// One fact of the receipt: its name in the second ink, its value at the trailing end.
  private func fact(_ name: LocalizedStringKey, _ value: String) -> some View {
    HStack(spacing: WSTokens.Space.md) {
      Text(name).foregroundStyle(WSTokens.Color.ink2)
      Spacer(minLength: WSTokens.Space.sm)
      Text(value)
        .foregroundStyle(WSTokens.Color.ink1)
        .multilineTextAlignment(.trailing)
    }
    .role(WSTokens.Role.label)
    .padding(.horizontal, WSTokens.Space.md)
    .frame(minHeight: WSTokens.Space.hit)
    .accessibilityElement(children: .combine)
  }
}

#Preview { DonateSheet().previewEnvironment() }
