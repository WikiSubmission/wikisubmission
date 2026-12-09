import Foundation
import PassKit

/// A contribution made with Apple Pay (docs/Features/donate.md): Apple's payment sheet takes it, and the
/// site charges it through Stripe from the token Apple returns (`POST /api/donations/apple-pay`),
/// so the app holds no payment key. WikiSubmission is an approved nonprofit (App Review Guideline
/// 3.2.1(vi)), so Apple takes no share; a monthly contribution and the other ways stay on the site.
enum Giving {
  /// The merchant ID the App ID and Stripe's certificate name.
  static let merchant = "merchant.org.wikisubmission"
  static let networks: [PKPaymentNetwork] = [.visa, .masterCard, .amex, .discover]

  /// Whether this phone can pay with Apple Pay at all: without it, Donate opens the site's page.
  static var available: Bool { PKPaymentAuthorizationController.canMakePayments() }

  /// The amounts the slider steps through, in cents.
  static let amounts = [500, 1_000, 2_500, 5_000, 10_000, 25_000]
  /// A contribution is a dollar to ten thousand, as the site takes it.
  static let range = 100...1_000_000

  /// Asks Apple Pay for a contribution of `cents`; true once the site has charged it, false where the
  /// donor cancelled or it could not be made (`failure` says why, for the sheet to show).
  @MainActor
  static func give(cents: Int) async -> GivingOutcome {
    if let pending = PendingContribution.read() {
      return await GivingSession.charge(pending)
    }
    let request = PKPaymentRequest()
    request.merchantIdentifier = merchant
    request.supportedNetworks = networks
    request.merchantCapabilities = .threeDSecure
    request.countryCode = "US"
    request.currencyCode = "USD"
    // The email the receipt goes to, which Apple Pay keeps with the shipping contact.
    request.requiredShippingContactFields = [.emailAddress]
    request.paymentSummaryItems = [
      PKPaymentSummaryItem(label: "WikiSubmission", amount: NSDecimalNumber(value: Double(cents) / 100)),
    ]
    let session = GivingSession(cents: cents)
    let controller = PKPaymentAuthorizationController(paymentRequest: request)
    controller.delegate = session
    guard await controller.present() else { return .failed(String(localized: "Apple Pay could not be opened.")) }
    return await session.outcome()
  }
}

enum GivingOutcome: Equatable, Sendable {
  /// Charged. The amount in cents, read from the contribution itself: one confirmed from an
  /// earlier try is not the amount the sheet shows now.
  case given(cents: Int?)
  case cancelled
  case failed(String)
}

/// One contribution's turn through Apple Pay, on the main actor as the payment sheet calls it: the payment
/// sent to the site as it is authorized, and the outcome given back once the sheet has gone.
@MainActor
private final class GivingSession: NSObject {
  let cents: Int
  private var result: GivingOutcome = .cancelled
  private var finished: CheckedContinuation<GivingOutcome, Never>?
  private var done = false

  init(cents: Int) { self.cents = cents }

  /// The outcome once the payment sheet has gone.
  func outcome() async -> GivingOutcome {
    if done { return result }
    return await withCheckedContinuation { finished = $0 }
  }

  /// The site's charge of the contribution; why it was not made, in the site's words, where it was not.
  fileprivate static func charge(_ pending: PendingContribution) async -> GivingOutcome {
    // Stripe may discard idempotency keys after a day, so an unresolved payment is never sent
    // again past that window: it could then charge twice. It is let go instead, said once, and the
    // next contribution is a new one the donor authorizes on its own sheet, which blocking would
    // not protect.
    guard Date().timeIntervalSince1970 - pending.created < 23 * 3600 else {
      PendingContribution.clear()
      return .failed(String(localized: "An earlier contribution from this device could not be confirmed. If it was charged, its receipt went to your email. You can contribute again now."))
    }
    var request = URLRequest(url: AppConfig.siteURL.appending(path: "api/donations/apple-pay"))
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.timeoutInterval = 50
    request.httpBody = pending.body
    do {
      let (reply, response) = try await URLSession.shared.data(for: request)
      let status = (response as? HTTPURLResponse)?.statusCode
      let said = (try? JSONSerialization.jsonObject(with: reply)) as? [String: Any]
      if status == 200, said?["charged"] as? Bool == true {
        PendingContribution.clear()
        return .given(cents: pending.cents)
      }
      // A card that would not pay, and a request the site would not take, charged nothing: definite.
      if status == 402 || status == 400 { PendingContribution.clear() }
      return .failed(said?["error"] as? String ?? String(localized: "Your contribution has not been confirmed. Trying again will check the same contribution."))
    } catch {
      return .failed(String(localized: "Your contribution has not been confirmed. Trying again will check the same contribution."))
    }
  }

}

extension GivingSession: PKPaymentAuthorizationControllerDelegate {
  func paymentAuthorizationController(
    _ controller: PKPaymentAuthorizationController,
    didAuthorizePayment payment: PKPayment,
    handler completion: @escaping (PKPaymentAuthorizationResult) -> Void
  ) {
    let body: [String: Any] = [
      "amount": cents,
      "token": String(data: payment.token.paymentData, encoding: .utf8) ?? "",
      "network": payment.token.paymentMethod.network?.rawValue ?? "",
      "instrument": payment.token.paymentMethod.displayName ?? "",
      "transaction": payment.token.transactionIdentifier,
      "email": payment.shippingContact?.emailAddress ?? "",
    ]
    Task {
      let pending: PendingContribution
      if let existing = PendingContribution.read() {
        pending = existing
      } else {
        guard let data = try? JSONSerialization.data(withJSONObject: body),
              let saved = PendingContribution.save(data) else {
          result = .failed(String(localized: "The contribution could not be saved securely. Please try again."))
          completion(PKPaymentAuthorizationResult(status: .failure, errors: nil))
          return
        }
        pending = saved
      }
      let outcome = await Self.charge(pending)
      result = outcome
      let charged: Bool
      if case .given = outcome { charged = true } else { charged = false }
      completion(PKPaymentAuthorizationResult(status: charged ? .success : .failure, errors: nil))
    }
  }

  func paymentAuthorizationControllerDidFinish(_ controller: PKPaymentAuthorizationController) {
    controller.dismiss()
    done = true
    finished?.resume(returning: result)
    finished = nil
  }
}

/// The original authorization is kept on this device until the server gives a definite answer.
/// A retry uses the exact same transaction and amount, including after the app closes.
private struct PendingContribution: Codable {
  let created: TimeInterval
  let body: Data
  private static let key = "donation.pending"

  /// The amount it was authorized for, in cents, as what was sent says it.
  var cents: Int? {
    ((try? JSONSerialization.jsonObject(with: body)) as? [String: Any])?["amount"] as? Int
  }

  static func read() -> Self? {
    guard let stored = Keychain.read(key), !stored.isEmpty else { return nil }
    // A damaged record is never sent again; read as made long ago, it is let go with its note.
    return (try? JSONDecoder().decode(Self.self, from: Data(stored.utf8)))
      ?? Self(created: 0, body: Data())
  }

  static func save(_ body: Data) -> Self? {
    let pending = Self(created: Date().timeIntervalSince1970, body: body)
    guard let encoded = try? JSONEncoder().encode(pending),
          let value = String(data: encoded, encoding: .utf8) else { return nil }
    Keychain.write(value, for: key)
    return Keychain.read(key) == value ? pending : nil
  }

  static func clear() { Keychain.write("", for: key) }
}
