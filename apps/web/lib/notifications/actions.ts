"use server";

import { callerKey } from "@ws/db";
import { LEAD_PREFERENCE, NO_SUCH_NOTIFICATION, PRAYER_LEADS, testByKey } from "@ws/db/contract";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { NOT_TURNED_ON } from "../../content/errors";
import { COOKIES } from "../auth/env";
import { authClient, getViewer } from "../auth/server";
import { accountCity } from "../practices/city";
import { DEVICE_COOKIE } from "./device";
import { guestDevice } from "./guest";
import { registerGuest } from "./register";

const NOTIFICATIONS = "/dashboard/member/notifications";

type Answer<T> = { data: T; error?: never } | { data?: never; error: string };

/** A browser's device as registered: its id, a new secret when it proved none, and whose it is. */
type Registered = { id: string; secret: string | null; account: string | null };

/**
 * This browser's subscription, registered or reported again: signed in, it is the account's;
 * signed out, a guest's. The device's id rides in an httpOnly cookie as well as the browser's own
 * storage, so signing out (by any form) forgets it. A held device made for another account is
 * never carried to whoever signs in next: the answer is `foreign`, and the browser forgets it.
 */
export async function registerBrowser(input: {
  endpoint: unknown;
  keys: unknown;
  label: unknown;
  locale: unknown;
  hour12: unknown;
  id?: unknown;
  secret?: unknown;
  /** The account the held device was made for, by id; null for a guest's or a new one. */
  account?: unknown;
}): Promise<Answer<Registered> | { foreign: true; data?: never; error?: never }> {
  const viewer = await getViewer();
  if (typeof input.account === "string" && input.account !== viewer?.id) return { foreign: true };
  const device = guestDevice({
    kind: "web",
    address: input.endpoint,
    keys: input.keys,
    label: input.label,
    locale: typeof input.locale === "string" ? input.locale.slice(0, 35) : undefined,
    hour12: input.hour12,
    device: input.id,
    secret: input.secret,
  });
  if ("error" in device) return { error: device.error };
  let made: { id: string; secret: string | null };
  if (viewer) {
    const db = await authClient();
    const { data, error } = await db.rpc("register_notification_device", {
      p_kind: "web",
      p_address: device.address,
      p_label: device.label,
      p_hour12: device.hour12,
      ...(device.keys ? { p_keys: device.keys } : {}),
      ...(device.locale ? { p_locale: device.locale } : {}),
      ...(device.id ? { p_device: device.id } : {}),
      ...(device.secret ? { p_secret: device.secret } : {}),
    });
    const answer = data as { id?: string; secret?: string | null } | null;
    if (error || !answer?.id) {
      console.error("notifications:", error);
      return { error: NOT_TURNED_ON };
    }
    made = { id: answer.id, secret: answer.secret ?? null };
  } else {
    // A guest's goes through the site's limit per caller, as the app's does.
    const guest = await registerGuest(device, callerKey(await headers()));
    if ("error" in guest) return { error: guest.error };
    made = guest.data;
  }
  (await cookies()).set(DEVICE_COOKIE, made.id, {
    ...COOKIES,
    httpOnly: true,
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath(NOTIFICATIONS);
  return { data: { ...made, account: viewer?.id ?? null } };
}

/** Forgets a device: one of the account's, or this browser as a guest with its secret. */
export async function removeDevice(id: string, secret?: string): Promise<string | null> {
  const db = await authClient();
  const { error } = await db.rpc("remove_notification_device", {
    p_device: id,
    ...(secret ? { p_secret: secret } : {}),
  });
  if (error) return "Not removed.";
  const jar = await cookies();
  if (jar.get(DEVICE_COOKIE)?.value === id) jar.delete(DEVICE_COOKIE);
  revalidatePath(NOTIFICATIONS);
  return null;
}

/** Sends one kind (the next prayer, the next fast) to one device now, as it will next arrive. */
export async function sendTest(
  id: string,
  stream: string,
  secret?: string,
): Promise<string | null> {
  const test = testByKey(stream);
  if (!test) return NO_SUCH_NOTIFICATION;
  const viewer = await getViewer();
  if (test.city && viewer && !(await accountCity(viewer))) return "Choose your city first.";
  const db = await authClient();
  const { error } = await db.rpc("send_test_notification", {
    p_device: id,
    p_stream: stream,
    ...(secret ? { p_secret: secret } : {}),
  });
  if (!error) return null;
  if (error.message.includes("a minute")) return "One test a minute. Try again shortly.";
  if (error.message.includes("an hour")) return "Six tests an hour. Try again later.";
  return "Not sent.";
}

/** How long before each prayer its reminder comes. */
export async function setPrayerLead(minutes: number): Promise<string | null> {
  if (!(await getViewer())) return "Sign in first.";
  if (!(PRAYER_LEADS as readonly number[]).includes(minutes)) return "Choose one.";
  const db = await authClient();
  const { error } = await db.rpc("set_preference", { p_key: LEAD_PREFERENCE, p_value: minutes });
  if (error) return "Not saved.";
  revalidatePath(NOTIFICATIONS);
  return null;
}
