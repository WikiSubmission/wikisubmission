/**
 * A contribution made with Apple Pay in the app, charged here through Stripe (docs/Features/donate.md).
 * The app sends the payment Apple returned, its encrypted token and what the donor shared, and
 * this turns the token into a Stripe card token and charges it as one payment, which Stripe
 * receipts to the donor's email. Nothing about the donor is kept here; Stripe holds the contribution.
 */

/** The least and the most one contribution may be, in cents: a dollar, and ten thousand. */
export const CONTRIBUTION_MIN = 100;
export const CONTRIBUTION_MAX = 1_000_000;

export interface ApplePayContribution {
  /** The contribution in cents, US dollars. */
  amount: number;
  /** Apple Pay's payment data, the JSON PKPaymentToken.paymentData holds, as a string. */
  token: string;
  /** The card's network, "Visa", and its name as Wallet shows it, "Visa 1234". */
  network: string;
  instrument: string;
  /** Apple Pay's transaction identifier, which also keeps a retried contribution from being charged twice. */
  transaction: string;
  /** Where Stripe sends the receipt, from the donor's Apple Pay contact. */
  email: string | null;
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,63}$/;

/** A contribution from the app's request body, or why it is not one. */
export function applePayContribution(body: unknown): ApplePayContribution | { error: string } {
  if (!body || typeof body !== "object") return { error: "Not a contribution." };
  const b = body as Record<string, unknown>;
  const amount = b.amount;
  if (
    typeof amount !== "number" ||
    !Number.isInteger(amount) ||
    amount < CONTRIBUTION_MIN ||
    amount > CONTRIBUTION_MAX
  )
    return { error: "A contribution is from $1 to $10,000." };
  if (typeof b.token !== "string" || !b.token.trim().startsWith("{") || b.token.length > 16_384)
    return { error: "Not an Apple Pay payment." };
  if (typeof b.transaction !== "string" || !/^[A-Za-z0-9]{8,128}$/.test(b.transaction))
    return { error: "Not an Apple Pay payment." };
  const network = typeof b.network === "string" ? b.network.slice(0, 40) : "";
  const instrument = typeof b.instrument === "string" ? b.instrument.slice(0, 80) : "";
  const email =
    typeof b.email === "string" && EMAIL.test(b.email.trim()) ? b.email.trim().slice(0, 254) : null;
  return { amount, token: b.token, network, instrument, transaction: b.transaction, email };
}

export type Charged = { charged: true } | { charged: false; error: string; status: 402 | 503 };

const STRIPE = "https://api.stripe.com/v1";

/** A payment Stripe refused outright, with nothing charged. */
const APPLE_PAY_REFUSED = "Apple Pay could not be used for this contribution.";

async function stripe(
  key: string,
  path: string,
  fields: Record<string, string>,
  idempotency: string,
  signal: AbortSignal,
): Promise<
  { ok: true; body: Record<string, unknown> } | { ok: false; status: number; message: string }
> {
  const response = await fetch(`${STRIPE}/${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/x-www-form-urlencoded",
      "idempotency-key": idempotency,
    },
    body: new URLSearchParams(fields),
    signal,
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (response.ok) return { ok: true, body };
  const error = body.error as { message?: string } | undefined;
  return {
    ok: false,
    status: response.status,
    message: error?.message ?? `Stripe ${response.status}`,
  };
}

/**
 * Charges the contribution: Apple Pay's token made into a Stripe card token, then one payment confirmed
 * with it, receipted to the donor's email. A card declined, or a request Stripe refused outright
 * (400, nothing charged), is the donor's to know (402); Stripe
 * not answering, or refusing our key, is ours (503, since Cloudflare puts its own page in place of
 * an origin's 502 and the app would lose the reason). Both calls carry the Apple Pay transaction
 * as their idempotency key, so a retried request charges once.
 */
export async function chargeApplePay(
  contribution: ApplePayContribution,
  key: string,
): Promise<Charged> {
  const signal = AbortSignal.timeout(25_000);
  try {
    const token = await stripe(
      key,
      "tokens",
      {
        pk_token: contribution.token,
        pk_token_payment_network: contribution.network,
        pk_token_instrument_name: contribution.instrument,
        pk_token_transaction_id: contribution.transaction,
      },
      `apple-pay-token-${contribution.transaction}`,
      signal,
    );
    if (!token.ok) {
      console.error("donation token:", token.status, token.message);
      return token.status === 402 || token.status === 400
        ? { charged: false, error: APPLE_PAY_REFUSED, status: 402 }
        : { charged: false, error: "The contribution could not be made just now.", status: 503 };
    }
    const intent = await stripe(
      key,
      "payment_intents",
      {
        amount: String(contribution.amount),
        currency: "usd",
        confirm: "true",
        error_on_requires_action: "true",
        // Named, since a payment that names none takes the methods the Dashboard turns on, which
        // Stripe will not confirm with `error_on_requires_action`: every Apple Pay contribution
        // was refused with a 400 until this was set. An Apple Pay token is a card.
        "payment_method_types[]": "card",
        "payment_method_data[type]": "card",
        "payment_method_data[card][token]": String(token.body.id),
        description: "Donation to WikiSubmission",
        "metadata[source]": "ios-app",
        "metadata[apple_pay_transaction]": contribution.transaction,
        ...(contribution.email ? { receipt_email: contribution.email } : {}),
      },
      `apple-pay-intent-${contribution.transaction}`,
      signal,
    );
    if (!intent.ok) {
      console.error("donation charge:", intent.status, intent.message);
      // A decline is the card's, told in Stripe's words. A 400 is a request Stripe refused
      // outright, so nothing was charged: definite, as the token's own 400 is, and not left
      // for the app to keep asking after.
      if (intent.status === 402) return { charged: false, error: intent.message, status: 402 };
      if (intent.status === 400) return { charged: false, error: APPLE_PAY_REFUSED, status: 402 };
      return { charged: false, error: "The contribution could not be made just now.", status: 503 };
    }
    return intent.body.status === "succeeded"
      ? { charged: true }
      : {
          charged: false,
          error: "The contribution has not been confirmed. Please check again.",
          status: 503,
        };
  } catch (error) {
    console.error("donation:", error instanceof Error ? error.message : error);
    return { charged: false, error: "The contribution could not be made just now.", status: 503 };
  }
}
