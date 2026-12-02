// Apple's push service for the iOS app: an HTTP/2 POST per device, signed with a provider token
// (ES256 over our team and key id, from the .p8 key Apple issues), kept for 40 minutes since Apple
// refuses one older than an hour or renewed more than once in twenty. The environment is the one
// the app's build reported; the worker never tries the other.
import { type NotificationPayload, streamByKey } from "../_shared/contract/index.ts";
import { es256, pemKey } from "./crypto.ts";
import { type Outcome, retryAfter, type Sender, type Target } from "./send.ts";

export interface ApnsKey {
  teamId: string;
  keyId: string;
  /** The .p8 file's text. */
  privateKey: string;
  /** The app's bundle id, which is the push topic. */
  bundleId: string;
}

const HOST = {
  production: "https://api.push.apple.com",
  sandbox: "https://api.sandbox.push.apple.com",
} as const;

/** Reasons Apple gives for a device that is no longer there. */
const GONE = new Set(["BadDeviceToken", "Unregistered"]);
/**
 * Reasons that are ours to fix, never the device's. DeviceTokenNotForTopic is one: it means the
 * topic (APNS_BUNDLE_ID) is wrong, and treating it as a gone device would wipe every iPhone.
 */
const OURS = new Set([
  "DeviceTokenNotForTopic",
  "TopicDisallowed",
  "BadTopic",
  "InvalidProviderToken",
  "ExpiredProviderToken",
  "MissingProviderToken",
  "BadCertificate",
  "BadCertificateEnvironment",
  "Forbidden",
]);

/**
 * The body Apple shows: the words, the person's sound (a file the app bundles) or the system's,
 * the stream as the thread, the path for the app to open, and an announcement's call to action,
 * the words of the button the app's sheet shows for it.
 */
export function apnsBody(payload: NotificationPayload, urgent: boolean) {
  return {
    aps: {
      alert: { title: payload.title, body: payload.body },
      sound: payload.sound ? `${payload.sound}.caf` : "default",
      "thread-id": streamByKey(payload.stream)?.group ?? payload.stream,
      "interruption-level": urgent ? "time-sensitive" : "active",
    },
    path: payload.path,
    stream: payload.stream,
    ...(payload.action ? { action: payload.action } : {}),
    test: payload.test ?? false,
  };
}

export function apnsSender(key: ApnsKey, fetcher: typeof fetch = fetch): Sender {
  const signing = pemKey(key.privateKey);
  // The signing is held, not its result: sends that start together share one token, since Apple
  // refuses a connection whose token changes more than once in twenty minutes.
  let held: { token: Promise<string>; until: number } | null = null;
  const token = () => {
    if (held && held.until > Date.now()) return held.token;
    const signed = signing.then((signer) =>
      es256({ kid: key.keyId }, { iss: key.teamId, iat: Math.floor(Date.now() / 1000) }, signer),
    );
    const mine = { token: signed, until: Date.now() + 40 * 60_000 };
    held = mine;
    // A signing that failed is not kept for the forty minutes.
    signed.catch(() => {
      if (held === mine) held = null;
    });
    return signed;
  };
  return {
    async send(target: Target, payload: NotificationPayload, options): Promise<Outcome> {
      if (target.kind !== "apns" || !target.environment)
        return { kind: "failed", reason: "not an iPhone" };
      const response = await fetcher(`${HOST[target.environment]}/3/device/${target.address}`, {
        method: "POST",
        headers: {
          authorization: `bearer ${await token()}`,
          "apns-topic": key.bundleId,
          "apns-push-type": "alert",
          // Every push here is an alert someone is waiting on, so Apple sends it at once (10).
          // Five lets a locked, idle phone hold it until it wakes, which kept a decider's news
          // until they opened the app. Urgency speaks through the interruption level instead.
          "apns-priority": "10",
          "apns-expiration": String(Math.floor(Date.now() / 1000 + options.ttl)),
          "apns-collapse-id": payload.key.slice(0, 64),
          "content-type": "application/json",
        },
        body: JSON.stringify(apnsBody(payload, options.urgent)),
        signal: AbortSignal.timeout(15_000),
      }).catch((error) => error as Error);
      if (response instanceof Error) return { kind: "retry", reason: response.message };
      if (response.status === 200) {
        await response.body?.cancel();
        return { kind: "sent" };
      }
      const reason =
        ((await response.json().catch(() => ({}))) as { reason?: string }).reason ??
        `apns ${response.status}`;
      if (response.status === 410 || GONE.has(reason)) return { kind: "invalid", reason };
      if (OURS.has(reason)) return { kind: "config", reason };
      if (response.status === 429 || response.status >= 500)
        return { kind: "retry", reason, after: retryAfter(response) };
      return { kind: "failed", reason };
    },
  };
}
