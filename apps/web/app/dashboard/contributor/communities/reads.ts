import "server-only";

import { createWsClient, type WsClient } from "@ws/db";
import { cache } from "react";
import { serverSupabaseEnv } from "../../../../lib/auth/env";
import { authClient } from "../../../../lib/auth/server";
import { byOrder } from "../../../../lib/communities/time";
import { timedFetch } from "../../../../lib/db-fetch";
import type { Community, Contact, Location, Meetup, Online, Vicinity } from "./fields";

/** A community as the table lists it, with when its gatherings fall beside it. */
export type Listed = Community & {
  community_meetups: Pick<
    Meetup,
    | "name"
    | "kind"
    | "repeat"
    | "weekday"
    | "on_date"
    | "nth"
    | "from_date"
    | "starts_at"
    | "ends_at"
  >[];
};

export const communities = cache(async (): Promise<Listed[]> => {
  const db = await authClient();
  const { data, error } = await db
    .from("communities")
    .select(
      "*, community_meetups(name, kind, repeat, weekday, on_date, nth, from_date, starts_at, ends_at)",
    )
    .order("country")
    .order("position")
    .order("name");
  if (error) throw new Error(`communities: ${error.message}`);
  return data;
});

export async function community(id: string): Promise<Community | null> {
  const db = await authClient();
  const { data, error } = await db.from("communities").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`community: ${error.message}`);
  return data;
}

/** The community's gatherings in the order it set, else as they fall: the weekly by day and time, then the dated. */
export async function meetupsOf(community: string): Promise<Meetup[]> {
  const db = await authClient();
  const { data, error } = await db
    .from("community_meetups")
    .select("*")
    .eq("community_id", community)
    .order("on_date", { nullsFirst: true })
    .order("weekday")
    .order("starts_at")
    .order("id");
  if (error) throw new Error(`meetups: ${error.message}`);
  return data.sort(byOrder);
}

/** One gathering by its id. */
export async function meetup(id: string): Promise<Meetup | null> {
  const db = await authClient();
  const { data, error } = await db.from("community_meetups").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`meetup: ${error.message}`);
  return data;
}

/** Words by how often they are used, then alphabetically, each once whatever its case. */
function byUse(words: readonly string[]): string[] {
  const counts = new Map<string, { word: string; n: number }>();
  for (const w of words) {
    const key = w.toLowerCase();
    const seen = counts.get(key);
    if (seen) seen.n++;
    else counts.set(key, { word: w, n: 1 });
  }
  return [...counts.values()]
    .sort((a, b) => b.n - a.n || a.word.localeCompare(b.word))
    .map((c) => c.word);
}

/**
 * The names and the tags gatherings already use, in every community, most used first: what Add
 * a gathering and a gathering's page offer as they are typed, so one community's words read as
 * another's. Nothing is offered that no gathering uses.
 */
export const meetupWords = cache(async (): Promise<{ names: string[]; tags: string[] }> => {
  const db = await authClient();
  const { data, error } = await db.from("community_meetups").select("name, tags");
  if (error) throw new Error(`meetups: ${error.message}`);
  return {
    names: byUse(data.map((m) => m.name).filter(Boolean)),
    tags: byUse(data.flatMap((m) => m.tags)),
  };
});

/** The tags groups online already use, most used first: what a group's Tags offers as it is typed. */
export const onlineTags = cache(async (): Promise<string[]> => {
  const db = await authClient();
  const { data, error } = await db.from("online_communities").select("tags");
  if (error) throw new Error(`online tags: ${error.message}`);
  return byUse(data.flatMap((o) => o.tags));
});

/** The kinds of gathering by title, to name a gathering from before names by its kind. */
export const meetupKindChoices = cache(
  async (): Promise<Array<{ value: string; label: string }>> => {
    const db = await authClient();
    const { data, error } = await db
      .from("community_meetup_kinds")
      .select("id, title")
      .order("position")
      .order("id");
    if (error) throw new Error(`kinds: ${error.message}`);
    return data.map((k) => ({ value: k.id, label: k.title }));
  },
);

