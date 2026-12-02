// Web Push to a browser's subscription: the payload encrypted to the browser's key (RFC 8291,
// aes128gcm), and the request signed with our VAPID key (RFC 8292), so only that browser can
// read it and the push service knows who sent it. WebCrypto alone; no library.
import type { NotificationPayload } from "../_shared/contract/index.ts";
import { type Bytes, base64url, fromBase64url, utf8 } from "../_shared/hash.ts";
import { concat, es256, hmac, signingKey } from "./crypto.ts";
import { type Outcome, retryAfter, type Sender, type Target } from "./send.ts";

const RECORD_SIZE = 4096;

/** HKDF's expand step for one block: HMAC(prk, info || 0x01), cut to `length`. */
async function expand(prk: Bytes, info: Bytes, length: number) {
  return (await hmac(prk, concat(info, new Uint8Array([1])))).slice(0, length);
}

/**
 * The body a push service carries: the salt, the record size and our ephemeral public key as the
 * header, then the payload sealed under a key both sides derive from the ECDH secret and the
 * browser's auth secret. `fixed` takes the ephemeral key and salt for the RFC's test vector.
 */
export async function encrypt(
  plaintext: Bytes,
  subscription: { p256dh: string; auth: string },
  fixed?: { keys: CryptoKeyPair; salt: Bytes },
): Promise<Bytes> {
  const uaPublic = fromBase64url(subscription.p256dh);
  const authSecret = fromBase64url(subscription.auth);
  const keys =
    fixed?.keys ??
    ((await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
      "deriveBits",
    ])) as CryptoKeyPair);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", keys.publicKey));
  const ua = await crypto.subtle.importKey(
    "raw",
    uaPublic,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: ua }, keys.privateKey, 256),
  );
  const prkKey = await hmac(authSecret, shared);
  const ikm = await expand(prkKey, concat(utf8("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = await expand(prk, utf8("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await expand(prk, utf8("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // One record, so the padding delimiter is 2, the last record's.
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      key,
      concat(plaintext, new Uint8Array([2])),
    ),
  );
  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, sealed);
}

export interface Vapid {
  publicKey: string;
  privateKey: string;
  /** Who to reach about our pushes: a mailto: or an https: address. */
  subject: string;
}

/** A sender for browsers, signing with the VAPID key; its token is kept for an hour per service. */
/** A delivery key as a Web Push topic: its SHA-256, base64url, cut to the 32 characters allowed. */
export async function topicOf(key: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(key)))).slice(0, 32);
}

export function webPushSender(vapid: Vapid, fetcher: typeof fetch = fetch): Sender {
  const signing = signingKey(vapid.publicKey, vapid.privateKey);
  const tokens = new Map<string, { token: string; until: number }>();
  const tokenFor = async (audience: string) => {
    const held = tokens.get(audience);
    if (held && held.until > Date.now()) return held.token;
    const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
    const token = await es256(
      { typ: "JWT" },
      { aud: audience, exp, sub: vapid.subject },
      await signing,
    );
    tokens.set(audience, { token, until: Date.now() + 3600_000 });
    return token;
  };
  return {
    async send(target: Target, payload: NotificationPayload, options): Promise<Outcome> {
      if (target.kind !== "web" || !target.keys) return { kind: "failed", reason: "not a browser" };
      const url = new URL(target.address);
      const body = await encrypt(utf8(JSON.stringify(payload)), target.keys);
      const response = await fetcher(url, {
        method: "POST",
        headers: {
          authorization: `vapid t=${await tokenFor(url.origin)}, k=${vapid.publicKey}`,
          "content-encoding": "aes128gcm",
          "content-type": "application/octet-stream",
          ttl: String(Math.max(0, Math.round(options.ttl))),
          urgency: options.urgent ? "high" : "normal",
          // A later push with the same topic replaces one still waiting. The key is hashed, since
          // a topic is at most 32 characters and two keys may share their first 24 bytes.
          topic: await topicOf(payload.key),
        },
        body,
        signal: AbortSignal.timeout(15_000),
      }).catch((error) => error as Error);
      if (response instanceof Error) return { kind: "retry", reason: response.message };
      await response.body?.cancel();
      const { status } = response;
      if (status >= 200 && status < 300) return { kind: "sent" };
      if (status === 404 || status === 410)
        return { kind: "invalid", reason: `web push ${status}` };
      if (status === 429 || status >= 500)
        return { kind: "retry", reason: `web push ${status}`, after: retryAfter(response) };
      if (status === 401 || status === 403) return { kind: "config", reason: `web push ${status}` };
      return { kind: "failed", reason: `web push ${status}` };
    },
  };
}
