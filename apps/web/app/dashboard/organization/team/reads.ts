import "server-only";

import { ROLES, type Role } from "@ws/db";
import { supabaseEnv } from "../../../../lib/auth/env";
import { authClient } from "../../../../lib/auth/server";
import { avatarSrc } from "../../../../lib/avatars";

/** One of the team as the page and their card show them; nothing of their account. */
export interface TeamPerson {
  id: string;
  name: string;
  /** The picture shown for them: the one they chose, else the provider's. */
  avatar: string | null;
  bio: string;
  role: Role;
  since: string;
  /** Their community, by name, with its picture where it has one. */
  community: { name: string; image: string | null } | null;
}

/**
 * The team: everyone above member, read through `team()` so every signed-in person sees them,
 * highest rank first and then by name. Their community comes from the communities, which everyone
 * signed in reads.
 */
export async function team(): Promise<TeamPerson[]> {
  const db = await authClient();
  const [people, communities] = await Promise.all([
    db.rpc("team"),
    db.from("communities").select("id, name, image_url"),
  ]);
  if (people.error) throw new Error(`team: ${people.error.message}`);
  if (communities.error) throw new Error(`team: ${communities.error.message}`);
  const place = new Map(communities.data.map((c) => [c.id, c]));
  const backend = supabaseEnv().url;
  return people.data
    .map((p) => {
      const c = p.community_id ? place.get(p.community_id) : undefined;
      return {
        id: p.id,
        name: p.name,
        avatar: avatarSrc(p, backend),
        bio: p.bio,
        role: p.role,
        since: p.created_at,
        community: c ? { name: c.name, image: c.image_url || null } : null,
      };
    })
    .sort((a, b) => ROLES.indexOf(b.role) - ROLES.indexOf(a.role) || a.name.localeCompare(b.name));
}
