import "server-only";

import { authClient } from "../../../../lib/auth/server";
import { communityAreas } from "../../../../lib/communities";
import { type Area, areaTitle } from "../../../../lib/communities/areas";
import { countryName, WEEKDAYS } from "../../../../lib/communities/time";
import { changedBy } from "../../../../lib/dashboard/profiles";

/** A value as the log keeps it: the generated `Json`, which the package does not export. */
type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

/** How many edits a community's sheet lists, the latest first. */
export const HISTORY = 30;

/** One logged change to one column (or one whole row, made or removed), as the log keeps it. */
interface Change {
  id: string;
  table_name: string;
  row_key: Json;
  operation: string;
  column_name: string;
  old_value: Json;
  new_value: Json;
  changed_at: string;
  actor: string;
  actor_name: string;
  actor_label: string;
  actor_role: string;
  subject: string;
}

/** One edit: the changes one save made to one row at once, said in words, and whether it can go back. */
export interface Edit {
  /** The first change's id, by which a revert names the edit. */
  id: string;
  what: string;
  by: string;
  at: string;
  revertible: boolean;
}

/**
 * The fields each table's save function takes back, so a revert of them is a save like any other.
 * What a save sets alongside (the coordinates, place and time zone of an address) goes back with
 * it, unnamed.
 */
const REVERTS: Record<string, readonly string[]> = {
  communities: [
    "name",
    "description",
    "address",
    "locality",
    "region",
    "country",
    "latitude",
    "longitude",
    "place_id",
    "time_zone",
    "position",
    "area",
    "vicinity",
    "image_url",
    "published",
  ],
  community_meetups: [
    "location_id",
    "weekday",
    "starts_at",
    "ends_at",
    "notes",
    "kind",
    "on_date",
    "url",
    "sun",
  ],
  contacts: ["name", "phone", "email", "instagram", "discord"],
  locations: ["name", "address", "latitude", "longitude", "place_id", "notes"],
};

/** A field's name as the sheet says it; one that goes with another (an address's coordinates) has none. */
const LABEL: Record<string, string> = {
  name: "Name",
  description: "Description",
  address: "Address",
  locality: "City",
  region: "State",
  country: "Country",
  area: "Area",
  image_url: "Picture",
  aliases: "Other IDs",
  position: "Order",
  location_id: "Place",
  kind: "Kind",
  on_date: "Date",
  weekday: "Day",
  starts_at: "Starts",
  ends_at: "Ends",
  url: "Link",
  sun: "Start by the sun",
  notes: "Notes",
  phone: "Phone",
  email: "Email",
  instagram: "Instagram",
  discord: "Discord",
};

/** A value that holds nothing: none, no words, or a list with no members. */
const empty = (v: Json) => v === null || v === "" || (Array.isArray(v) && v.length === 0);

/** A value as words: nothing for an empty one, a day by name, a time to the minute, a country by name. */
function shown(column: string, value: Json, areas: readonly Area[]): string {
  if (empty(value)) return "nothing";
  // A list (a community's other ids) as its members, each as it is kept.
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (column === "weekday" && typeof value === "number") return WEEKDAYS[value] ?? String(value);
  if (column === "kind" && typeof value === "string") return value.replaceAll("_", " ");
  if ((column === "starts_at" || column === "ends_at") && typeof value === "string")
    return value.slice(0, 5);
  if (column === "country" && typeof value === "string") return countryName(value);
  if (column === "area" && typeof value === "string") return areaTitle(value, areas);
  if (column === "image_url") return "a picture";
  if (column === "location_id") return "another place";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 48 ? `${text.slice(0, 47)}…` : text;
}

const keyOf = (c: Change) => `${c.table_name} ${JSON.stringify(c.row_key)}`;
/** A link's place moving: a reorder, which moves every link it touches at once. */
const reorder = (c: Change) =>
  c.operation === "update" &&
  (c.table_name === "community_contacts" || c.table_name === "community_locations");
/** One save's changes: a reorder is one edit across the links it moved, else one row's. */
const editOf = (c: Change) =>
  reorder(c)
    ? `${c.table_name} ${c.changed_at} reorder`
    : `${keyOf(c)} ${c.changed_at} ${c.operation}`;

/** A field as a sentence names it: "phone", "start time", "picture". */
const NOUN: Record<string, string> = {
  image_url: "picture",
  location_id: "meeting place",
  starts_at: "start time",
  ends_at: "end time",
  url: "link to join",
  sun: "start by the sun",
  position: "place in the order",
  aliases: "other IDs",
  instagram: "Instagram",
  discord: "Discord",
};
const nounOf = (column: string) => NOUN[column] ?? (LABEL[column] ?? column).toLowerCase();

