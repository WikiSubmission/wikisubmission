import "server-only";

import { authClient } from "../../../../lib/auth/server";

/**
 * Someone's edit access as the database lists it, each with what it covers in words
 * (`contribution_title`): their grants, their requests (open first, then the latest decided) and
 * every step on their record, newest first. The viewer's own unless `profile` names another,
 * which a developer and above may read.
 */
export async function accessOf(profile?: string) {
  const db = await authClient();
  const who = profile ? { p_profile: profile } : {};
  const [grants, requests, steps] = await Promise.all([
    db.rpc("contribution_access", who),
    db.rpc("contribution_request_list", { ...who, p_limit: 50 }),
    db.rpc("contribution_history", { ...who, p_limit: 100 }),
  ]);
  const error = grants.error ?? requests.error ?? steps.error;
  if (error) throw new Error(`access: ${error.message}`);
  return {
    grants: grants.data ?? [],
    open: (requests.data ?? []).filter((r) => r.status === "pending"),
    steps: steps.data ?? [],
  };
}
