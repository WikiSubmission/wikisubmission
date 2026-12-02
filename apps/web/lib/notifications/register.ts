import "server-only";

import { createWsClient, type WsClient } from "@ws/db";
import { NOT_TURNED_ON, TOO_MANY_DEVICES } from "../../content/errors";
import { serverSupabaseEnv } from "../auth/env";
import { GUEST_REGISTRATIONS_PER_HOUR, type GuestDevice, HourlyLimit } from "./guest";

const limit = new HourlyLimit(GUEST_REGISTRATIONS_PER_HOUR);

let client: WsClient | null = null;

/**
 * The client for the one call anon may no longer make, as guest_registrar: a role that may
 * register a guest's device and nothing else, by its own key (GUEST_REGISTRAR_KEY,
 * scripts/role-key.mjs), so the web never holds the service role. Null without the
 * key, when guests cannot register.
 */
function registrarClient(): WsClient | null {
  const bearer = process.env.GUEST_REGISTRAR_KEY;
  if (!bearer) return null;
  client ??= createWsClient({ ...serverSupabaseEnv(), bearer });
  return client;
}

export type GuestRegistration =
  | { data: { id: string; secret: string | null } }
  | { error: string; status: 429 | 503 };

/**
 * Registers a guest's device or reports it again, as guest_registrar, once the caller is within
 * their hour's allowance (`callerKey` in @ws/db). The database still caps new guest devices
 * across everyone, the backstop for a caller who rotates addresses.
 */
export async function registerGuest(
  device: GuestDevice,
  caller: string,
): Promise<GuestRegistration> {
  if (!limit.take(caller)) return { error: TOO_MANY_DEVICES, status: 429 };
  const db = registrarClient();
  if (!db) {
    console.error("notifications: GUEST_REGISTRAR_KEY is not set; a guest cannot register");
    return { error: NOT_TURNED_ON, status: 503 };
  }
  const { data, error } = await db.rpc("register_notification_device", {
    p_kind: device.kind,
    p_address: device.address,
    p_label: device.label,
    p_hour12: device.hour12,
    ...(device.keys ? { p_keys: device.keys } : {}),
    ...(device.environment ? { p_environment: device.environment } : {}),
    ...(device.appVersion ? { p_app_version: device.appVersion } : {}),
    ...(device.locale ? { p_locale: device.locale } : {}),
    ...(device.id ? { p_device: device.id } : {}),
    ...(device.secret ? { p_secret: device.secret } : {}),
  });
  const made = data as { id?: string; secret?: string | null } | null;
  if (error || !made?.id) {
    if (error?.message.includes("too many new devices"))
      return { error: TOO_MANY_DEVICES, status: 429 };
    console.error("notifications:", error);
    return { error: NOT_TURNED_ON, status: 503 };
  }
  return { data: { id: made.id, secret: made.secret ?? null } };
}
