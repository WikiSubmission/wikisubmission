import "server-only";

import { isUuid, type Role, type Row } from "@ws/db";
import type { NoticeAudience, NoticePriority } from "@ws/db/contract";
import { authClient } from "../../../../lib/auth/server";
import { profileName } from "../../../../lib/dashboard/profiles";
import type { NoticePerson } from "./fields";

/**
 * A notice as the dashboard reads it: the row, its priority and audience typed, and the people it
 * names, in the order they were chosen.
 */
export type NoticeRow = Omit<Row<"notices">, "priority" | "audience"> & {
  priority: NoticePriority;
  audience: NoticeAudience;
  chosen: NoticePerson[];
};

/** The people the notices name, each once, with their names and roles. */
async function named(rows: Array<Omit<NoticeRow, "chosen">>): Promise<NoticeRow[]> {
  const ids = [...new Set(rows.flatMap((n) => n.audience.people ?? []))];
  const db = await authClient();
  const { data, error } = ids.length
    ? await db.from("profiles").select("id, display_name, email, role").in("id", ids)
    : { data: [], error: null };
  if (error) throw new Error(`notice people: ${error.message}`);
  const people = new Map(
    (data ?? []).map((p) => [
      p.id,
      { id: p.id, name: profileName(p), email: p.email, role: p.role as Role },
    ]),
  );
  return rows.map((n) => ({
    ...n,
    chosen: (n.audience.people ?? []).map(
      (id) => people.get(id) ?? { id, name: "A removed account", email: null, role: "member" },
    ),
  }));
}

/** How many notices the table reads, newest first. */
export const NOTICE_PAGE = 200;

/** The latest notices, newest first, hidden ones too, as a developer reads the table. */
export async function noticeRows(): Promise<NoticeRow[]> {
  const db = await authClient();
  const { data, error } = await db
    .from("notices")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(NOTICE_PAGE);
  if (error) throw new Error(`notices: ${error.message}`);
  return named((data ?? []) as Array<Omit<NoticeRow, "chosen">>);
}

/** One notice by its id, or null. */
export async function noticeById(id: string): Promise<NoticeRow | null> {
  if (!isUuid(id)) return null;
  const db = await authClient();
  const { data, error } = await db.from("notices").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`notice: ${error.message}`);
  if (!data) return null;
  return (await named([data as Omit<NoticeRow, "chosen">]))[0] ?? null;
}