/*
 * A contact's row holds the full name a keeper typed, so only a contributor, or a keeper of one of
 * its communities, reads it. The people of a published community are public all the same: where
 * the viewer's own read finds no one, the reads below ask as a guest does, with the anonymous key
 * and no session, and the short name stands in the full one's place. A keeper reads every person
 * of a community they keep, and a contributor every person, so an empty read of their own means
 * there is no one, and the guest's read finds no one either.
 */
let guestClient: WsClient | undefined;
const guest = () => (guestClient ??= createWsClient({ ...serverSupabaseEnv(), fetch: timedFetch }));

/** A contact's columns a guest may read: its name through `short_name`, the column the public reads. */
const GUEST_CONTACT =
  "id, code, short_name, phone, email, instagram, discord, created_at, updated_at";

/** A contact as a guest reads it, its name from the column the public reads. */
const asContact = (t: Omit<Contact, "name">): Contact => ({ ...t, name: t.short_name ?? "" });

/** The people linked to a community, in their order, then by id, as the public page lists them. */
export async function contactsOf(community: string): Promise<Contact[]> {
  const db = await authClient();
  const { data, error } = await db
    .from("community_contacts")
    .select("position, contacts(*)")
    .eq("community_id", community)
    .order("position")
    .order("contact_id");
  if (error) throw new Error(`contacts: ${error.message}`);
  const own = data.flatMap((r) => (r.contacts ? [r.contacts] : []));
  if (own.length) return own;
  const shown = await guest()
    .from("community_contacts")
    .select(`position, contacts(${GUEST_CONTACT})`)
    .eq("community_id", community)
    .order("position")
    .order("contact_id");
  if (shown.error) throw new Error(`contacts: ${shown.error.message}`);
  return shown.data.flatMap((r) => (r.contacts ? [asContact(r.contacts)] : []));
}

/** The places linked to a community, in their order, then by id, as the public page lists them. */
export async function locationsOf(community: string): Promise<Location[]> {
  const db = await authClient();
  const { data, error } = await db
    .from("community_locations")
    .select("position, locations(*)")
    .eq("community_id", community)
    .order("position")
    .order("location_id");
  if (error) throw new Error(`locations: ${error.message}`);
  return data.flatMap((r) => (r.locations ? [r.locations] : []));
}

/** Every contact, to link one a community does not have yet. */
export async function allContacts(): Promise<Contact[]> {
  const db = await authClient();
  const { data, error } = await db.from("contacts").select("*").order("name");
  if (error) throw new Error(`contacts: ${error.message}`);
  return data;
}

export async function allLocations(): Promise<Location[]> {
  const db = await authClient();
  const { data, error } = await db.from("locations").select("*").order("name");
  if (error) throw new Error(`locations: ${error.message}`);
  return data;
}

export async function contact(id: string): Promise<Contact | null> {
  const db = await authClient();
  const { data, error } = await db.from("contacts").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`contact: ${error.message}`);
  if (data) return data;
  const shown = await guest().from("contacts").select(GUEST_CONTACT).eq("id", id).maybeSingle();
  if (shown.error) throw new Error(`contact: ${shown.error.message}`);
  return shown.data ? asContact(shown.data) : null;
}

export async function location(id: string): Promise<Location | null> {
  const db = await authClient();
  const { data, error } = await db.from("locations").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`location: ${error.message}`);
  return data;
}

/** The communities a contact or a location is linked to, by name. */
export async function linkedTo(
  table: "community_contacts" | "community_locations",
  id: string,
): Promise<Array<{ id: string; name: string }>> {
  const read = async (db: WsClient) => {
    const { data, error } =
      table === "community_contacts"
        ? await db.from(table).select("communities(id, name)").eq("contact_id", id)
        : await db.from(table).select("communities(id, name)").eq("location_id", id);
    if (error) throw new Error(`${table}: ${error.message}`);
    return data.flatMap((r) => (r.communities ? [r.communities] : []));
  };
  const own = await read(await authClient());
  return own.length || table !== "community_contacts" ? own : read(guest());
}

/** A community a shared record stands for, as a flag and a name need it. */
export type Represented = { id: string; name: string; country: string; area: string };

/**
 * Every contact with the communities each answers for, by name, for the list of them all. This and
 * the places and locations are read once a request, so a view's list and its count share one read.
 */
