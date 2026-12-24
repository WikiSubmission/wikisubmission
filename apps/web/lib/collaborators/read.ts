import "server-only";

import type { WsClient } from "@ws/db";
import { supabaseEnv } from "../auth/env";
import { avatarSrc } from "../avatars";
import type { CollaborationKind, Collaborator, Person } from "./index";

const picture = (row: { avatar_path: string | null; avatar_url: string | null }) =>
  avatarSrc(row, supabaseEnv().url);

/** Every one of a thing's: none for anyone but whoever keeps it. */
export async function collaboratorsOf(
  db: WsClient,
  kind: CollaborationKind,
  id: string,
): Promise<Collaborator[]> {
  const { data, error } = await db.rpc("collaborators_of", { p_kind: kind, p_subject: id });
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    member: row.member,
    email: row.email,
    name: row.name,
    avatar: picture(row),
  }));
}

/** Those a public page names: the ones with an account and a name of their own. */
export async function peopleOf(
  db: WsClient,
  kind: CollaborationKind,
  id: string,
): Promise<Person[]> {
  const { data, error } = await db.rpc("public_collaborators", { p_kind: kind, p_subject: id });
  if (error) throw error;
  return data.map((row) => ({ name: row.name, avatar: picture(row) }));
}
