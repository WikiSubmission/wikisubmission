// Firebase Cloud Messaging for the Android app: the HTTP v1 API, a POST per device, authorized by
// an OAuth access token the service account's key signs for. The token lasts an hour; it is kept
// for fifty minutes and dropped early when Google refuses it.
//
// Every message is data alone, so the app draws the notification itself: on the channel of its
// stream's group, with the path a tap opens and an announcement's button. A data message at high
// priority reaches a phone that sleeps, which is what a reminder someone waits on needs.
import { type NotificationPayload, streamByKey } from "../_shared/contract/index.ts";
import { rs256, rsaPemKey } from "./crypto.ts";
import { type Outcome, retryAfter, type Sender, type Target } from "./send.ts";

export interface FcmKey {
  /** The Firebase project's id, which names the endpoint. */
  projectId: string;
  /** The service account's address (`client_email` in its JSON key). */
  clientEmail: string;
  /** The service account's PEM key (`private_key` in its JSON key). */
  privateKey: string;
}

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";

/** The token names no app of ours any more: uninstalled, or its data cleared. */
const GONE = new Set(["UNREGISTERED"]);
/**
 * Ours to fix, never the device's. SENDER_ID_MISMATCH is one: it means the project (FCM_PROJECT_ID)
 * is not the app's, and read as a gone device it would let go of every Android phone in one pass.
 */
const OURS = new Set(["SENDER_ID_MISMATCH", "THIRD_PARTY_AUTH_ERROR", "PERMISSION_DENIED"]);

/**
 * The data the app reads, every value a string as FCM requires: the words, the key (so a second
 * send of one replaces the first on the phone), the channel (the stream's group), the path a tap
 * opens, the person's sound, and an announcement's button.
 */
export function fcmData(payload: NotificationPayload): Record<string, string> {
  return {
    key: payload.key,
    title: payload.title,
    body: payload.body,
    stream: payload.stream,
    group: streamByKey(payload.stream)?.group ?? payload.stream,
    path: payload.path ?? "",
    ...(payload.action ? { action: payload.action } : {}),
    ...(payload.sound ? { sound: payload.sound } : {}),
    test: payload.test ? "1" : "0",
  };
}

interface FcmError {
  error?: { status?: string; details?: { errorCode?: string }[] };
}

/** The most particular reason Google gives: the FCM error code, else the status. */
function reasonOf(answer: FcmError, status: number): string {
  const code = answer.error?.details?.find((d) => d.errorCode)?.errorCode;
  return code ?? answer.error?.status ?? `fcm ${status}`;
}

export function fcmSender(key: FcmKey, fetcher: typeof fetch = fetch): Sender {
  const signing = rsaPemKey(key.privateKey);
  // The request for a token is held, not its result, so sends that start together share one.
  let held: { token: Promise<string>; until: number } | null = null;
  const token = () => {
    if (held && held.until > Date.now()) return held.token;
    const asked = (async () => {
      const now = Math.floor(Date.now() / 1000);
      const assertion = await rs256(
        { iss: key.clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 },
        await signing,
      );
      const response = await fetcher(TOKEN_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
          assertion,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const answer = (await response.json().catch(() => ({}))) as {
        access_token?: string;
        error?: string;
      };
      if (!response.ok || !answer.access_token)
        throw new TokenRefused(answer.error ?? `token ${response.status}`, response.status);
      return answer.access_token;
    })();
    const mine = { token: asked, until: Date.now() + 50 * 60_000 };
    held = mine;
    // A request that failed is not kept for the fifty minutes.
    asked.catch(() => {
      if (held === mine) held = null;
    });
    return asked;
  };
  const drop = () => {
    held = null;
  };
  return {
    async send(target: Target, payload: NotificationPayload, options): Promise<Outcome> {
      if (target.kind !== "fcm") return { kind: "failed", reason: "not an Android phone" };
      let bearer: string;
      try {
        bearer = await token();
      } catch (error) {
        // A key Google refuses is ours to fix; a service that did not answer is tried again.
        if (error instanceof TokenRefused && error.status >= 400 && error.status < 500)
          return { kind: "config", reason: `fcm token: ${error.message}` };
        return { kind: "retry", reason: String(error) };
      }
      const response = await fetcher(
        `https://fcm.googleapis.com/v1/projects/${key.projectId}/messages:send`,
        {
          method: "POST",
          headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
          body: JSON.stringify({
            message: {
              token: target.address,
              data: fcmData(payload),
              android: {
                priority: "HIGH",
                ttl: `${Math.max(0, Math.floor(options.ttl))}s`,
                collapse_key: payload.key.slice(0, 64),
              },
            },
          }),
          signal: AbortSignal.timeout(15_000),
        },
      ).catch((error) => error as Error);
      if (response instanceof Error) return { kind: "retry", reason: response.message };
      if (response.status === 200) {
        await response.body?.cancel();
        return { kind: "sent" };
      }
      const reason = reasonOf(
        (await response.json().catch(() => ({}))) as FcmError,
        response.status,
      );
      if (GONE.has(reason)) return { kind: "invalid", reason };
      if (response.status === 401) {
        // The token went stale before its hour: the next send asks for a new one.
        drop();
        return { kind: "retry", reason };
      }
      if (OURS.has(reason) || response.status === 403) return { kind: "config", reason };
      if (response.status === 429 || response.status >= 500)
        return { kind: "retry", reason, after: retryAfter(response) };
      return { kind: "failed", reason };
    },
  };
}

class TokenRefused extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
