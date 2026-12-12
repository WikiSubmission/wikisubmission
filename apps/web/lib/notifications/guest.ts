import { DEVICE_KINDS, type DeviceKind, isWebPushEndpoint } from "@ws/db/contract";

/**
 * A guest's device, registered by the site on the guest's behalf (lib/notifications/register.ts):
 * what the browser's action and the app's POST /api/notifications/devices send, by the database's
 * names without their `p_` (`device` is the id the device was given), and the limit each caller
 * is held to. The database holds every value to its own checks as well.
 */
export interface GuestDevice {
  kind: DeviceKind;
  address: string;
  label: string;
  keys?: { p256dh: string; auth: string };
  environment?: "production" | "sandbox";
  appVersion?: string;
  locale?: string;
  hour12: boolean;
  id?: string;
  secret?: string;
}

/** Registrations a caller may make in an hour. A phone or a browser makes a few: at launch, on a
 * new token, on signing out. The database's cap on new guest devices across everyone stays. */
export const GUEST_REGISTRATIONS_PER_HOUR = 30;

const DEFAULT_LABEL: Record<DeviceKind, string> = {
  apns: "iPhone",
  fcm: "Android",
  web: "Browser",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (value: unknown, most: number) =>
  typeof value === "string" && value.length > 0 && value.length <= most ? value : undefined;

/** A guest's device from what was sent, or why not. */
export function guestDevice(input: unknown): GuestDevice | { error: string } {
  const body = (typeof input === "object" && input !== null ? input : {}) as Record<
    string,
    unknown
  >;
  const kind = DEVICE_KINDS.find((k) => k === body.kind);
  const address = text(body.address, 2000);
  if (!kind || !address) return { error: "A device's kind and address." };
  const device: GuestDevice = {
    kind,
    address,
    label: text(body.label, 200)?.trim().slice(0, 60) || DEFAULT_LABEL[kind],
    hour12: typeof body.hour12 === "boolean" ? body.hour12 : true,
  };
  if (kind === "web") {
    const keys = body.keys as { p256dh?: unknown; auth?: unknown } | null | undefined;
    const p256dh = text(keys?.p256dh, 200);
    const auth = text(keys?.auth, 200);
    if (!isWebPushEndpoint(address) || !p256dh || !auth)
      return { error: "This browser's push service is not one we send to." };
    device.keys = { p256dh, auth };
  } else if (kind === "apns") {
    if (body.environment !== "production" && body.environment !== "sandbox")
      return { error: "An app's environment, production or sandbox." };
    device.environment = body.environment;
  }
  const appVersion = text(body.app_version, 40);
  if (appVersion) device.appVersion = appVersion;
  const locale = text(body.locale, 35);
  if (locale) device.locale = locale;
  if (typeof body.device === "string" && UUID.test(body.device)) device.id = body.device;
  const secret = text(body.secret, 200);
  if (secret) device.secret = secret;
  return device;
}

/**
 * How many times each caller may act in a sliding hour, kept in this process, in bounded memory
 * and bounded work a request: callers with nothing in the hour are swept at most once a minute,
 * and past `capacity` callers the least lately active go first, so a flood of new callers never
 * grows the map or makes each request scan it.
 */
export class HourlyLimit {
  private callers = new Map<string, number[]>();
  private most: number;
  private capacity: number;
  private swept = 0;
  constructor(most: number, capacity = 10_000) {
    this.most = most;
    this.capacity = capacity;
  }

  /** How many callers are held now, for the tests. */
  get size() {
    return this.callers.size;
  }

  take(caller: string, now = Date.now()): boolean {
    const recent = (this.callers.get(caller) ?? []).filter((at) => now - at < HOUR_MS);
    const allowed = recent.length < this.most;
    if (allowed) recent.push(now);
    // Taken out and put back, so the map's order is the callers' latest activity, oldest first.
    this.callers.delete(caller);
    this.callers.set(caller, recent);
    if (now - this.swept >= SWEEP_MS) {
      this.swept = now;
      for (const [key, times] of this.callers)
        if (!times.some((at) => now - at < HOUR_MS)) this.callers.delete(key);
    }
    for (const key of this.callers.keys()) {
      if (this.callers.size <= this.capacity) break;
      this.callers.delete(key);
    }
    return allowed;
  }
}

const HOUR_MS = 3_600_000;
const SWEEP_MS = 60_000;
