import "server-only";

import { ROLES, type Role } from "@ws/db";
import { supabaseEnv } from "../../../../lib/auth/env";
import { authClient } from "../../../../lib/auth/server";
import { avatarSrc } from "../../../../lib/avatars";
import { type AppVersion, appVersions } from "../../../../lib/dashboard/app-versions";
import {
  type PermissionLabel,
  permissionLabels,
} from "../../../../lib/dashboard/permission-summary";
import {
  changedBy,
  MEMBER_PAGE,
  type MemberShow,
  type MemberSort,
  PROFILE_COLUMNS,
  profileName,
} from "../../../../lib/dashboard/profiles";

export interface Member {
  id: string;
  email: string | null;
  name: string;
  /** The picture shown for them: the one they chose, else the provider's. */
  avatar: string | null;
  role: Role;
  created_at: string;
  /** How they sign in, as Auth names it: "apple", "google". */
  providers: string[];
  /** When they were last seen anywhere: a sign in, a device, a question, a page, a search. */
  seenAt: string | null;
  /** Their community by name, where they belong to one. */
  community: string | null;
  /**
   * What they can edit, in words: Everything for a developer and above, else what their
   * permissions cover by name, and null where they hold none.
   */
  edits: string | null;
  permissions: PermissionLabel[];
  /** A member who holds a community: its manager, told apart from a contributor in the list. */
  manager: boolean;
  /** Their devices, and how many of those take notifications. */
  devices: number;
  devicesOn: number;
  /** The app version each platform's app reported on the account, whatever its notifications. */
  apps: AppVersion[];
}

export interface MemberPage {
  members: Member[];
  /** How many accounts match, of which `members` is the first part. */
  total: number;
}

/**
 * One page of the accounts that match a search, a role and what the list is narrowed to, in the
 * order asked for, as the viewer reading them. The database finds, narrows, orders and counts
 * (`member_directory`), since last seen, grants and devices are not a profile's own columns; the
 * profiles themselves are then read by its ids and kept in its order.
 */
export async function memberPage(
  query: string,
  role: Role | "all",
  show: MemberShow | null,
  sort: MemberSort,
  offset: number,
): Promise<MemberPage> {
  const db = await authClient();
  const found = await db.rpc("member_directory", {
    p_query: query.trim().slice(0, 100),
    ...(role === "all" ? {} : { p_role: role }),
    ...(show ? { p_show: show } : {}),
    p_sort: sort,
    p_offset: offset,
    p_limit: MEMBER_PAGE,
  });
  if (found.error) throw new Error(`members: ${found.error.message}`);
  const listed = found.data ?? [];
  if (!listed.length) return { members: [], total: 0 };
  const { data, error } = await db
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .in(
      "id",
      listed.map((row) => row.id),
    );
  if (error) throw new Error(`members: ${error.message}`);
  const profiles = new Map(data.map((m) => [m.id, m]));
  const backend = supabaseEnv().url;
  return {
    members: listed.flatMap((row) => {
      const m = profiles.get(row.id);
      if (!m) return [];
      return [
        {
          id: m.id,
          email: m.email,
          name: profileName(m),
          avatar: avatarSrc(m, backend),
          role: m.role,
          created_at: m.created_at,
          providers: m.providers,
          seenAt: row.seen_at,
          community: row.community,
          edits: row.edits,
          permissions: permissionLabels(row.grants),
          manager: row.manager,
          devices: row.devices,
          devicesOn: row.devices_on,
          apps: appVersions(row.app),
        },
      ];
    }),
    total: Number(listed[0]?.total ?? listed.length),
  };
}

/** How many accounts hold each role, counted by the database rather than by reading them all. */
export async function roleCounts(): Promise<Record<Role, number>> {
  const db = await authClient();
  const counts = await Promise.all(
    ROLES.map(async (role) => {
      const { count, error } = await db
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", role);
      if (error) throw new Error(`members by role: ${error.message}`);
      return [role, count ?? 0] as const;
    }),
  );
  return Object.fromEntries(counts) as Record<Role, number>;
}

/** Role changes shown on a member's sheet, newest first. */
export const ROLE_HISTORY = 20;

/**
 * An account's latest role changes, as the trigger on `profiles` records them, each with who made
 * it: an account by name, else the name a direct session gave, else where it came from. The log
 * is the admins' to read; the sheet leaves it out for anyone else.
 */
export async function roleHistory(id: string) {
  const db = await authClient();
  const { data, error } = await db
    .from("role_changes")
    .select("id, old_role, new_role, actor, actor_label, actor_role, changed_at")
    .eq("profile_id", id)
    .order("changed_at", { ascending: false })
    .limit(ROLE_HISTORY);
  if (error) throw new Error(`role changes: ${error.message}`);
  const actors = [...new Set(data.flatMap((c) => (c.actor ? [c.actor] : [])))];
  const { data: profiles, error: named } = actors.length
    ? await db.from("profiles").select("id, display_name, email").in("id", actors)
    : { data: [], error: null };
  if (named) throw new Error(`role changes, who: ${named.message}`);
  const names = Object.fromEntries(profiles.map((p) => [p.id, profileName(p)]));
  return data.map((c) => ({
    id: c.id,
    from: c.old_role,
    to: c.new_role,
    by: changedBy(c, names),
    at: c.changed_at,
  }));
}
