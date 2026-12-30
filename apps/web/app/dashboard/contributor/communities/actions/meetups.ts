"use server";

// A community's gatherings on the dashboard: added, a field, the schedule, the time, the tags or
// the place of one set, their order, and one removed.

import { COMMUNITY_ID, isUuid } from "@ws/db";
import { dateAt } from "@ws/practices";
import { NOT_SAVED_SHORT } from "../../../../../content/errors";
import { authClient } from "../../../../../lib/auth/server";
import { isSun, offsetAt, sunStart } from "../../../../../lib/communities/time";
import { justMade } from "../../../../../lib/dashboard/coded";
import { zoneAt } from "../../../../../lib/practices/zone";
import { requireTool } from "../../../_frame/access";
import {
  MEETUP_FIELDS,
  type TimeDraft,
  tagsFrom,
  timePatch,
  type WhenDraft,
  websiteKept,
  whenPatch,
} from "../fields";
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

/** A time sent from the page, read field by field, as a schedule is. */
const timeFrom = (raw: unknown): TimeDraft => {
  const t = (raw ?? {}) as Record<string, unknown>;
  return {
    by: draftText(t.by),
    starts: draftText(t.starts),
    ends: draftText(t.ends),
    minutes: draftText(t.minutes),
    side: draftText(t.side),
  };
};

/**
 * The clock time a start by the sun comes to today at the community's place, "05:21", which the
 * row keeps as its start for a reader that knows no sun (an older app build); six in the morning
 * or the evening, moved by the minutes, where the community has no place or no zone yet.
 */
async function sunClock(
  db: Awaited<ReturnType<typeof authClient>>,
  community: string,
  sun: string,
  offset: number,
): Promise<string> {
  const two = (n: number) => String(n).padStart(2, "0");
  const said = (minutes: number) => {
    const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return `${two(Math.floor(m / 60))}:${two(m % 60)}`;
  };
  const rough = said((sun === "sunrise" ? 6 : 18) * 60 + offset);
  const { data: c } = await db
    .from("communities")
    .select("latitude, longitude, time_zone")
    .eq("id", community)
    .maybeSingle();
  if (!c || c.latitude === null || c.longitude === null) return rough;
  const zone = c.time_zone || zoneAt(c.latitude, c.longitude);
  if (!zone) return rough;
  const at = sunStart({ sun, sun_offset: offset }, dateAt(new Date(), zone), zone, {
    latitude: c.latitude,
    longitude: c.longitude,
  });
  return at ? said(at.getTime() / 60000 + offsetAt(at, zone)) : rough;
}

/**
 * A time's patch as the database takes it: the draft's own (`timePatch`), and for a start by the
 * sun the clock time it comes to today (`sunClock`).
 */
async function timeFor(
  db: Awaited<ReturnType<typeof authClient>>,
  community: string,
  raw: unknown,
): Promise<{ patch: Record<string, string | number> } | { error: string }> {
  const made = timePatch(timeFrom(raw));
  if ("error" in made) return made;
  const { sun, sun_offset: offset } = made.patch;
  if (typeof sun !== "string" || !isSun(sun) || typeof offset !== "number") return made;
  return { patch: { ...made.patch, starts_at: await sunClock(db, community, sun, offset) } };
}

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
 * date, or a repeat with what it needs), its time (on the clock or by the sun; the two times
 * alone from the app's editor), where (one of the community's locations, or a new one from an
 * address), its link where it meets online, and its tags; the database works out the day and the
 * kind an older app names it by. Answers with its page's address, where the long notes are set.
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
  const url = websiteKept(draftText(d.url));
  // The dashboard sends the time as its fields hold it; the app's editor, the two times alone.
  const time: unknown = d.time ?? {
    by: "clock",
    starts: draftText(d.starts_at),
    ends: draftText(d.ends_at),
  };
  for (const [key, value] of [
    ["name", name],
    ["url", url],
  ] as const) {
    const wrong = refused(MEETUP_FIELDS, key, value);
    if (wrong) return { error: wrong };
  }
  const when = whenPatch(whenFrom(d.when));
  if ("error" in when) return when;
  const tags = tagsFrom(d.tags ?? []);
  if ("error" in tags) return tags;
  const db = await authClient();
  // Checked before a new address is saved and linked, so a refused gathering leaves no stray
  // address behind, and a corrected second try links only one.
  const timed = await timeFor(db, community, time);
  if ("error" in timed) return timed;
  const at = await locationFor(db, community, d.where);
  if ("error" in at) return at;
  const { ends_at: endsAt, ...times } = timed.patch;
  const { data, error } = await db.rpc("save_meetup", {
    p_community: community,
    p_patch: {
      name,
      ...when.patch,
      ...times,
      ...(endsAt ? { ends_at: endsAt } : {}),
      ...(url ? { url } : {}),
      tags: tags.tags,
      ...(at.id ? { location_id: at.id } : {}),
    },
  });
  if (error) return { error: said(error) };
  refresh();
  return { href: meetupHref(community, justMade(data)) };
}

/** One field of a gathering: its name, a time on the clock, its link or its notes. */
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
  const kept = key === "name" ? value.trim() : key === "url" ? websiteKept(value) : value;
  const wrong = refused(MEETUP_FIELDS, key, kept);
  if (wrong) return wrong;
  return saveMeetup(id, community, { [key]: kept });
}

/**
 * A gathering's time: a start and an optional end on the clock, or a start counted from sunrise
 * or sunset at the community's place, saved together.
 */
export async function setMeetupTime(
  id: unknown,
  community: unknown,
  time: unknown,
): Promise<string | null> {
  await requireTool("physical");
  if (!isUuid(id) || typeof community !== "string" || !COMMUNITY_ID.test(community))
    return NOT_SAVED_SHORT;
  const db = await authClient();
  const made = await timeFor(db, community, time);
  if ("error" in made) return made.error;
  return saveMeetup(id, community, made.patch);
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
