import Foundation
import StoreKit

/// What a person holds of the app's products.
public enum Support: Equatable, Sendable {
  case none
  /// A subscription, until the day it next renews or ends, where the store says.
  case subscribed(until: Date?)
  case lifetime

  public var isActive: Bool { self != .none }
}

/// The three products the old app sold, under the identifiers it sold them by, so a person who
/// subscribed or bought there holds the same here. The store on the phone is the only record:
/// StoreKit checks each purchase's signature itself, so no server and no shared secret take part.
public enum Supporter {
  public static let monthly = "com.motoread.Quran.monthly"
  public static let yearly = "com.motoread.Quran.yearly"
  public static let lifetime = "com.motoread.Quran.lifetime"
  public static let products: Set<String> = [monthly, yearly, lifetime]

  /// One purchase the store counts as current.
  public struct Held: Equatable, Sendable {
    public var product: String
    public var expires: Date?
    public var revoked: Date?

    public init(product: String, expires: Date? = nil, revoked: Date? = nil) {
      self.product = product
      self.expires = expires
      self.revoked = revoked
    }
  }

  /// What the purchases come to. A refunded one counts for nothing, the one-time purchase
  /// outranks a subscription, and of two subscriptions the later end stands. Whether a
  /// subscription has lapsed is the store's to say, by no longer listing it.
  public static func support(from held: [Held]) -> Support {
    let live = held.filter { products.contains($0.product) && $0.revoked == nil }
    if live.contains(where: { $0.product == lifetime }) { return .lifetime }
    guard !live.isEmpty else { return .none }
    let ends = live.map(\.expires)
    if ends.contains(where: { $0 == nil }) { return .subscribed(until: nil) }
    return .subscribed(until: ends.compactMap { $0 }.max())
  }

  /// What the person holds now, from the purchases the store has verified.
  public static func current() async -> Support {
    var held: [Held] = []
    for await result in StoreKit.Transaction.currentEntitlements {
      guard case .verified(let transaction) = result else { continue }
      held.append(Held(product: transaction.productID, expires: transaction.expirationDate, revoked: transaction.revocationDate))
    }
    return support(from: held)
  }

  /// What the person holds, again each time the store reports a purchase, a renewal or a refund
  /// while the app runs. Each report is marked as received, as the store asks.
  public static func changes() -> AsyncStream<Support> {
    AsyncStream { continuation in
      let task = Task {
        for await result in StoreKit.Transaction.updates {
          if case .verified(let transaction) = result { await transaction.finish() }
          continuation.yield(await current())
        }
        continuation.finish()
      }
      continuation.onTermination = { _ in task.cancel() }
    }
  }
}
