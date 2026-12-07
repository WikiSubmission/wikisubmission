"use server";

// A community's gatherings on the dashboard: added, a field, the schedule, the tags or the place
// of one set, their order, and one removed.

import { COMMUNITY_ID, isUuid } from "@ws/db";
import { NOT_SAVED_SHORT } from "../../../../../content/errors";
import { authClient } from "../../../../../lib/auth/server";
import { requireTool } from "../../../_frame/access";
import { ENDS_BEFORE_START, MEETUP_FIELDS, tagsFrom, type WhenDraft, whenPatch } from "../fields";
import { meetupHref } from "../links";
import { refresh, refused, resolved, said } from "./common";

/** The community's meetup taken away, back to none; the database asks the community's area. */
export async function removeMeetup(id: unknown): Promise<string | null> {
  await requireTool("physical");
  if (!isUuid(id)) return "No such gathering.";
  const db = await authClient();
  const { error } = await db.rpc("remove_meetup", { p_id: id });
  if (error) return said(error);
  refresh();
  return null;
}

/** Where a gathering is, as its field holds it: a location's id, a place Google named, or words. */
export interface WhereDraft {
  value: string;
  shown: string;
}

const draftText = (v: unknown) => (typeof v === "string" ? v : "");

/** A schedule sent from the page, read field by field, so nothing else rides along. */
const whenFrom = (raw: unknown): WhenDraft => {
  const w = (raw ?? {}) as Record<string, unknown>;
  return {
    repeat: draftText(w.repeat),
    weekday: draftText(w.weekday),
    on_date: draftText(w.on_date),
    nth: draftText(w.nth),
    from_date: draftText(w.from_date),
  };
};

/**
 * The location a gathering's field names, for its `location_id`: one of the community's by its id,
 * none where the field is empty, or else a new location from the address Google resolved, placed
 * and linked to the community as Add a location makes one.
 */
async function locationFor(
  db: Awaited<ReturnType<typeof authClient>>,
  community: string,
  raw: unknown,
): Promise<{ id: string } | { error: string }> {
  const where = (raw ?? {}) as Record<string, unknown>;
  const value = draftText(where.value).trim();
  const shown = draftText(where.shown).trim();
  if (!shown && !value) return { id: "" };
  if (isUuid(value)) return { id: value };
  const at = await resolved(value);
  if ("error" in at) return at;
  const { data, error } = await db.rpc("save_location", {
    p_community: community,
    // No label: an older app build titles a place by its address where its name is empty.
    p_patch: { ...at.place, name: "" },
  });
  if (error) return { error: said(error) };
  return { id: data };
}

/**
 * A new gathering for the community, from what the dialog asked: its name, when it falls (a
 * date, or a repeat with what it needs), its times, where (one of the community's locations, or a
 * new one from an address) and its tags; the database works out the day and the kind an older
 * app names it by. Answers with its page's address, where the long notes are set.
 */
export async function addMeetup(
  community: unknown,
  draft: unknown,
): Promise<{ href: string } | { error: string }> {
  await requireTool("physical");
  if (typeof community !== "string" || !COMMUNITY_ID.test(community))
    return { error: "No such community." };
  const d = (draft ?? {}) as Record<string, unknown>;
  const name = draftText(d.name).trim();
  const startsAt = draftText(d.starts_at);
  const endsAt = draftText(d.ends_at);
  for (const [key, value] of [
    ["name", name],
    ["starts_at", startsAt],
    ["ends_at", endsAt],
  ] as const) {
    const wrong = refused(MEETUP_FIELDS, key, value);
    if (wrong) return { error: wrong };
  }
  // Checked before a new address is saved and linked, so a refused gathering leaves no stray
  // address behind, and a corrected second try links only one.
  if (endsAt && endsAt <= startsAt) return { error: ENDS_BEFORE_START };
  const when = whenPatch(whenFrom(d.when));
  if ("error" in when) return when;
  const tags = tagsFrom(d.tags ?? []);
  if ("error" in tags) return tags;
  const db = await authClient();
  const at = await locationFor(db, community, d.where);
  if ("error" in at) return at;
  const { data, error } = await db.rpc("save_meetup", {
    p_community: community,
    p_patch: {
      name,
      ...when.patch,
      starts_at: startsAt,
      ...(endsAt ? { ends_at: endsAt } : {}),
      tags: tags.tags,
      ...(at.id ? { location_id: at.id } : {}),
    },
  });
  if (error) return { error: said(error) };
  refresh();
  return { href: meetupHref(community, data) };
}

/** One field of a gathering: its name, a time or its notes. */
export async function setMeetup(
  id: unknown,
  community: unknown,
  key: unknown,
  value: unknown,
): Promise<string | null> {
  await requireTool("physical");
  if (!isUuid(id) || typeof community !== "string" || typeof key !== "string")
    return NOT_SAVED_SHORT;
  if (typeof value !== "string" || !MEETUP_FIELDS.some((f) => f.key === key))
    return NOT_SAVED_SHORT;
  const wrong = refused(MEETUP_FIELDS, key, value);
  if (wrong) return wrong;
  return saveMeetup(id, community, { [key]: key === "name" ? value.trim() : value });
}

/** When a gathering falls: its repeat and what that repeat needs, saved together. */
export async function setMeetupWhen(
  id: unknown,
  community: unknown,
  when: unknown,
): Promise<string | null> {
  await requireTool("physical");
  if (!isUuid(id) || typeof community !== "string") return NOT_SAVED_SHORT;
  const made = whenPatch(whenFrom(when));
  if ("error" in made) return made.error;
  return saveMeetup(id, community, made.patch);
}

/** A gathering's tags, the whole list in its order. */
export async function setMeetupTags(
  id: unknown,
  community: unknown,
  tags: unknown,
): Promise<string | null> {
  await requireTool("physical");
  if (!isUuid(id) || typeof community !== "string") return NOT_SAVED_SHORT;
  const kept = tagsFrom(tags);
  if ("error" in kept) return kept.error;
  return saveMeetup(id, community, { tags: kept.tags });
}

/** Where a gathering is: one of the community's locations, none, or a new one from an address. */
export async function setMeetupPlace(
  id: unknown,
  community: unknown,
  where: unknown,
): Promise<string | null> {
  await requireTool("physical");
  if (!isUuid(id) || typeof community !== "string" || !COMMUNITY_ID.test(community))
    return NOT_SAVED_SHORT;
  const db = await authClient();
  const at = await locationFor(db, community, where);
  if ("error" in at) return at.error;
  return saveMeetup(id, community, { location_id: at.id });
}

async function saveMeetup(
  id: string,
  community: string,
  patch: Record<string, unknown>,
): Promise<string | null> {
  const db = await authClient();
  const { error } = await db.rpc("save_meetup", {
    p_id: id,
    p_community: community,
    p_patch: patch as never,
  });
  if (error) return said(error);
  refresh();
  return null;
}

/** A community's gatherings in the order dragged, numbered from 1. */
export async function reorderMeetups(community: unknown, ids: unknown): Promise<string | null> {
  await requireTool("physical");
  if (
    typeof community !== "string" ||
    !COMMUNITY_ID.test(community) ||
    !Array.isArray(ids) ||
    !ids.every(isUuid)
  )
    return "No such gatherings.";
  const db = await authClient();
  const { error } = await db.rpc("reorder_community_meetups", {
    p_community: community,
    p_meetups: ids,
  });
  if (error) return said(error);
  refresh();
  return null;
}
