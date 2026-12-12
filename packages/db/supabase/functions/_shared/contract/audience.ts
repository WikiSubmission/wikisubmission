// Who an announcement reaches, beside each person's own switches: everyone, or the people an admin
// chose by name; then, as filters on either, members or guests; members at or above a role;
// iPhones or browsers; the iPhone app's versions; and the regions their city is in, by its time
// zone. The worker and the composer apply the same rule here; the database's announcement_reach
// and time_zone_region count by it for the composer's estimate.

import type { DeviceKind } from "./notifications.ts";

export const AUDIENCE_WHO = {
  everyone: "Everyone",
  members: "Signed-in members",
  guests: "Guests, signed out",
} as const;
export type AudienceWho = keyof typeof AUDIENCE_WHO;

export const AUDIENCE_PLATFORMS = { ios: "iPhone app", web: "Browsers" } as const;
export type AudiencePlatform = keyof typeof AUDIENCE_PLATFORMS;

export const AUDIENCE_REGIONS = {
  americas: "The Americas",
  europe: "Europe",
  africa: "Africa",
  asia: "Asia",
  oceania: "Oceania",
} as const;
export type AudienceRegion = keyof typeof AUDIENCE_REGIONS;

/**
 * The roles in rank order, as the database's app_role holds them. The contract is plain files the
 * web image copies alone, without the generated types, so the list is here; a test holds it to
 * the enum.
 */
export const AUDIENCE_ROLES = ["member", "contributor", "developer", "admin", "board"] as const;
const ROLES = AUDIENCE_ROLES;
export type AudienceRole = (typeof ROLES)[number];

/** A version as an audience names it: up to three numbers between dots. */
export const APP_VERSION = /^\d{1,6}(\.\d{1,6}){0,2}$/;

/**
 * The iPhone app's versions an audience takes, from `min` to `max`, both kept: a `max` of 4.5
 * takes 4.5.3, so "before 4.6" is a `max` of 4.5. Either may be left open. The site is always its
 * latest and an inbox has no version, so versions narrow the app alone.
 */
export interface AppVersions {
  min?: string;
  max?: string;
}

/**
 * A version's three numbers, as the database's version_parts reads them: the leading numbers of
 * what a device reported ("4.5 (2998)" is 4.5.0), the missing ones filled with `pad`; null where
 * it starts with none.
 */
export function versionParts(version: string | null | undefined, pad = 0): number[] | null {
  const m = version?.match(/^\s*(\d{1,6}(?:\.\d{1,6}){0,2})/)?.[1];
  return m ? [...m.split(".").map(Number), pad, pad, pad].slice(0, 3) : null;
}

const compareParts = (a: number[], b: number[]) => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return (a[i] ?? 0) - (b[i] ?? 0);
  return 0;
};

/** Whether an app's version is within the range; one that says no version is not. */
export function versionWithin(version: string | null | undefined, range: AppVersions): boolean {
  const at = versionParts(version);
  if (!at) return false;
  const min = versionParts(range.min);
  const max = versionParts(range.max, 999999);
  return (!min || compareParts(at, min) >= 0) && (!max || compareParts(at, max) <= 0);
}

/** Versions as sent, kept to what they may say; none where both are empty. */
export function readVersions(value: unknown): { versions?: AppVersions } | { problem: string } {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value))
    return { problem: "Versions are a least and a greatest." };
  const { min, max } = value as Record<string, unknown>;
  const versions: AppVersions = {};
  for (const [key, raw] of [
    ["min", min],
    ["max", max],
  ] as const) {
    if (raw === undefined || raw === null || raw === "") continue;
    if (typeof raw !== "string" || !APP_VERSION.test(raw.trim()))
      return { problem: "A version is numbers between dots, as 4.5." };
    versions[key] = raw.trim();
  }
  const least = versionParts(versions.min);
  const most = versionParts(versions.max, 999999);
  if (least && most && compareParts(least, most) > 0)
    return { problem: "The least version is above the greatest." };
  return versions.min || versions.max ? { versions } : {};
}

/** Versions in a few words ("app 4.5 and earlier"), or null for every version. */
export function describeVersions(range: AppVersions | null | undefined): string | null {
  const { min, max } = range ?? {};
  if (min && max) return min === max ? `app ${min}` : `app ${min} to ${max}`;
  if (min) return `app ${min} and later`;
  if (max) return `app ${max} and earlier`;
  return null;
}

/** How many people an announcement may name; past this, a filter says it better. */
export const MAX_AUDIENCE_PEOPLE = 200;

export interface Audience {
  /** These accounts alone, chosen by name; none is everyone. Members, so never guests. */
  people?: string[];
  who?: AudienceWho;
  /** The least role a member holds; members only. */
  role?: AudienceRole | null;
  /** Push to these platforms only; none is every platform. Email is its own choice. */
  platforms?: AudiencePlatform[];
  /** iPhones running these versions of the app only; browsers and inboxes have none to narrow. */
  versions?: AppVersions;
  /** Devices and members whose city is in these regions; none is anywhere, with a city or not. */
  regions?: AudienceRegion[];
}

/** The region a time zone's city is in, as time_zone_region says in the database. */
export function timeZoneRegion(zone: string | null | undefined): AudienceRegion | null {
  switch (zone?.split("/")[0]) {
    case "America":
      return "americas";
    case "Europe":
    case "Atlantic":
      return "europe";
    case "Africa":
      return "africa";
    case "Asia":
    case "Indian":
      return "asia";
    case "Australia":
    case "Pacific":
      return "oceania";
    default:
      return null;
  }
}

