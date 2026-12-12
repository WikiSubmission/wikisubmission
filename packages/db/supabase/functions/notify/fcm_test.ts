import { assertEquals } from "@std/assert";
import { fcmData, fcmSender } from "./fcm.ts";

async function pem(): Promise<string> {
  const pair = (await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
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
const target = { kind: "fcm" as const, address: "token-1", keys: null, environment: null };

Deno.test("a message is data alone: its words, its group as the channel, its path", () => {
  const data = fcmData(payload);
  assertEquals(data.group, "prayer");
  assertEquals(data.path, "/practices/prayer-times");
  assertEquals(data.test, "0");
  assertEquals("action" in data, false);
  assertEquals("sound" in data, false);
  const announced = fcmData({
    ...payload,
    stream: "announcements",
    action: "Get the app",
    sound: "oud-reminder",
  });
  assertEquals(announced.action, "Get the app");
  assertEquals(announced.sound, "oud-reminder");
  assertEquals(announced.group, "announcements");
});

Deno.test("Google's answer is read: a gone device, our own mistake, a busy service", async () => {
  const key = { projectId: "ws-test", clientEmail: "notify@ws-test.iam", privateKey: await pem() };
  const seen: Request[] = [];
  let tokens = 0;
  const answer =
    (status: number, code?: string, statusText?: string): typeof fetch =>
    (input, init) => {
      const request = new Request(input, init);
      if (request.url === "https://oauth2.googleapis.com/token") {
        tokens++;
        return Promise.resolve(
          new Response(JSON.stringify({ access_token: `t${tokens}`, expires_in: 3600 })),
        );
      }
      seen.push(request);
      const error = {
        error: {
          status: statusText,
          details: code ? [{ "@type": "FcmError", errorCode: code }] : [],
        },
      };
      return Promise.resolve(
        new Response(status === 200 ? "{}" : JSON.stringify(error), { status }),
      );
    };
  const send = (status: number, code?: string, text?: string) =>
    fcmSender(key, answer(status, code, text)).send(target, payload, { ttl: 600.7, urgent: true });
  assertEquals((await send(200)).kind, "sent");
  assertEquals((await send(404, "UNREGISTERED", "NOT_FOUND")).kind, "invalid");
  // A project not the app's says the sender does not match: ours to fix, never a gone device.
  assertEquals((await send(403, "SENDER_ID_MISMATCH", "PERMISSION_DENIED")).kind, "config");
  assertEquals((await send(401, "THIRD_PARTY_AUTH_ERROR", "UNAUTHENTICATED")).kind, "retry");
  assertEquals((await send(429, "QUOTA_EXCEEDED", "RESOURCE_EXHAUSTED")).kind, "retry");
  assertEquals((await send(503, "UNAVAILABLE", "UNAVAILABLE")).kind, "retry");
  assertEquals((await send(400, "INVALID_ARGUMENT", "INVALID_ARGUMENT")).kind, "failed");
  const request = seen[0];
  assertEquals(request?.url, "https://fcm.googleapis.com/v1/projects/ws-test/messages:send");
  assertEquals(request?.headers.get("authorization"), "Bearer t1");
  const body = (await request?.json()) as {
    message: { token: string; data: Record<string, string>; android: Record<string, string> };
  };
  assertEquals(body.message.token, "token-1");
  assertEquals(body.message.android, {
    priority: "HIGH",
    ttl: "600s",
    collapse_key: "prayer.noon:2026-10-12",
  });
  assertEquals(body.message.data.title, "Noon prayer");
});

Deno.test("one token serves many sends, and a refused one is asked for again", async () => {
  const key = { projectId: "ws-test", clientEmail: "notify@ws-test.iam", privateKey: await pem() };
  let tokens = 0;
  let refuse = true;
  const fetcher: typeof fetch = (input, init) => {
    const request = new Request(input, init);
    if (request.url.endsWith("/token")) {
      tokens++;
      return Promise.resolve(new Response(JSON.stringify({ access_token: `t${tokens}` })));
    }
    const stale = refuse && request.headers.get("authorization") === "Bearer t1";
    return Promise.resolve(new Response("{}", { status: stale ? 401 : 200 }));
  };
  const sender = fcmSender(key, fetcher);
  const options = { ttl: 60, urgent: false };
  assertEquals((await sender.send(target, payload, options)).kind, "retry");
  refuse = false;
  assertEquals((await sender.send(target, payload, options)).kind, "sent");
  assertEquals((await sender.send(target, payload, options)).kind, "sent");
  assertEquals(tokens, 2);
});

Deno.test("a key Google refuses is ours to fix", async () => {
  const key = { projectId: "ws-test", clientEmail: "notify@ws-test.iam", privateKey: await pem() };
  const fetcher: typeof fetch = () =>
    Promise.resolve(new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }));
  const outcome = await fcmSender(key, fetcher).send(target, payload, { ttl: 60, urgent: false });
  assertEquals(outcome, { kind: "config", reason: "fcm token: invalid_grant" });
});