/**
 * One field's change as a sentence that says what happened, never "nothing to": a value given
 * where there was none is set, one cleared is removed, a name changed is a rename, and anything
 * else is changed to its new value. `owner` is whose field it is: "the community's", "the
 * meetup's", "Sarim A.'s".
 */
function sentence(c: Change, owner: string, areas: readonly Area[]): string {
  const noun = nounOf(c.column_name);
  if (c.column_name === "image_url")
    return empty(c.old_value)
      ? `Set ${owner} picture`
      : empty(c.new_value)
        ? `Removed ${owner} picture`
        : `Changed ${owner} picture`;
  if (c.column_name === "location_id") return `Changed ${owner} meeting place`;
  if (empty(c.new_value)) return `Removed ${owner} ${noun}`;
  const next = shown(c.column_name, c.new_value, areas);
  if (empty(c.old_value)) return `Set ${owner} ${noun} to ${next}`;
  if (c.column_name === "name") return `Renamed ${shown("name", c.old_value, areas)} to ${next}`;
  return `Changed ${owner} ${noun} to ${next}`;
}

/** An edit's changes as one sentence: "Set Sarim A.'s email to …", "Added Amina Y. as a contact". */
function say(changes: Change[], areas: readonly Area[]): string {
  const [first] = changes;
  if (!first) return "";
  const contact = first.table_name.includes("contact");
  const who = first.subject || null;
  const { table_name: table, operation: op } = first;
  if (op === "update" && table === "community_contacts") return "Reordered the contacts";
  if (op === "update" && table === "community_locations") return "Reordered the locations";
  if (table === "community_contacts")
    return op === "insert"
      ? `Added ${who ?? "a contact"} as a contact`
      : who
        ? `Took ${who} off the contacts`
        : "Took off a contact since removed";
  if (table === "community_locations")
    return op === "insert"
      ? `Added ${who ?? "a location"} as a location`
      : who
        ? `Took ${who} off the locations`
        : "Took off a location since removed";
  if (op !== "update")
    return table === "communities"
      ? op === "insert"
        ? "Added the community"
        : "Removed the community"
      : table === "community_meetups"
        ? op === "insert"
          ? "Added a gathering"
          : "Removed a gathering"
        : `${op === "insert" ? "Added" : "Removed"} ${who ?? (contact ? "a contact" : "a location")}`;
  const published = changes.find((c) => c.column_name === "published");
  if (published && changes.length === 1)
    return published.new_value === true ? "Published the community" : "Unpublished the community";
  const owner =
    table === "communities"
      ? "the community's"
      : table === "community_meetups"
        ? "the gathering's"
        : `${who ?? (contact ? "a contact" : "a location")}'s`;
  // An address carries its place with it; the address alone says the edit.
  const named = changes.some((c) => c.column_name === "address")
    ? changes.filter((c) => c.column_name === "address")
    : changes.filter((c) => LABEL[c.column_name]);
  // Coordinates alone, with no field a person names, are the place moving on the map.
  if (!named.length)
    return table === "communities"
      ? "Moved the community on the map"
      : `Moved ${who ?? "a location"} on the map`;
  return named
    .map((c, i) => {
      const line = sentence(c, owner, areas);
      return i === 0 ? line : `${line.charAt(0).toLowerCase()}${line.slice(1)}`;
    })
    .join("; ");
}

/** Who made a change, by the rule every log uses, with the name the history read beside it. */
const byOf = (c: Change) =>
  changedBy(c, c.actor && c.actor_name ? { [c.actor]: c.actor_name } : {});

/** The community's logged changes, newest first, or nothing where the viewer may not read them. */
async function changesOf(community: string, rows = HISTORY * 4): Promise<Change[]> {
  const db = await authClient();
  const { data, error } = await db.rpc("community_history", {
    p_community: community,
    p_max_rows: rows,
  });
  return error ? [] : (data as Change[]);
}

/**
 * The changes gathered into edits, newest first. An edit can go back while it still stands: an
 * edit to fields is the latest to each of them, and every one is a field its save takes back; a
 * contact or a location taken on or off is the latest for that link, while the contact or location
 * itself is still there (the log names it; one since removed has no name, and its link cannot be
 * made again). Making or removing a whole community, meetup, contact or location does not go back
 * here, nor does a reorder.
 */
