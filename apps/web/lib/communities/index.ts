import "server-only";

import { createWsClient, type Row, type WsClient } from "@ws/db";
import { dateAt } from "@ws/practices";
import { revalidateTag, unstable_cache } from "next/cache";
import { cache } from "react";
import { serverSupabaseEnv, supabaseEnv } from "../auth/env";
import { timedFetch } from "../db-fetch";
import { zoneAt } from "../practices/zone";
import { type Area, areasInOrder } from "./areas";
import { aliasesOf } from "./labels";
import { byOrder } from "./time";

/** Every cached public read of the communities carries this tag; a dashboard save marks it stale. */
export const CACHE_TAG = "communities";
const HOUR = 60 * 60;

export type Community = Row<"communities">;
export type Meetup = Row<"community_meetups">;
export type MeetupKind = Row<"community_meetup_kinds">;
export type Location = Row<"locations">;
/**
 * A contact as a public page reads it: the short name and the public ways to reach them. The full
 * name is not readable without a sign-in, so a public read names its columns and never asks for `*`.
 */
export type Contact = Pick<
  Row<"contacts">,
  "id" | "short_name" | "phone" | "email" | "instagram" | "discord"
>;
export type Online = Row<"online_communities">;

/** A public page reads with the publishable key alone, so row security shows only what is published. */
let client: WsClient | null = null;
const db = () => (client ??= createWsClient({ ...serverSupabaseEnv(), fetch: timedFetch }));
const key = () => supabaseEnv().url;

/**
 * What the dashboard calls once a community, a location, a contact or a group changes. The reads
 * expire at once, so the next visitor reads the change rather than the old page while it refreshes.
 */
export const refreshCommunities = () => revalidateTag(CACHE_TAG, { expire: 0 });

/** A gathering as a public page reads it: the row, where it is, and what its kind is called. */
export type PublicMeetup = Meetup & { location: Location | null; kindTitle: string };

export interface PublicCommunity extends Community {
  /**
   * Every gathering, in the order they fall: the weekly ones by day and time, then the dated ones
   * by date, a dated one gone once its day has passed on the community's clock. Each is its own
   * row with its own place, so two on one day can part later.
   */
  meetups: PublicMeetup[];
  /** How many people it lists with a way to reach them, as its page shows them. */
  contactCount: number;
  /** How many places it lists, where it gathers or not. */
  locationCount: number;
}

/** The areas of the world, in the page's order, read as the rest of the communities are. */
async function readAreas(): Promise<Area[]> {
  const { data, error } = await db()
    .from("community_areas")
    .select("id, title, position, countries")
    .order("position")
    .order("id");
  if (error) throw new Error(`areas: ${error.message}`);
  return data;
}

export const communityAreas = cache(() =>
  unstable_cache(readAreas, ["community-areas", key()], { revalidate: HOUR, tags: [CACHE_TAG] })(),
);

/** A wider place two or more communities share, as `community_vicinities` holds it. */
export type Vicinity = Row<"community_vicinities">;

/** The vicinities, in their order. */
async function readVicinities(): Promise<Vicinity[]> {
  const { data, error } = await db()
    .from("community_vicinities")
    .select("id, title, position, image_url")
    .order("position")
    .order("id");
  if (error) throw new Error(`vicinities: ${error.message}`);
  return data;
}

export const communityVicinities = cache(() =>
  unstable_cache(readVicinities, ["community-vicinities", key()], {
    revalidate: HOUR,
    tags: [CACHE_TAG],
  })(),
);

/** The kinds of gathering, in their order. */
async function readKinds(): Promise<MeetupKind[]> {
  const { data, error } = await db()
    .from("community_meetup_kinds")
    .select("*")
    .order("position")
    .order("id");
  if (error) throw new Error(`kinds: ${error.message}`);
  return data;
}

/**
 * A community's clock: the zone it keeps, else the one at its coordinates, as Practices finds a
 * city's (the Maps key is not allowed the Time Zone API, so none is kept today). Empty when unknown.
 * Boundaries missing from the build throw rather than leave every zone empty, so the smoke test
 * of the directory fails on them.
 */
function zoneOf(c: Pick<Community, "time_zone" | "latitude" | "longitude">): string {
  if (c.time_zone || c.latitude === null || c.longitude === null) return c.time_zone;
  return zoneAt(c.latitude, c.longitude) ?? "";
}

