import { assertEquals } from "@std/assert";
import { apnsBody, apnsSender } from "./apns.ts";

async function p8(): Promise<string> {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
  ])) as CryptoKeyPair;
  const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  return `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----`;
}

const payload = {
  stream: "prayer.noon",
  key: "prayer.noon:2026-10-12",
  title: "Noon prayer",
  body: "At 12:11 PM.",
  path: "/practices/prayer-times",
};
const target = {
  kind: "apns" as const,
  address: "abc123",
  keys: null,
  environment: "sandbox" as const,
};

Deno.test("a prayer is time-sensitive, threaded by its group, and carries its path", () => {
  const body = apnsBody(payload, true);
  assertEquals(body.aps["interruption-level"], "time-sensitive");
  assertEquals(body.aps["thread-id"], "prayer");
  assertEquals(body.path, "/practices/prayer-times");
  assertEquals(apnsBody(payload, false).aps["interruption-level"], "active");
});

Deno.test("an announcement carries its button's words for the app's sheet; a prayer none", () => {
  const announced = apnsBody(
    { ...payload, stream: "announcements", path: "/apps", action: "Get the app" },
    false,
  );
  assertEquals(announced.action, "Get the app");
  assertEquals("action" in apnsBody(payload, false), false);
});

Deno.test("the person's sound is the file the app bundles; without one, the system's", () => {
  assertEquals(apnsBody(payload, false).aps.sound, "default");
  assertEquals(
    apnsBody({ ...payload, sound: "oud-reminder" }, false).aps.sound,
    "oud-reminder.caf",
  );
});

Deno.test("Apple's answer is read: a gone device, our own mistake, a busy service", async () => {
  const key = {
    teamId: "TEAM",
    keyId: "KEY",
    privateKey: await p8(),
    bundleId: "org.wikisubmission.app",
  };
  const seen: Request[] = [];
  const answer =
    (status: number, reason?: string): typeof fetch =>
    (input, init) => {
      seen.push(new Request(input, init));
      return Promise.resolve(new Response(reason ? JSON.stringify({ reason }) : null, { status }));
    };
  const send = (status: number, reason?: string) =>
    apnsSender(key, answer(status, reason)).send(target, payload, { ttl: 600, urgent: true });
  assertEquals((await send(200)).kind, "sent");
  assertEquals((await send(410, "Unregistered")).kind, "invalid");
  assertEquals((await send(400, "BadDeviceToken")).kind, "invalid");
  assertEquals((await send(400, "TopicDisallowed")).kind, "config");
  // A wrong bundle id says the token is not for the topic: ours to fix, never a gone device.
  assertEquals((await send(400, "DeviceTokenNotForTopic")).kind, "config");
  assertEquals((await send(403, "InvalidProviderToken")).kind, "config");
  assertEquals((await send(429, "TooManyRequests")).kind, "retry");
  assertEquals((await send(400, "PayloadTooLarge")).kind, "failed");
  const request = seen[0];
  assertEquals(request?.url, "https://api.sandbox.push.apple.com/3/device/abc123");
  assertEquals(request?.headers.get("apns-topic"), "org.wikisubmission.app");
  assertEquals(request?.headers.get("apns-priority"), "10");
  assertEquals(request?.headers.get("apns-collapse-id"), "prayer.noon:2026-10-12");
  assertEquals(request?.headers.get("authorization")?.startsWith("bearer "), true);
  // A push that is not urgent (a decider's news) still goes at once, never held for the phone to wake.
  await apnsSender(key, answer(200)).send(target, payload, { ttl: 600, urgent: false });
  assertEquals(seen.at(-1)?.headers.get("apns-priority"), "10");
});