/** Who or what an announcement may reach: a device, or a member's inbox. */
export interface AudienceTarget {
  /** The account it belongs to; null for a guest's device. */
  user?: string | null;
  member: boolean;
  role: string | null;
  /** The device's kind; null for an inbox. */
  kind: DeviceKind | null;
  zone: string | null;
  /** The app's version as the device reported it ("4.5 (2998)"); an iPhone's alone. */
  version?: string | null;
}

const rank = (role: string | null) => (role ? ROLES.indexOf(role as AudienceRole) : -1);

/** Whether an audience takes this device or inbox. An empty audience takes all. */
export function inAudience(audience: Audience | null | undefined, target: AudienceTarget): boolean {
  const a = audience ?? {};
  if (a.people?.length && !(target.user && a.people.includes(target.user))) return false;
  const who = a.who ?? "everyone";
  if (who === "members" && !target.member) return false;
  if (who === "guests" && target.member) return false;
  if (a.role && rank(target.role) < rank(a.role)) return false;
  if (a.platforms?.length && target.kind) {
    // An Android phone is none of the platforms an audience may name yet, so it is reached only
    // by an announcement for every device.
    const platform =
      target.kind === "apns" ? "ios" : target.kind === "fcm" ? "android" : target.kind;
    if (!(a.platforms as string[]).includes(platform)) return false;
  }
  if (a.versions && target.kind === "apns" && !versionWithin(target.version, a.versions))
    return false;
  if (a.regions?.length) {
    const region = timeZoneRegion(target.zone);
    if (!region || !a.regions.includes(region)) return false;
  }
  return true;
}

/** An audience as sent, kept to what it may say, or why it cannot be kept. */
export function readAudience(value: unknown): { audience: Audience } | { problem: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { audience: {} };
  const v = value as Record<string, unknown>;
  const audience: Audience = {};
  if (v.people !== undefined && v.people !== null) {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    if (!Array.isArray(v.people) || v.people.some((p) => typeof p !== "string" || !uuid.test(p)))
      return { problem: "No such person." };
    const people = [...new Set(v.people as string[])];
    if (people.length > MAX_AUDIENCE_PEOPLE)
      return { problem: `An announcement names ${MAX_AUDIENCE_PEOPLE} people at most.` };
    if (people.length) audience.people = people;
  }
  if (v.who !== undefined && v.who !== "everyone") {
    if (typeof v.who !== "string" || !(v.who in AUDIENCE_WHO))
      return { problem: "No such audience." };
    audience.who = v.who as AudienceWho;
  }
  if (v.role) {
    if (!ROLES.includes(v.role as AudienceRole)) return { problem: "No such role." };
    if (audience.who === "guests") return { problem: "Guests hold no role." };
    audience.role = v.role as AudienceRole;
    audience.who = "members";
  }
  const list = <T extends string>(raw: unknown, allowed: Record<T, string>): T[] | null => {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw)) return null;
    const out = [...new Set(raw)].filter((x): x is T => typeof x === "string" && x in allowed);
    return out.length === raw.length ? out : null;
  };
  const platforms = list(v.platforms, AUDIENCE_PLATFORMS);
  const regions = list(v.regions, AUDIENCE_REGIONS);
  if (!platforms) return { problem: "No such platform." };
  if (!regions) return { problem: "No such region." };
  if (platforms.length && platforms.length < Object.keys(AUDIENCE_PLATFORMS).length)
    audience.platforms = platforms;
  if (regions.length && regions.length < Object.keys(AUDIENCE_REGIONS).length)
    audience.regions = regions;
  const versions = readVersions(v.versions);
  if ("problem" in versions) return versions;
  // A browser has no version to narrow: versions count only where iPhones are taken.
  if (versions.versions && (!audience.platforms || audience.platforms.includes("ios")))
    audience.versions = versions.versions;
  if (audience.people && audience.who === "guests")
    return { problem: "People chosen by name are members, never guests." };
  return { audience };
}

/** How many chosen people are named before the rest is counted. */
const NAMED = 3;

/**
 * The audience in a few words, for the list and the confirmation. Given the chosen people's
 * names, in the audience's order, it names the first few ("Sarim and 2 more"); without them it
 * counts them.
 */
export function describeAudience(
  audience: Audience | null | undefined,
  names: readonly string[] = [],
): string {
  const a = audience ?? {};
  const named = a.people?.length;
  const listed = names.slice(0, named && named > NAMED ? NAMED - 1 : NAMED);
  const rest = (named ?? 0) - listed.length;
  const parts: string[] = [
    named && listed.length
      ? rest
        ? `${listed.join(", ")} and ${rest} more`
        : listed.length > 1
          ? `${listed.slice(0, -1).join(", ")} and ${listed.at(-1)}`
          : (listed[0] as string)
      : named
        ? `${named} ${named === 1 ? "person" : "people"} by name`
        : a.role
          ? `${a.role[0]?.toUpperCase()}${a.role.slice(1)}s and above`
          : AUDIENCE_WHO[a.who ?? "everyone"],
  ];
  if (named && a.role) parts.push(`${a.role}s and above`);
  if (a.platforms?.length) parts.push(a.platforms.map((p) => AUDIENCE_PLATFORMS[p]).join(" and "));
  const versions = describeVersions(a.versions);
  if (versions) parts.push(versions);
  if (a.regions?.length) parts.push(`in ${a.regions.map((r) => AUDIENCE_REGIONS[r]).join(", ")}`);
  return parts.join(", ");
}
