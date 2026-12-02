import "server-only";

import { authClient, type Viewer } from "../../../../lib/auth/server";
import { communityChoices } from "../../../../lib/dashboard/communities";
import { PROFILE_COLUMNS } from "../../../../lib/dashboard/profiles";
import { accountCity } from "../../../../lib/practices/city";
import type { AccountContext } from "./sections";

/**
 * What every section of the account is handed, read once for a page: the viewer's settings, their
 * profile as saved, their religion and community, the communities to choose from, the devices that
 * take their notifications and the city their practices are read for. The Account
 * tab and the Profile overview both draw sections from it.
 */
export async function accountContext(viewer: Viewer): Promise<AccountContext> {
  const db = await authClient();
  const [
    {
      data: { user },
    },
    preferences,
    saved,
    communities,
    devices,
    city,
  ] = await Promise.all([
    db.auth.getUser(),
    db.from("preferences").select("key, value"),
    db.from("profiles").select(`${PROFILE_COLUMNS}, religion`).eq("id", viewer.id).single(),
    communityChoices(),
    db
      .from("notification_devices")
      .select("id, kind, label, enabled, created_at, seen_at, disabled_at, disabled_reason")
      // The viewer's own: a developer's row security also reads everyone else's.
      .eq("user_id", viewer.id)
      .order("created_at"),
    accountCity(viewer),
  ]);
  if (preferences.error) throw preferences.error;
  if (saved.error) throw saved.error;
  return {
    viewer,
    preferences: preferences.data ?? [],
    member: saved.data,
    displayName: saved.data.display_name,
    religion: saved.data.religion,
    communityId: saved.data.community_id ?? "",
    communities,
    devices: devices.data ?? [],
    city,
    profile: {
      id: viewer.id,
      name: viewer.name,
      email: viewer.email,
      role: viewer.role,
      since: viewer.since,
      providers: viewer.providers,
      lastSignIn: user?.last_sign_in_at ?? null,
    },
  };
}
