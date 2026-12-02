// Makes a VAPID key pair for Web Push: the public key for the web app and the notify worker, the
// private key for the worker alone. Prints them once; nothing is written. Run it again only to
// replace the pair, which unsubscribes every browser (each turns notifications on again).
import { webcrypto } from "node:crypto";

const { subtle } = webcrypto;
const b64url = (bytes) => Buffer.from(bytes).toString("base64url");
const pair = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
const publicKey = b64url(new Uint8Array(await subtle.exportKey("raw", pair.publicKey)));
const { d } = await subtle.exportKey("jwk", pair.privateKey);
console.log(`WEB_PUSH_PUBLIC_KEY=${publicKey}`);
console.log(`NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY=${publicKey}`);
console.log(`WEB_PUSH_PRIVATE_KEY=${d}`);