function gather(changes: Change[]) {
  const latest = new Map<string, string>();
  for (const c of changes) {
    // A reorder leaves a link as it was, so the taking on or off before it can still go back.
    if (reorder(c)) continue;
    const field = `${keyOf(c)} ${c.column_name ?? ""}`;
    if (!latest.has(field)) latest.set(field, editOf(c));
    if (!latest.has(keyOf(c))) latest.set(keyOf(c), editOf(c));
  }
  const edits = new Map<string, Change[]>();
  for (const c of changes) edits.set(editOf(c), [...(edits.get(editOf(c)) ?? []), c]);
  return [...edits.entries()].map(([key, group]) => {
    const first = group[0] as Change;
    const table = first.table_name;
    const link = table === "community_contacts" || table === "community_locations";
    const fields = REVERTS[table];
    const revertible = link
      ? !reorder(first) && latest.get(keyOf(first)) === key && Boolean(first.subject)
      : first.operation === "update" &&
        Boolean(fields) &&
        group.every(
          (c) =>
            fields?.includes(c.column_name) && latest.get(`${keyOf(c)} ${c.column_name}`) === key,
        );
    return { key, group, revertible };
  });
}

/** A community's edits for its sheet, the latest HISTORY. */
export async function historyOf(community: string): Promise<Edit[]> {
  const [changes, areas] = await Promise.all([changesOf(community), communityAreas()]);
  return gather(changes)
    .slice(0, HISTORY)
    .map(({ group, revertible }) => {
      const first = group[0] as Change;
      return {
        id: first.id,
        what: say(group, areas),
        by: byOf(first),
        at: first.changed_at,
        revertible,
      };
    });
}

/** What an edit needs to go back: the save or link that undoes it, with its arguments. */
export type Undo =
  | { fn: "save_community"; args: { p_id: string; p_patch: Json } }
  | { fn: "save_meetup"; args: { p_id: string; p_community: string; p_patch: Json } }
  | { fn: "save_contact"; args: { p_id: string; p_community: string; p_patch: Json } }
  | { fn: "save_location"; args: { p_id: string; p_community: string; p_patch: Json } }
  | { fn: "link_contact" | "unlink_contact"; args: { p_community: string; p_contact: string } }
  | {
      fn: "link_location" | "unlink_location";
      args: { p_community: string; p_location: string };
    };

/**
 * An edit to take back, as `revert_community_edit` takes it: the row it touched, what it left
 * there, which the database compares under a lock before it undoes anything, and the undo.
 */
export type Reversal = Undo & {
  table: string;
  key: Record<string, Json>;
  expect: Record<string, Json>;
};

/**
 * The undo for one of a community's edits, named by its first change, or null where it cannot go
 * back (it is not the community's, it no longer stands, or it is not an edit that goes back). The
 * edit is read again here rather than trusted from the page.
 */
export async function undoOf(community: string, id: string): Promise<Reversal | null> {
  const found = gather(await changesOf(community)).find((e) => (e.group[0] as Change).id === id);
  if (!found?.revertible) return null;
  const first = found.group[0] as Change;
  const key = (first.row_key ?? {}) as Record<string, Json>;
  const expect = Object.fromEntries(
    found.group.flatMap((c) => (c.column_name ? [[c.column_name, c.new_value]] : [])),
  ) as Record<string, Json>;
  const undo = undoFor(first, key, community, found.group);
  return undo ? { ...undo, table: first.table_name, key, expect } : null;
}

function undoFor(
  first: Change,
  key: Record<string, Json>,
  community: string,
  group: readonly Change[],
): Undo | null {
  const patch = Object.fromEntries(group.map((c) => [c.column_name, c.old_value]));
  switch (first.table_name) {
    case "communities":
      return { fn: "save_community", args: { p_id: community, p_patch: patch } };
    case "community_meetups":
      return {
        fn: "save_meetup",
        args: { p_id: String(key.id), p_community: community, p_patch: patch },
      };
    case "contacts":
      return {
        fn: "save_contact",
        args: { p_id: String(key.id), p_community: "", p_patch: patch },
      };
    case "locations":
      return {
        fn: "save_location",
        args: { p_id: String(key.id), p_community: "", p_patch: patch },
      };
    case "community_contacts":
      return {
        fn: first.operation === "insert" ? "unlink_contact" : "link_contact",
        args: { p_community: community, p_contact: String(key.contact_id) },
      };
    case "community_locations":
      return {
        fn: first.operation === "insert" ? "unlink_location" : "link_location",
        args: { p_community: community, p_location: String(key.location_id) },
      };
    default:
      return null;
  }
}
