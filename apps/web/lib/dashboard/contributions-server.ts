import "server-only";

import { atLeast } from "@ws/db";
import { cache } from "react";
import { authClient, getViewer } from "../auth/server";
import { type Concern, communityScope, covers, type Grant, isConcern } from "./contributions";

/** The viewer's own grants, read once a request. A developer and above edit without them. */
export const viewerGrants = cache(async (): Promise<Grant[]> => {
  const viewer = await getViewer();
  if (!viewer || atLeast(viewer.role, "developer")) return [];
  const db = await authClient();
  const { data, error } = await db
    .from("contribution_grants")
    .select("concern, scope")
    .eq("profile_id", viewer.id);
  if (error) throw new Error(`grants: ${error.message}`);
  return (data ?? []).flatMap((g) =>
    isConcern(g.concern) ? [{ concern: g.concern, scope: g.scope }] : [],
  );
});

/** The viewer's open requests, read once a request. */
export const viewerRequests = cache(
  async (): Promise<Array<Grant & { id: string; created_at: string }>> => {
    const viewer = await getViewer();
    if (!viewer || atLeast(viewer.role, "developer")) return [];
    const db = await authClient();
    const { data, error } = await db
      .from("contribution_requests")
      .select("id, concern, scope, created_at")
      .eq("profile_id", viewer.id)
      .eq("status", "pending");
    if (error) throw new Error(`requests: ${error.message}`);
    return (data ?? []).flatMap((r) =>
      isConcern(r.concern)
        ? [{ id: r.id, concern: r.concern, scope: r.scope, created_at: r.created_at }]
        : [],
    );
  },
);

/**
 * Whether the viewer may edit a concern, a scope of it, or one record within (`record`, as
 * `community:tucson`): developers and above always, anyone else with a grant that covers it. The
 * database asks the same (`can_contribute`) at every write, so this only decides what the
 * dashboard offers.
 */
export async function mayContribute(
  concern: Concern,
  scope?: string,
  record?: string,
): Promise<boolean> {
  const viewer = await getViewer();
  if (!viewer) return false;
  if (atLeast(viewer.role, "developer")) return true;
  return covers(await viewerGrants(), concern, scope, record);
}

/**
 * Where the viewer stands with one community, for its page: may edit it (by a grant of it, its
 * area or every area, or as a developer), has asked, may ask, or must sign in first. A contributor's
 * open request for its area counts as asked.
 */
export async function communityStanding(
  id: string,
  area: string,
): Promise<"edit" | "asked" | "ask" | "signin"> {
  const viewer = await getViewer();
  if (!viewer) return "signin";
  const own = communityScope(id);
  if (await mayContribute("communities", area, own)) return "edit";
  const contributor = atLeast(viewer.role, "contributor");
  const open = await viewerRequests();
  return open.some(
    (r) =>
      r.concern === "communities" &&
      (r.scope === own || (contributor && (r.scope === area || r.scope === ""))),
  )
    ? "asked"
    : "ask";
}
