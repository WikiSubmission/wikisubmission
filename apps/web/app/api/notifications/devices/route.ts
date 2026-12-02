import { callerKey } from "@ws/db";
import { readJson } from "../../../../lib/json-body";
import { guestDevice } from "../../../../lib/notifications/guest";
import { registerGuest } from "../../../../lib/notifications/register";

export const dynamic = "force-dynamic";

/** A device's fields and its secret, a few hundred bytes; ample room for a long label. */
const MAX_BODY_BYTES = 8192;

/**
 * Registers a guest's device, or reports it again, for the app signed out: `{ kind, address,
 * label, environment, app_version, locale, hour12, device, secret }`, the database's names without
 * their `p_`, the device's id and secret the ones it was given before. Answers `{ id, secret }`,
 * a new secret whenever the one sent did not prove the device; 400 for what is not a device, 413
 * or 408 for a body over its bound or too slow, 429 past the caller's hour or everyone's, 503 when
 * the database did not take it, each with `{ error }`. A signed-in app registers its own devices with the database directly.
 */
export async function POST(request: Request): Promise<Response> {
  const read = await readJson(request, MAX_BODY_BYTES);
  if ("error" in read) return Response.json({ error: read.error }, { status: read.status });
  const device = guestDevice(read.value);
  if ("error" in device) return Response.json({ error: device.error }, { status: 400 });
  const made = await registerGuest(device, callerKey(request.headers));
  if ("error" in made) return Response.json({ error: made.error }, { status: made.status });
  return Response.json(made.data, { headers: { "cache-control": "no-store" } });
}
