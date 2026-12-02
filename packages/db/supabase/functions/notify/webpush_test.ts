import { assertEquals } from "@std/assert";
import { base64url, fromBase64url, utf8 } from "../_shared/hash.ts";
import { encrypt, topicOf, webPushSender } from "./webpush.ts";

// RFC 8291, section 5: the example's keys, salt and message.
const AS_PRIVATE = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
const AS_PUBLIC =
  "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
const UA_PUBLIC =
  "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
const AUTH = "BTBZMqHH6r4Tts7J_aSIgg";
const SALT = "DGv6ra1nlYgDCS1FRnbzlw";
const MESSAGE =
  "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN";

async function rfcKeys(): Promise<CryptoKeyPair> {
  const point = fromBase64url(AS_PUBLIC);
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: base64url(point.slice(1, 33)),
    y: base64url(point.slice(33, 65)),
  };
  const algorithm = { name: "ECDH", namedCurve: "P-256" };
  return {
    privateKey: await crypto.subtle.importKey("jwk", { ...jwk, d: AS_PRIVATE }, algorithm, true, [
      "deriveBits",
    ]),
    publicKey: await crypto.subtle.importKey("jwk", jwk, algorithm, true, []),
  };
}

Deno.test("a payload is sealed exactly as RFC 8291's example", async () => {
  const sealed = await encrypt(
    utf8("When I grow up, I want to be a watermelon"),
    { p256dh: UA_PUBLIC, auth: AUTH },
    { keys: await rfcKeys(), salt: fromBase64url(SALT) },
  );
  assertEquals(base64url(sealed), MESSAGE);
});

Deno.test("a send says what the push service's answer means", async () => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
  ])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const vapid = { publicKey: base64url(raw), privateKey: jwk.d as string, subject: "mailto:a@b.c" };
  const target = {
    kind: "web" as const,
    address: "https://fcm.googleapis.com/fcm/send/abc",
    keys: { p256dh: UA_PUBLIC, auth: AUTH },
    environment: null,
  };
  const payload = {
    stream: "prayer.noon",
    key: "prayer.noon:2026-10-12",
    title: "t",
    body: "b",
    path: null,
  };
  const seen: Request[] = [];
  const answering =
    (status: number): typeof fetch =>
    (input, init) => {
      seen.push(new Request(input, init));
      return Promise.resolve(new Response(null, { status }));
    };
  const outcome = (status: number) =>
    webPushSender(vapid, answering(status)).send(target, payload, { ttl: 600, urgent: true });
  assertEquals((await outcome(201)).kind, "sent");
  assertEquals((await outcome(410)).kind, "invalid");
  assertEquals((await outcome(404)).kind, "invalid");
  assertEquals((await outcome(429)).kind, "retry");
  assertEquals((await outcome(503)).kind, "retry");
  assertEquals((await outcome(403)).kind, "config");
  assertEquals((await outcome(400)).kind, "failed");
  const request = seen[0];
  assertEquals(request?.headers.get("content-encoding"), "aes128gcm");
  assertEquals(request?.headers.get("urgency"), "high");
  assertEquals(request?.headers.get("ttl"), "600");
  assertEquals(request?.headers.get("authorization")?.startsWith("vapid t="), true);
});

Deno.test("a topic is the key's hash, so keys alike at the start never replace each other", async () => {
  const a = await topicOf("fasting.begin:2026-02-18");
  const b = await topicOf("fasting.begin:2026-02-19");
  assertEquals(a.length, 32);
  assertEquals(/^[A-Za-z0-9_-]+$/.test(a), true);
  assertEquals(a === b, false);
  assertEquals(await topicOf("fasting.begin:2026-02-18"), a);
});
