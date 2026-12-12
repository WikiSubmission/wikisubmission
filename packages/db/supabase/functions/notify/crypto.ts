// The small pieces of cryptography the senders share, on WebCrypto alone: an ES256 JSON Web
// Token (APNs' provider token and Web Push's VAPID), an RS256 one (Google's service account, for
// FCM), and HMAC for the key derivation.

import { type Bytes, base64url, fromBase64url, utf8 } from "../_shared/hash.ts";

export function concat(...parts: Bytes[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export async function hmac(key: Bytes, data: Bytes): Promise<Bytes> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}

/** A signed ES256 token: the header and claims given, signed by the key. */
export async function es256(
  header: Record<string, unknown>,
  claims: Record<string, unknown>,
  key: CryptoKey,
): Promise<string> {
  const head = base64url(utf8(JSON.stringify({ alg: "ES256", ...header })));
  const body = base64url(utf8(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    utf8(`${head}.${body}`),
  );
  return `${head}.${body}.${base64url(new Uint8Array(signature))}`;
}

/** A P-256 signing key from its raw public point (65 bytes) and private scalar (32), base64url. */
export function signingKey(publicKey: string, privateKey: string): Promise<CryptoKey> {
  const point = fromBase64url(publicKey);
  return crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: base64url(point.slice(1, 33)),
      y: base64url(point.slice(33, 65)),
      d: privateKey,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
}

/** A P-256 signing key from a PEM PKCS#8 file, as Apple issues an APNs key (.p8). */
export function pemKey(pem: string): Promise<CryptoKey> {
  const body = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, [
    "sign",
  ]);
}

/** A signed RS256 token: the claims given, signed by the key. */
export async function rs256(claims: Record<string, unknown>, key: CryptoKey): Promise<string> {
  const head = base64url(utf8(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const body = base64url(utf8(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, utf8(`${head}.${body}`));
  return `${head}.${body}.${base64url(new Uint8Array(signature))}`;
}

/** An RSA signing key from a PEM PKCS#8 file, as Google issues a service account's. */
export function rsaPemKey(pem: string): Promise<CryptoKey> {
  const body = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}
