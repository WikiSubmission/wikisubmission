import type { Row } from "@ws/db";
import { phoneKept } from "../../../../lib/communities/phones";
import { clock, isRepeat, isSun, NTHS, SUN_OFFSET_MAX } from "../../../../lib/communities/time";
import type { RecordField } from "../../_frame/record-facts";
import { suggestAddresses } from "./actions/locations";

export type Community = Row<"communities">;
export type Meetup = Row<"community_meetups">;
/** A person to reach. */
export type Contact = Row<"contacts">;
export type Location = Row<"locations">;
export type Online = Row<"online_communities">;

/** What an address field says until one of Google's suggestions is chosen. */
export const CHOOSE_ADDRESS = "Choose an address from the list.";

/** A gathering whose end is not after its start, as the action and the database both refuse it. */
export const ENDS_BEFORE_START = "It ends before it starts.";

/** A gathering's Where holding words no suggestion matched, said on save: it may also be left empty. */
export const CHOOSE_WHERE = "Choose an address from the list, or leave it empty.";

/**
 * Whether an address field holds an address Google suggested, rather than words typed: only such
 * a one is resolved to its coordinates and saved. The mark is `PLACE_MARK` of `lib/geocode.ts`,
 * which is the server's alone.
 */
export const isChosenAddress = (value: string) => value.startsWith("pid:");

/**
 * An address field: the places Google suggests as it is typed, or the words typed; with
 * `chosenOnly`, Save waits for a suggestion to be chosen.
 */
const address = (placeholder: string, chosenOnly = false) =>
  ({
    kind: "suggest",
    placeholder,
    suggest: suggestAddresses,
    ...(chosenOnly ? { accepts: isChosenAddress, hint: CHOOSE_ADDRESS } : {}),
  }) as const;

const atMost = (max: number) => (next: string) =>
  next.length > max ? `At most ${max} characters.` : null;

export { WEEKDAYS } from "../../../../lib/communities/time";

/** The platforms a group lives on, each with its mark; the value is the brand's id. */
export const PLATFORMS = [
  { value: "discord", label: "Discord" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "facebook", label: "Facebook" },
  { value: "reddit", label: "Reddit" },
] as const;
export type Platform = (typeof PLATFORMS)[number]["value"];
export const platformLabel = (p: string) => PLATFORMS.find((x) => x.value === p)?.label ?? p;
export const isPlatform = (p: string): p is Platform => PLATFORMS.some((x) => x.value === p);

export const ACCESS = [
  { value: "public", label: "Public" },
  { value: "invite", label: "Invite only" },
] as const;
const accessLabel = (a: string) => ACCESS.find((x) => x.value === a)?.label ?? a;

/** A wider place communities share, as the dashboard keeps it. */
export type Vicinity = Row<"community_vicinities">;

/** A vicinity's one fact: its name, as the pages say it. */
export const VICINITY_FIELDS: ReadonlyArray<RecordField<Vicinity>> = [
  {
    key: "title",
    label: "Name",
    value: (v) => v.title,
    edit: {
      field: { kind: "text", maxLength: 60, placeholder: "Greater Toronto" },
      check: (n) => (!n.trim() ? "A name." : atMost(60)(n)),
    },
  },
];

/** What a community is: its name and its place. The address, once saved, is placed again. */
export const COMMUNITY_FIELDS: ReadonlyArray<RecordField<Community>> = [
  {
    key: "name",
    label: "Name",
    value: (c) => c.name,
    edit: { field: { kind: "text", maxLength: 80 }, check: atMost(80) },
  },
  {
    key: "address",
    label: "Place",
    value: (c) => c.address,
    shown: (c) => c.address || "Not placed yet",
    edit: { field: address("A city, a county, a neighborhood") },
  },
  // The areas are rows the sheet hands in as the choices; the id stands until then.
  {
    key: "area",
    label: "Area",
    value: (c) => c.area,
    shown: (c) => c.area || "Elsewhere",
    edit: { field: { kind: "choice", options: [] } },
  },
  {
    key: "description",
    label: "About",
    value: (c) => c.description,
    shown: (c) => c.description || "Not given",
    edit: { field: { kind: "paragraph", maxLength: 1000 }, check: atMost(1000) },
  },
  { key: "id", label: "ID", value: (c) => c.id, scrolls: true },
];

