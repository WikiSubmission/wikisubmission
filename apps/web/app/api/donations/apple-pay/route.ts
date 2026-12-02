import { callerKey } from "@ws/db";
import { applePayContribution, chargeApplePay } from "../../../../lib/donations/apple-pay";
import { readJson } from "../../../../lib/json-body";
import { HourlyLimit } from "../../../../lib/notifications/guest";

export const dynamic = "force-dynamic";

/** An Apple Pay token and a few fields: well under this. */
const MAX_BODY_BYTES = 32_768;

/** A donor gives a few times an hour at most; past that is someone trying cards. */
const limit = new HourlyLimit(10);

/**
 * A contribution made with Apple Pay in the app (`ApplePayContribution`): charged through Stripe and receipted to
 * the donor's email. Answers `{ charged: true }`; 400 for what is not a contribution, 402 for a card that
 * would not pay, 429 past the caller's hour, 503 when Stripe did not answer or the site takes no
 * contributions here (no Stripe key), each with `{ error }`. Never 502: Cloudflare answers an
 * origin's 502 with its own page, and the app would show no reason.
 */
export async function POST(request: Request): Promise<Response> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key)
    return Response.json(
      { error: "Contributions are not taken in the app just now." },
      { status: 503 },
    );
  if (!limit.take(callerKey(request.headers)))
    return Response.json(
      { error: "Too many contributions at once. Try again later." },
      { status: 429 },
    );
  const read = await readJson(request, MAX_BODY_BYTES);
  if ("error" in read) return Response.json({ error: read.error }, { status: read.status });
  const contribution = applePayContribution(read.value);
  if ("error" in contribution) return Response.json({ error: contribution.error }, { status: 400 });
  const done = await chargeApplePay(contribution, key);
  if (!done.charged) return Response.json({ error: done.error }, { status: done.status });
  return Response.json({ charged: true }, { headers: { "cache-control": "no-store" } });
}
