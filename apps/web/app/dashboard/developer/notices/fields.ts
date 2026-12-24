import type { NoticeAudience, NoticePriority } from "@ws/db/contract";
import type { Person } from "../../_frame/people-table";

/** A notice's priority by its name and where it stands, as its list offers them. */
export const PRIORITIES: ReadonlyArray<{ value: NoticePriority; label: string; about: string }> = [
  { value: "low", label: "Low", about: "Listed under Notices" },
  { value: "normal", label: "Normal", about: "A card at the head of the profile and of Settings" },
  { value: "high", label: "High", about: "The strip atop every page of the site, and the card" },
];

/**
 * Who a notice is shown to, one choice: a group as a whole (everyone, by whether they are signed
 * in, or by the least role they hold), or people chosen by name.
 */
export const GROUPS = {
  everyone: { title: "Everyone", about: "Every reader, signed in or not", audience: {} },
  members: { title: "Members", about: "Everyone signed in", audience: { who: "members" } },
  guests: { title: "Guests", about: "Readers signed out", audience: { who: "guests" } },
  contributors: {
    title: "Contributors and above",
    about: "The people who help run the site",
    audience: { who: "members", role: "contributor" },
  },
  developers: {
    title: "Developers and above",
    about: "Developers, admins and the board",
    audience: { who: "members", role: "developer" },
  },
  admins: {
    title: "Admins and the board",
    about: "Those who run the nonprofit",
    audience: { who: "members", role: "admin" },
  },
} as const satisfies Record<string, { title: string; about: string; audience: NoticeAudience }>;
export type Group = keyof typeof GROUPS;
export type To = Group | "people";

/** Where a notice shows, as its setting names it. */
export const WHERE = {
  all: "Site and apps",
  web: "Site",
  ios: "iPhone app",
  android: "Android app",
} as const;
export type Where = keyof typeof WHERE;

/** The apps a notice's versions narrow, each numbered apart; the site is always its latest. */
export const APPS = { ios: "iPhone app", android: "Android app" } as const;
export type App = keyof typeof APPS;

/** Whether a notice shown here reaches an app, so that app's versions may narrow it. */
export const takesVersions = (where: Where, app: App) => where === "all" || where === app;

/** An app's versions as the composer's fields hold them, from and up to. */
export type Range = { min: string; max: string };

/** The choice an audience reads as: people where it names them, else the group it is. */
export function toOf(a: NoticeAudience): To {
  if (a.people?.length) return "people";
  if (a.role) {
    const group = (Object.keys(GROUPS) as Group[]).find(
      (g) => (GROUPS[g].audience as NoticeAudience).role === a.role,
    );
    return group ?? "members";
  }
  return a.who ?? "everyone";
}

export function whereOf(a: NoticeAudience): Where {
  return a.platforms?.length === 1 ? (a.platforms[0] as Where) : "all";
}

/** An audience from its parts as the composer holds them. */
export function audienceOf(
  to: To,
  people: readonly string[],
  where: Where,
  versions: Record<App, Range>,
): NoticeAudience {
  const range = (app: App) => {
    const min = versions[app].min.trim();
    const max = versions[app].max.trim();
    return takesVersions(where, app) && (min || max)
      ? { ...(min ? { min } : {}), ...(max ? { max } : {}) }
      : null;
  };
  const ios = range("ios");
  const android = range("android");
  return {
    ...(to === "people" ? { who: "members" as const, people: [...people] } : GROUPS[to].audience),
    ...(where === "all" ? {} : { platforms: [where] }),
    ...(ios ? { versions: ios } : {}),
    ...(android ? { android_versions: android } : {}),
  };
}

/** A notice as the composer writes it, and the server checks it. */
export interface NoticeDraft {
  audience: NoticeAudience;
  title: string;
  body: string;
  priority: NoticePriority;
  action: { href: string; label: string } | null;
  dismissible: boolean;
  /** Instants; an empty start is now, an empty end is none. */
  starts: string;
  ends: string;
  shown: boolean;
}

/** A person a notice names, as the composer's table and the sheet show them. */
export type NoticePerson = Person;

/** An instant as a datetime field takes it, on this browser's clock, to the minute. */
export function localTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** What a datetime field wrote, as an instant; empty is none. */
export const instantOf = (local: string): string => (local ? new Date(local).toISOString() : "");