const time = (t: string | null) => (t ? t.slice(0, 5) : "");

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * One gathering's facts that are a field each: its name, its times on the clock, its link and its
 * notes. When it falls, its time (a clock's, or by the sun), where and its tags are drawn on
 * their own (`gathering-fields.tsx`), since each is more than one field or a row of chips; the
 * two times stay here for the app's editor, which sets each alone. Nothing set leaves the public
 * page to the contacts and the community's place.
 */
export const MEETUP_FIELDS: ReadonlyArray<RecordField<Meetup>> = [
  {
    key: "name",
    label: "Name",
    value: (m) => m.name,
    missing: (m) => !m.name,
    edit: {
      field: { kind: "text", maxLength: 60, placeholder: "Friday prayer, Study circle" },
      check: (n) => (!n.trim() ? "A name." : atMost(60)(n)),
    },
  },
  {
    key: "starts_at",
    label: "Starts",
    value: (m) => time(m.starts_at),
    shown: (m) => clock(m.starts_at),
    edit: {
      field: { kind: "time" },
      check: (n) => (HHMM.test(n) ? null : "A time, as 1:00 PM."),
    },
  },
  {
    key: "ends_at",
    label: "Ends",
    value: (m) => time(m.ends_at),
    shown: (m) => clock(m.ends_at) || "Not set",
    edit: {
      field: { kind: "time", optional: true },
      check: (n) => (!n || HHMM.test(n) ? null : "A time, as 3:00 PM."),
    },
  },
  // Where it meets online: the link to join, https, as the database holds it. A link typed
  // without its scheme takes https (`websiteKept`), before this check.
  {
    key: "url",
    label: "Link",
    value: (m) => m.url ?? "",
    shown: (m) => m.url ?? "None",
    edit: {
      field: { kind: "text", maxLength: 300, placeholder: "https://" },
      check: (n) =>
        !n || (n.length <= 300 && /^https:\/\/[^\s"<>]+$/.test(n))
          ? null
          : "A link to join, starting with https://.",
    },
  },
  {
    key: "notes",
    label: "Notes",
    value: (m) => m.notes,
    shown: (m) => m.notes || "None",
    edit: { field: { kind: "paragraph", maxLength: 500 }, check: atMost(500) },
  },
];

/**
 * A gathering's time, as its fields hold it: a start and an optional end on the clock, or a start
 * counted from sunrise or sunset at the community's place, so many minutes before or after.
 */
export interface TimeDraft {
  /** On the clock, or the event of the sun the start is counted from. */
  by: string;
  starts: string;
  ends: string;
  /** Minutes from the event, as typed, and which side of it. */
  minutes: string;
  side: string;
}

/** A new gathering's time: one in the afternoon, and an hour before the event once by the sun. */
export const FRESH_TIME: TimeDraft = {
  by: "clock",
  starts: "13:00",
  ends: "",
  minutes: "60",
  side: "before",
};

/** A gathering's time as its fields open on it. */
export const timeOf = (m: Meetup): TimeDraft => ({
  by: m.sun ?? "clock",
  starts: time(m.starts_at),
  ends: time(m.ends_at),
  minutes: m.sun ? String(Math.abs(m.sun_offset ?? 0)) : FRESH_TIME.minutes,
  side: (m.sun_offset ?? -1) > 0 ? "after" : "before",
});

/**
 * The save's patch for a time, or what is wrong with it. On the clock: the start, the end (or
 * none) and no event of the sun. By the sun: the event and the minutes from it, below zero
 * before; the action adds the clock time that comes to today, for a reader that knows no sun.
 */
export function timePatch(
  t: TimeDraft,
): { patch: Record<string, string | number> } | { error: string } {
  if (t.by === "clock") {
    if (!HHMM.test(t.starts)) return { error: "A time, as 1:00 PM." };
    if (t.ends && !HHMM.test(t.ends)) return { error: "A time, as 3:00 PM." };
    if (t.ends && t.ends <= t.starts) return { error: ENDS_BEFORE_START };
    return { patch: { starts_at: t.starts, ends_at: t.ends, sun: "" } };
  }
  if (!isSun(t.by)) return { error: "A time, or sunrise or sunset." };
  const minutes = /^\d{1,3}$/.test(t.minutes.trim()) ? Number(t.minutes) : Number.NaN;
  if (!(minutes >= 0 && minutes <= SUN_OFFSET_MAX))
    return { error: `Minutes, from 0 to ${SUN_OFFSET_MAX}.` };
  if (t.side !== "before" && t.side !== "after") return { error: "Before or after." };
  return { patch: { sun: t.by, sun_offset: t.side === "before" ? -minutes : minutes } };
}

/** When a gathering falls, as its fields hold it: the repeat and what that repeat needs. */
export interface WhenDraft {
  repeat: string;
  /** A day of the week, 0 to 6, Sunday first, for a weekly or a monthly gathering. */
  weekday: string;
  /** The one date of a single gathering. */
  on_date: string;
  /** Which of the month's weekdays, for a monthly one: 1 to 4, or -1. */
  nth: string;
  /** The first of an every-other-week gathering, which gives its day. */
  from_date: string;
}

/** A gathering's schedule as its fields open on it. */
export const whenOf = (m: Meetup): WhenDraft => ({
  repeat: m.repeat,
  weekday: String(m.weekday),
  on_date: m.on_date ?? "",
  nth: m.nth === null ? "1" : String(m.nth),
  from_date: m.from_date ?? "",
});

/**
 * The save's patch for a schedule, or what is missing: each repeat sends what it uses and clears
 * the date that would otherwise pin the day (a first date left from every other week), and the
 * database lets go of the rest.
 */
export function whenPatch(
  w: WhenDraft,
): { patch: Record<string, string | number> } | { error: string } {
  if (!isRepeat(w.repeat)) return { error: "How it repeats." };
  if (w.repeat === "once")
    return DATE.test(w.on_date)
      ? { patch: { repeat: "once", on_date: w.on_date } }
      : { error: "A date." };
  // Every day needs nothing more; the day the row keeps is the one it had.
  if (w.repeat === "daily") return { patch: { repeat: "daily", from_date: "" } };
  if (w.repeat === "fortnightly")
    return DATE.test(w.from_date)
      ? { patch: { repeat: "fortnightly", from_date: w.from_date } }
      : { error: "The first date." };
  if (!/^[0-6]$/.test(w.weekday)) return { error: "A day of the week." };
  if (w.repeat === "monthly") {
    if (!NTHS.some((n) => String(n.value) === w.nth))
      return { error: "Which of the month's days." };
    return {
      patch: { repeat: "monthly", weekday: Number(w.weekday), nth: Number(w.nth), from_date: "" },
    };
  }
  return { patch: { repeat: "weekly", weekday: Number(w.weekday), from_date: "" } };
}

/** At most eight tags, each one to thirty characters with no comma, each once whatever its case. */
export const TAG_MAX = 8;
export function tagsRefused(tags: readonly string[]): string | null {
  if (tags.length > TAG_MAX) return `At most ${TAG_MAX} tags.`;
  if (tags.some((t) => !t.trim() || t.length > 30)) return "A tag is 1 to 30 characters.";
  if (tags.some((t) => t.includes(","))) return "A tag has no comma.";
  if (new Set(tags.map((t) => t.toLowerCase())).size !== tags.length) return "Each tag once.";
  return null;
}

/** A tag as it is kept: trimmed, its runs of space made one. */
export const tagKept = (raw: string) => raw.trim().replace(/\s+/g, " ");

/** Tags sent from a page, each as it is kept, or why they are refused: a gathering's or a group's. */
export function tagsFrom(raw: unknown): { tags: string[] } | { error: string } {
  if (!Array.isArray(raw) || !raw.every((t) => typeof t === "string")) return { error: "Tags." };
  const tags = raw.map(tagKept).filter(Boolean);
  const wrong = tagsRefused(tags);
  return wrong ? { error: wrong } : { tags };
}

/**
 * A place to gather, shared by the communities that use it: its exact address, which also names
 * it, and its notes. The label it once carried is no longer asked for: a new location's is
 * empty, so an older app build titles it by its address alone.
 */
export const LOCATION_FIELDS: ReadonlyArray<RecordField<Location>> = [
  {
    key: "address",
    label: "Address",
    value: (l) => l.address,
    missing: (l) => !l.address,
    edit: { field: address("Street, city", true) },
  },
  {
    key: "notes",
    label: "Notes",
    value: (l) => l.notes,
    shown: (l) => l.notes || "None",
    edit: { field: { kind: "paragraph", maxLength: 500 }, check: atMost(500) },
  },
];

/**
 * The ways to reach a place, drawn as pills as a contact's are (`ways.tsx`): its site, an email,
 * a number and its Instagram, held to the shapes the database keeps.
 */
export const LOCATION_WAYS: ReadonlyArray<RecordField<Location>> = [
  {
    key: "website",
    label: "Website",
    value: (l) => l.website ?? "",
    shown: (l) => l.website ?? "None",
    // A site typed without its scheme takes https (`websiteKept`), before this check.
    edit: {
      field: { kind: "text", maxLength: 300, placeholder: "https://" },
      check: (n) =>
        !n || (n.length <= 300 && /^https?:\/\/[^\s"<>]+$/.test(n))
          ? null
          : "A link, as https://example.org.",
    },
  },
  {
    key: "phone",
    label: "Phone",
    value: (l) => l.phone ?? "",
    shown: (l) => l.phone ?? "None",
    edit: {
      field: { kind: "text", maxLength: 40 },
      check: (n) =>
        !n || phoneKept(n, undefined)
          ? null
          : "A phone number with its country code, as +1 555 0100.",
    },
  },
  {
    key: "email",
    label: "Email",
    value: (l) => l.email ?? "",
    shown: (l) => l.email ?? "None",
    edit: {
      field: { kind: "text", maxLength: 120 },
      check: (n) =>
        !n || (n.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@.]+$/.test(n))
          ? null
          : "An email address, as name@example.com.",
    },
  },
  {
    key: "instagram",
    label: "Instagram",
    value: (l) => l.instagram ?? "",
    shown: (l) => l.instagram ?? "None",
    edit: {
      field: { kind: "text", maxLength: 60, placeholder: "handle" },
      check: (n) => (!n || /^[A-Za-z0-9._]{1,30}$/.test(n) ? null : "An Instagram handle."),
    },
  },
];

/**
 * A number as an action keeps it, whoever sent it: international, "+966 55 198 9386", so the
 * site and the apps show the stored words and none formats a number itself. The app's editor
 * sends what was typed, which was once stored as bare digits. Anything that is no number with
 * its country code is left as typed, for the check to refuse.
 */
export const phoneAsKept = (raw: string) => phoneKept(raw, undefined) ?? raw.trim();

/** A site as kept: https where none was typed, "masjid.org" saved as "https://masjid.org". */
export const websiteKept = (raw: string) => {
  const typed = raw.trim();
  return !typed || /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;
};

/** A person to reach, with at least one way. */
export const CONTACT_FIELDS: ReadonlyArray<RecordField<Contact>> = [
  {
    key: "name",
    label: "Name",
    value: (c) => c.name,
    edit: { field: { kind: "text", maxLength: 80 }, check: atMost(80) },
  },
  {
    key: "phone",
    label: "Phone",
    value: (c) => c.phone ?? "",
    shown: (c) => c.phone ?? "None",
    // Kept international, so any number reads with its code wherever it is shown; the field
    // formats it as typed and adds the community's code (`ways.tsx`).
    edit: {
      field: { kind: "text", maxLength: 40 },
      check: (n) =>
        !n || phoneKept(n, undefined)
          ? null
          : "A phone number with its country code, as +1 555 0100.",
    },
  },
  {
    key: "email",
    label: "Email",
    value: (c) => c.email ?? "",
    shown: (c) => c.email ?? "None",
    edit: {
      field: { kind: "text", maxLength: 120 },
      check: (n) =>
        !n || (n.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@.]+$/.test(n))
          ? null
          : "An email address, as name@example.com.",
    },
  },
  {
    key: "instagram",
    label: "Instagram",
    value: (c) => c.instagram ?? "",
    shown: (c) => c.instagram ?? "None",
    // A pasted profile link keeps its handle alone (`instagramHandle`), before this check.
    edit: {
      field: { kind: "text", maxLength: 60, placeholder: "handle" },
      check: (n) => (!n || /^[A-Za-z0-9._]{1,30}$/.test(n) ? null : "An Instagram handle."),
    },
  },
  // The username alone, shown as it is; the public page says it, linking nowhere.
  {
    key: "discord",
    label: "Discord",
    value: (c) => c.discord ?? "",
    shown: (c) => c.discord ?? "None",
    edit: { field: { kind: "text", maxLength: 60, placeholder: "username" }, check: atMost(60) },
  },
];

/**
 * The handle alone from what was typed or pasted: "@name", "instagram.com/name" or a profile
 * link with its query all keep "name". Anything else is left as typed, for the check to refuse.
 */
export function instagramHandle(raw: string): string {
  const typed = raw.trim();
  const linked = typed.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#\s]+)/i);
  return (linked?.[1] ?? typed).replace(/^@/, "");
}

/** A contact's name, the one fact drawn as a row of its own. */
export const NAME_FIELD = CONTACT_FIELDS[0] as RecordField<Contact>;

/** The ways to reach a contact, drawn as pills (`ways.tsx`) rather than a row each. */
export const WAY_FIELDS = CONTACT_FIELDS.filter((f) => f.key !== "name");

/** A group online. */
export const ONLINE_FIELDS: ReadonlyArray<RecordField<Online>> = [
  {
    key: "name",
    label: "Name",
    value: (o) => o.name,
    edit: { field: { kind: "text", maxLength: 80 }, check: atMost(80) },
  },
  // The platform's choices carry their marks, which the sheet adds, since a registry draws none.
  {
    key: "platform",
    label: "Platform",
    value: (o) => o.platform,
    shown: (o) => platformLabel(o.platform),
    edit: { field: { kind: "choice", options: PLATFORMS } },
  },
  // Drawn as the segmented choice in the row (OnlineFacts), so it carries no dialog.
  { key: "access", label: "Access", value: (o) => o.access, shown: (o) => accessLabel(o.access) },
  {
    key: "url",
    label: "Link",
    value: (o) => o.url,
    // A group by invite is reached through its people; only an open one needs the link, a host
    // after the scheme, as online_communities_open_link asks before it is published.
    missing: (o) =>
      o.access === "public" && !/^https?:\/\/[^/?#\s.]+(\.[^/?#\s.]+)+([/?#]|$)/i.test(o.url),
    edit: {
      field: { kind: "text", maxLength: 300, placeholder: "https://" },
      check: (n) => (/^https?:\/\//.test(n) ? null : "A link, starting with https://."),
    },
  },
  {
    key: "description",
    label: "About",
    value: (o) => o.description,
    shown: (o) => o.description || "Not given",
    edit: { field: { kind: "paragraph", maxLength: 500 }, check: atMost(500) },
  },
  // Drawn as the tags' dialog in the row (OnlineFacts), as a gathering's are.
  { key: "tags", label: "Tags", value: (o) => o.tags.join(", ") },
];
