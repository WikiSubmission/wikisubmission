// Hashing and encoding the services share, on WebCrypto alone.

/** Bytes on a plain ArrayBuffer, as WebCrypto and fetch take them. */
export type Bytes = Uint8Array<ArrayBuffer>;

export const utf8 = (text: string): Bytes => new TextEncoder().encode(text);

/** Bytes as lowercase hex. */
export const hex = (bytes: ArrayBuffer | Uint8Array): string =>
  Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");

/** A hex SHA-256 of a text or of bytes. */
export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes = typeof input === "string" ? utf8(input) : new Uint8Array(input);
  return hex(await crypto.subtle.digest("SHA-256", bytes));
}

/** Bytes as unpadded base64url. */
export const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

/** Unpadded (or padded) base64url back to bytes. */
export function fromBase64url(text: string): Bytes {
  const plain = text.replaceAll("-", "+").replaceAll("_", "/");
  const padded = plain + "=".repeat((4 - (plain.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}
