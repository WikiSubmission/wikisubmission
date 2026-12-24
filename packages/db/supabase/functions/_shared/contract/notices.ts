// Notices: what the site and the app show while a notice holds, from one row with one id. The
// database applies the audience (notices_for); these are the words and bounds the dashboard and
// both platforms share. See docs/Features/notices.md.

import {
  type AppVersions,
  AUDIENCE_PLATFORMS,
  AUDIENCE_ROLES,
  AUDIENCE_WHO,
  type AudiencePlatform,
  type AudienceRole,
  type AudienceWho,
  describeAudience,
  describeVersions,
  MAX_AUDIENCE_PEOPLE,
  readVersions,
} from "./audience.ts";

/** Where a notice stands, by priority, lowest first. Each priority also does what those below it do. */
export const NOTICE_PRIORITIES = {
  low: "Listed under Notices",
  normal: "A card at the head of the account",
  high: "The strip atop every page of the site",
} as const;
export type NoticePriority = keyof typeof NOTICE_PRIORITIES;

/** Whether a priority stands at least as high as another. */
export const priorityAtLeast = (p: NoticePriority, minimum: NoticePriority): boolean => {
  const order = Object.keys(NOTICE_PRIORITIES);
  return order.indexOf(p) >= order.indexOf(minimum);
};

export const MAX_NOTICE_TITLE = 80;
export const MAX_NOTICE_BODY = 600;
export const MAX_NOTICE_ACTION = 30;
export const MAX_NOTICE_HREF = 300;
/** A call to action's link: a page on the site, or an https address. As the table's check. */
export const NOTICE_HREF = /^(\/[A-Za-z0-9/_.?=&%#:~-]*|https:\/\/[^\s"<>]+)$/;

/**
 * Who sees a notice: everyone, members or guests; members at or above a role; people chosen by
 * name, who are members; the site or an app; and for each app, its versions from `min` to `max`,
 * both kept (a `max` of 4.1 takes 4.1.3). The two apps number their versions apart, so each has
 * its own range. Empty is everyone everywhere.
 */
export interface NoticeAudience {
  who?: AudienceWho;
  role?: AudienceRole | null;
  /** Account ids; a notice so addressed reaches a signed-in reader who is one of them. */
  people?: string[];
  platforms?: AudiencePlatform[];
  /** The iPhone app's. */
  versions?: AppVersions;
  android_versions?: AppVersions;
}

/** A notice as notices_for answers it, which both platforms read. */
export interface Notice {
  id: string;
  title: string;
  /** A little Markdown: links, bold, italic, paragraphs and lists. */
  body: string;
  priority: NoticePriority;
  action_label: string | null;
  action_href: string | null;
  dismissible: boolean;
  starts_at: string;
  ends_at: string | null;
  updated_at: string;
}

/** Where a notice stands, for the dashboard: shown now, hidden, set to start later, or over. */
export const NOTICE_STATES = {
  shown: "Shown",
  hidden: "Hidden",
  scheduled: "Scheduled",
  ended: "Ended",
} as const;
export type NoticeState = keyof typeof NOTICE_STATES;
export function noticeState(
  n: { published: boolean; starts_at: string; ends_at: string | null },
  now: Date = new Date(),
): NoticeState {
  if (!n.published) return "hidden";
  if (new Date(n.starts_at) > now) return "scheduled";
  if (n.ends_at && new Date(n.ends_at) <= now) return "ended";
  return "shown";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** An audience as sent, kept to what it may say, or why it cannot be kept. As notice_audience. */
export function readNoticeAudience(
  value: unknown,
): { audience: NoticeAudience } | { problem: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { audience: {} };
  const v = value as Record<string, unknown>;
  const audience: NoticeAudience = {};
  if (v.who !== undefined && v.who !== "everyone") {
    if (typeof v.who !== "string" || !(v.who in AUDIENCE_WHO))
      return { problem: "No such audience." };
    audience.who = v.who as AudienceWho;
  }
  if (v.role) {
    if (!AUDIENCE_ROLES.includes(v.role as AudienceRole)) return { problem: "No such role." };
    if (audience.who === "guests") return { problem: "Guests hold no role." };
    audience.role = v.role as AudienceRole;
    audience.who = "members";
  }
  if (v.people !== undefined && v.people !== null) {
    if (!Array.isArray(v.people)) return { problem: "People are chosen by name." };
    const people = [...new Set(v.people)];
    if (!people.length) return { problem: "Choose someone to show it to." };
    if (people.length > MAX_AUDIENCE_PEOPLE)
      return { problem: `A notice names ${MAX_AUDIENCE_PEOPLE} people at most.` };
    if (people.some((p) => typeof p !== "string" || !UUID.test(p)))
      return { problem: "No such person." };
    if (audience.who === "guests") return { problem: "People chosen by name are members." };
    audience.people = people as string[];
    audience.who = "members";
  }
  if (v.platforms !== undefined && v.platforms !== null) {
    if (!Array.isArray(v.platforms)) return { problem: "No such platform." };
    const platforms = [...new Set(v.platforms)];
    if (platforms.some((p) => typeof p !== "string" || !(p in AUDIENCE_PLATFORMS)))
      return { problem: "No such platform." };
    if (platforms.length && platforms.length < Object.keys(AUDIENCE_PLATFORMS).length)
      audience.platforms = platforms as AudiencePlatform[];
  }
  const versions = readVersions(v.versions);
  if ("problem" in versions) return versions;
  if (versions.versions) audience.versions = versions.versions;
  const android = readVersions(v.android_versions);
  if ("problem" in android) return android;
  if (android.versions) audience.android_versions = android.versions;
  return { audience };
}

/**
 * The audience in a few words, for the dashboard's list and the editor. Given the chosen people's
 * names, it names them as an announcement's audience does.
 */
export function describeNoticeAudience(
  audience: NoticeAudience | null | undefined,
  names: readonly string[] = [],
): string {
  const a = audience ?? {};
  const words: string[] = [
    a.people?.length
      ? describeAudience({ people: a.people }, names)
      : a.role
        ? `${a.role[0]?.toUpperCase()}${a.role.slice(1)}s and above`
        : AUDIENCE_WHO[a.who ?? "everyone"],
  ];
  if (a.platforms?.length) words.push(a.platforms.map((p) => AUDIENCE_PLATFORMS[p]).join(" and "));
  // Where one app alone is shown to, it has been named; else each range says whose it is.
  const one = a.platforms?.length === 1;
  for (const versions of [
    describeVersions(a.versions, one ? "app" : "iPhone"),
    describeVersions(a.android_versions, one ? "app" : "Android"),
  ])
    if (versions) words.push(versions);
  return words.join(", ");
}
