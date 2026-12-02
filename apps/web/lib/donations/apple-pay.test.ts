import assert from "node:assert/strict";
import { test } from "node:test";
import { type ApplePayContribution, applePayContribution, chargeApplePay } from "./apple-pay.ts";

const token = JSON.stringify({ data: "abc", signature: "def", header: {}, version: "EC_v1" });

test("a contribution is from a dollar to ten thousand, in whole cents", () => {
  const ok = applePayContribution({
    amount: 2500,
    token,
    network: "Visa",
    instrument: "Visa 1234",
    transaction: "ABCDEF0123456789",
    email: " giver@example.org ",
  });
  assert.ok(!("error" in ok));
  if (!("error" in ok)) assert.equal(ok.email, "giver@example.org");
  for (const amount of [99, 1_000_001, 25.5, "2500"])
    assert.ok("error" in applePayContribution({ amount, token, transaction: "ABCDEF0123456789" }));
});

test("a payment that is not Apple Pay's is refused, and a malformed email is left out", () => {
  assert.ok(
    "error" in
      applePayContribution({ amount: 500, token: "nope", transaction: "ABCDEF0123456789" }),
  );
  assert.ok("error" in applePayContribution({ amount: 500, token, transaction: "x" }));
  const contribution = applePayContribution({
    amount: 500,
    token,
    transaction: "ABCDEF0123456789",
    email: "not an email",
  });
  assert.ok(!("error" in contribution) && contribution.email === null);
});

/** Stripe's answers in order, one a call, with fetch put back after; what was sent, in `sent`. */
async function withStripe<T>(
  answers: Array<[number, unknown]>,
  run: () => Promise<T>,
  sent: Array<{ url: string; body: URLSearchParams }> = [],
) {
  const real = globalThis.fetch;
  const queue = [...answers];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    sent.push({ url: String(url), body: new URLSearchParams(String(init?.body ?? "")) });
    const [status, body] = queue.shift() ?? [500, {}];
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  try {
    return await run();
  } finally {
    globalThis.fetch = real;
  }
}

const paid: ApplePayContribution = {
  amount: 500,
  token,
  network: "Visa",
  instrument: "Visa 1234",
  transaction: "ABCDEF0123456789",
  email: null,
};

test("a payment Stripe refuses outright is definite, a server error is not", async () => {
  const refused = await withStripe(
    [
      [200, { id: "tok_1" }],
      [400, { error: { message: "Invalid request" } }],
    ],
    () => chargeApplePay(paid, "sk_test"),
  );
  assert.deepEqual(refused, {
    charged: false,
    error: "Apple Pay could not be used for this contribution.",
    status: 402,
  });
  const declined = await withStripe(
    [
      [200, { id: "tok_1" }],
      [402, { error: { message: "Your card was declined." } }],
    ],
    () => chargeApplePay(paid, "sk_test"),
  );
  assert.deepEqual(declined, { charged: false, error: "Your card was declined.", status: 402 });
  const down = await withStripe(
    [
      [200, { id: "tok_1" }],
      [500, {}],
    ],
    () => chargeApplePay(paid, "sk_test"),
  );
  assert.equal(!down.charged && down.status, 503);
});

test("the payment names card as its method, so Stripe takes error_on_requires_action", async () => {
  const sent: Array<{ url: string; body: URLSearchParams }> = [];
  const charged = await withStripe(
    [
      [200, { id: "tok_1" }],
      [200, { status: "succeeded" }],
    ],
    () => chargeApplePay(paid, "sk_test"),
    sent,
  );
  assert.deepEqual(charged, { charged: true });
  const intent = sent.find((s) => s.url.endsWith("/payment_intents"));
  assert.ok(intent);
  assert.deepEqual(intent.body.getAll("payment_method_types[]"), ["card"]);
  assert.equal(intent.body.get("error_on_requires_action"), "true");
});
