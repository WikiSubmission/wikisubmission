// One interface for every platform, so a new one (Android's FCM, email) is a module and a kind, not
// a change to the worker. A sender says how a send went in the worker's words; the worker decides
// what that does to the delivery and the device.
import type { DeviceKind, NotificationPayload } from "../_shared/contract/index.ts";

/** A device as a sender needs it. */
export interface Target {
  kind: DeviceKind;
  address: string;
  keys: { p256dh: string; auth: string } | null;
  environment: "production" | "sandbox" | null;
}

export interface SendOptions {
  /** Seconds the push service may hold it before it is no use. */
  ttl: number;
  /** Interrupts a focus mode. */
  urgent: boolean;
}

/**
 * - `sent`: delivered to the push service.
 * - `retry`: the service is busy or down; try again inside the window.
 * - `invalid`: the device is gone (uninstalled, unsubscribed, a dead token); disable it.
 * - `config`: our side is wrong (a key, a topic); stop and say so, and never blame the device.
 * - `failed`: this one notification was refused; do not retry it.
 */
export type Outcome =
  | { kind: "sent" }
  | { kind: "retry"; reason: string; after?: number }
  | { kind: "invalid"; reason: string }
  | { kind: "config"; reason: string }
  | { kind: "failed"; reason: string };

export interface Sender {
  send(target: Target, payload: NotificationPayload, options: SendOptions): Promise<Outcome>;
}

/** Seconds a Retry-After header asks for, when it asks. */
export function retryAfter(response: Response): number | undefined {
  const value = response.headers.get("retry-after");
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return seconds;
  const at = Date.parse(value);
  return Number.isFinite(at) ? Math.max(0, (at - Date.now()) / 1000) : undefined;
}
