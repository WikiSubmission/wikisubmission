import "server-only";

import { emailOn, LEAD_PREFERENCE, MASTER_PREFERENCE, notifySettings } from "@ws/db/contract";
import { authClient, type Viewer } from "../auth/server";
import { PRAYER_EMAIL } from ".";

/**
 * The prayer times by email as the account keeps them, for the card on Practices: whether every
 * notification is paused (which stops the emails too), whether the prayers' emails are on (off
 * until chosen), and how long before each prayer, read from the rows the dashboard's notification
 * settings write. Push is the app's, so the web offers email.
 */
export interface PrayerNotify {
  paused: boolean;
  email: boolean;
  lead: number;
}

export async function prayerNotify(viewer: Viewer): Promise<PrayerNotify> {
  const db = await authClient();
  const keys = [MASTER_PREFERENCE, PRAYER_EMAIL, LEAD_PREFERENCE];
  const { data: rows } = await db
    .from("preferences")
    .select("key, value")
    .eq("user_id", viewer.id)
    .in("key", keys);
  const read = (key: string) => rows?.find((r) => r.key === key)?.value;
  return {
    paused: read(MASTER_PREFERENCE) === false,
    email: emailOn(PRAYER_EMAIL, read),
    lead: notifySettings(read).lead,
  };
}