/** The published communities with their meetups, `only` one of them where named. */
async function readPublished(only?: string): Promise<PublicCommunity[]> {
  let query = db()
    .from("communities")
    .select(
      "*, community_meetups(*, locations(*)), community_contacts(contacts(phone, email, instagram, discord)), community_locations(location_id)",
    )
    .eq("published", true);
  if (only) query = query.eq("id", only);
  const [{ data, error }, kinds] = await Promise.all([
    query
      .order("position")
      .order("name")
      .order("on_date", { referencedTable: "community_meetups", nullsFirst: true })
      .order("weekday", { referencedTable: "community_meetups" })
      .order("starts_at", { referencedTable: "community_meetups" })
      .order("id", { referencedTable: "community_meetups" }),
    readKinds(),
  ]);
  if (error) throw new Error(`communities: ${error.message}`);
  const now = new Date();
  return data.map(({ community_meetups, community_contacts, community_locations, ...c }) => {
    const zone = zoneOf(c);
    // A dated gathering is kept until its day has passed where the community is.
    const today = zone ? dateAt(now, zone) : now.toISOString().slice(0, 10);
    return {
      ...c,
      time_zone: zone,
      contactCount: community_contacts.filter(
        (l) =>
          l.contacts &&
          (l.contacts.phone || l.contacts.email || l.contacts.instagram || l.contacts.discord),
      ).length,
      locationCount: community_locations.length,
      meetups: community_meetups
        .filter((m) => m.repeat !== "once" || (m.on_date !== null && m.on_date >= today))
        .sort(byOrder)
        .map(({ locations, ...m }) => ({
          ...m,
          location: locations,
          kindTitle: kinds.find((k) => k.id === m.kind)?.title ?? m.kind,
        })),
    };
  });
}

export const publishedCommunities = cache(() =>
  unstable_cache(async (): Promise<PublicCommunity[]> => readPublished(), ["communities", key()], {
    revalidate: HOUR,
    tags: [CACHE_TAG],
  })(),
);

/**
 * The areas that hold a published community, in the page's order: the ones with a page of their
 * own (an area holding none is turned away), for a list of ways in, as the navbar's panel is.
 */
export const listedAreas = cache(async (): Promise<Area[]> => {
  const [areas, all] = await Promise.all([communityAreas(), publishedCommunities()]);
  return areasInOrder(areas).filter((a) => all.some((c) => c.area === a.id));
});

export interface CommunityPage extends PublicCommunity {
  locations: Location[];
  contacts: Contact[];
  online: Array<Online & { contacts: Contact[] }>;
}

/**
 * A published community's places and people, cached by id once the id is known to be published.
 * Nothing sets a link's position yet, so each is ordered by its id after it, the order the
 * dashboard shows, rather than as the database happens to return equal positions.
 */
const communityDetails = (id: string) =>
  unstable_cache(
    async (): Promise<Pick<CommunityPage, "locations" | "contacts">> => {
      const [locations, contacts] = await Promise.all([
        db()
          .from("community_locations")
          .select("position, locations(*)")
          .eq("community_id", id)
          .order("position")
          .order("location_id"),
        db()
          .from("community_contacts")
          .select("position, contacts(id, short_name, phone, email, instagram, discord)")
          .eq("community_id", id)
          .order("position")
          .order("contact_id"),
      ]);
      if (locations.error) throw new Error(`community: ${locations.error.message}`);
      if (contacts.error) throw new Error(`community: ${contacts.error.message}`);
      return {
        locations: locations.data.flatMap((r) => (r.locations ? [r.locations] : [])),
        contacts: contacts.data.flatMap((r) => (r.contacts ? [r.contacts] : [])),
      };
    },
    ["community-details", key(), id],
    { revalidate: HOUR, tags: [CACHE_TAG] },
  )();

/**
 * One published community with everything its page shows; null when there is none by that id. The
 * cached list answers first, so an id that names nothing writes no cache entry of its own. Each
 * group online carries its own people to ask.
 */
export const publishedCommunity = cache(async (id: string): Promise<CommunityPage | null> => {
  // One the kept list lacks is read once as it stands: a community published outside the
  // dashboard (a prod:run, Studio) would otherwise answer "not found", titled "Community", until
  // the list's hour was up.
  const c = (await publishedCommunities()).find((x) => x.id === id) ?? (await readPublished(id))[0];
  if (!c) return null;
  const [details, online] = await Promise.all([communityDetails(id), publishedOnline()]);
  return { ...c, ...details, online: online.filter((g) => g.community_id === id) };
});

/**
 * The id of the published community that answers to `id` as one of its other ids (an id it had
 * before a change, or one added), so the old address can be sent on to its own; null where none
 * does. Read from the cached list alone, which a dashboard save marks stale.
 */
export const communityByAlias = cache(
  async (id: string): Promise<string | null> =>
    (await publishedCommunities()).find((c) => aliasesOf(c).includes(id))?.id ?? null,
);

/** The published groups online with the public people to ask, where a group is by invite. */
export const publishedOnline = cache(() =>
  unstable_cache(
    async (): Promise<Array<Online & { contacts: Contact[] }>> => {
      const [groups, asks] = await Promise.all([
        db()
          .from("online_communities")
          .select("*")
          .eq("published", true)
          .order("position")
          .order("name"),
        db()
          .from("online_community_contacts")
          .select("online_id, position, contacts(id, short_name, phone, email, instagram, discord)")
          .order("position")
          .order("contact_id"),
      ]);
      if (groups.error) throw new Error(`online: ${groups.error.message}`);
      if (asks.error) throw new Error(`online contacts: ${asks.error.message}`);
      return groups.data.map((g) => ({
        ...g,
        contacts: asks.data.flatMap((r) =>
          r.online_id === g.id && r.contacts ? [r.contacts] : [],
        ),
      }));
    },
    ["online-communities", key()],
    { revalidate: HOUR, tags: [CACHE_TAG] },
  )(),
);