export const contactsEverywhere = cache(
  async (): Promise<Array<Contact & { communities: Represented[] }>> => {
    const db = await authClient();
    const [own, shown] = await Promise.all([
      db
        .from("contacts")
        .select("*, community_contacts(communities(id, name, country, area))")
        .order("name"),
      guest()
        .from("contacts")
        .select(`${GUEST_CONTACT}, community_contacts(communities(id, name, country, area))`)
        .order("short_name"),
    ]);
    if (own.error) throw new Error(`contacts: ${own.error.message}`);
    if (shown.error) throw new Error(`contacts: ${shown.error.message}`);
    const linked = (rows: Array<{ communities: Represented | null }>) =>
      rows.flatMap((r) => (r.communities ? [r.communities] : []));
    const mine = new Set(own.data.map((t) => t.id));
    return [
      ...own.data.map(({ community_contacts, ...t }) => ({
        ...t,
        communities: linked(community_contacts),
      })),
      ...shown.data
        .filter((t) => !mine.has(t.id))
        .map(({ community_contacts, ...t }) => ({
          ...asContact(t),
          communities: linked(community_contacts),
        })),
    ].sort((a, b) => a.name.localeCompare(b.name));
  },
);

/** Every location with the communities that gather at it, for the list of them all. */
export const locationsEverywhere = cache(
  async (): Promise<Array<Location & { communities: Represented[] }>> => {
    const db = await authClient();
    const { data, error } = await db
      .from("locations")
      .select("*, community_locations(communities(id, name, country, area))")
      .order("name");
    if (error) throw new Error(`locations: ${error.message}`);
    return data.map(({ community_locations, ...l }) => ({
      ...l,
      communities: community_locations.flatMap((r) => (r.communities ? [r.communities] : [])),
    }));
  },
);

/** How many contacts each community has, for the table. */
export async function contactCounts(): Promise<Record<string, number>> {
  const db = await authClient();
  const [own, shown] = await Promise.all([
    db.from("community_contacts").select("community_id"),
    guest().from("community_contacts").select("community_id"),
  ]);
  if (own.error) throw new Error(`contacts: ${own.error.message}`);
  if (shown.error) throw new Error(`contacts: ${shown.error.message}`);
  const count = (rows: Array<{ community_id: string }>) => {
    const counts: Record<string, number> = {};
    for (const c of rows) counts[c.community_id] = (counts[c.community_id] ?? 0) + 1;
    return counts;
  };
  // A community the viewer's own read misses is counted as a guest counts it.
  return { ...count(shown.data), ...count(own.data) };
}

export async function onlineCommunities(): Promise<Online[]> {
  const db = await authClient();
  const { data, error } = await db
    .from("online_communities")
    .select("*")
    .order("position")
    .order("name");
  if (error) throw new Error(`online communities: ${error.message}`);
  return data;
}

/** The people to ask for a group by invite. */
export async function onlineContactsOf(online: string): Promise<Contact[]> {
  const db = await authClient();
  const { data, error } = await db
    .from("online_community_contacts")
    .select("position, contacts(*)")
    .eq("online_id", online)
    .order("position");
  if (error) throw new Error(`online contacts: ${error.message}`);
  const own = data.flatMap((r) => (r.contacts ? [r.contacts] : []));
  if (own.length) return own;
  const shown = await guest()
    .from("online_community_contacts")
    .select(`position, contacts(${GUEST_CONTACT})`)
    .eq("online_id", online)
    .order("position");
  if (shown.error) throw new Error(`online contacts: ${shown.error.message}`);
  return shown.data.flatMap((r) => (r.contacts ? [asContact(r.contacts)] : []));
}

export async function onlineCommunity(id: string): Promise<Online | null> {
  const db = await authClient();
  const { data, error } = await db
    .from("online_communities")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`online community: ${error.message}`);
  return data;
}

/**
 * Every vicinity, in its order: each is in use, since one no community names is removed. Read once
 * a request, so the Vicinities view's list and its count share one read.
 */
export const allVicinities = cache(async (): Promise<Vicinity[]> => {
  const db = await authClient();
  const { data, error } = await db
    .from("community_vicinities")
    .select("*")
    .order("position")
    .order("id");
  if (error) throw new Error(`vicinities: ${error.message}`);
  return data;
});
