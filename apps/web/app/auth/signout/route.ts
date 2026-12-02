import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { publicOrigin } from "../../../lib/auth/origin";
import { authClient } from "../../../lib/auth/server";
import { DEVICE_COOKIE } from "../../../lib/notifications/device";

/**
 * Ends the session and returns to the front page. A POST, so a link can never sign someone out.
 * `scope=global` in the form ends every session the account holds, on every device. This browser's
 * notifications device, when it has one, is forgotten first, while the session can still remove it:
 * a signed-out browser takes none of the account's notifications.
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const scope = form?.get("scope") === "global" ? "global" : "local";
  const db = await authClient();
  const jar = await cookies();
  const device = jar.get(DEVICE_COOKIE)?.value;
  if (device) {
    const { error } = await db.rpc("remove_notification_device", { p_device: device });
    // Signing out is never held back, but a device that could not be removed keeps its handle,
    // so the browser can try again on its next visit.
    if (!error) jar.delete(DEVICE_COOKIE);
  }
  await db.auth.signOut({ scope });
  return NextResponse.redirect(new URL("/", publicOrigin(request)), { status: 303 });
}
