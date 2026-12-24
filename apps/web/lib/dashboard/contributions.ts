import { TRANSLATIONS, type Translation } from "@ws/quran";
import { type Area, areasInOrder, areaTitle } from "../communities/areas.ts";

/*
 * What someone may be granted to edit, a concern at a time (`contribution_grants`,
 * docs/Features/dashboard.md, Permissions). Developers and above edit everything; a contributor
 * reads everything and edits what they hold a grant for; a member edits only what they hold, of
 * the kinds the concern opens to members (`members`). A scope is '' for the whole concern, the
 * concern's own unit written bare (an area, a language), or a narrower unit as `kind:id`
 * (`community:tucson`), and a grant covers every scope inside it. The database holds the same
 * ids (`contribution_kinds`, `contribution_member_kinds`).
 */
export const CONCERNS = {
  library: { title: "Library", scopes: null, members: null },
  "library-positions": { title: "Library positions", scopes: null, members: null },
  "quran-translations": { title: "Quran translations", scopes: "languages", members: null },
  "quran-recitations": { title: "Quran recitations", scopes: null, members: null },
  music: { title: "Music", scopes: null, members: null },
  studio: { title: "Studio", scopes: null, members: null },
  communities: { title: "Communities", scopes: "areas", members: "community" },
  "online-communities": { title: "Online communities", scopes: null, members: null },
} as const satisfies Record<
  string,
  { title: string; scopes: "areas" | "languages" | null; members: "community" | null }
>;

export type Concern = keyof typeof CONCERNS;

export const isConcern = (value: string): value is Concern => Object.hasOwn(CONCERNS, value);

/** One community's scope within the communities concern. */
export const communityScope = (id: string) => `community:${id}`;

/** The community a scope names, or null for an area, a language or the whole concern. */
export const scopeCommunity = (scope: string): string | null =>
  scope.startsWith("community:") ? scope.slice("community:".length) : null;

/** Whether a member may ask for and hold this scope of a concern: a kind it opens to members. */
export const memberMay = (concern: Concern, scope: string): boolean => {
  const kind = CONCERNS[concern].members;
  return kind !== null && scope.startsWith(`${kind}:`);
};

/** A scope the concern may be narrowed to: an area, or a language; none for the rest. */
export interface ScopeChoice {
  id: string;
  title: string;
}

/** The areas are rows (`community_areas`), handed in by whoever read them. */
export function scopesOf(concern: Concern, areas: readonly Area[]): ScopeChoice[] {
  const kind = CONCERNS[concern].scopes;
  if (kind === "areas") return areasInOrder(areas).map((a) => ({ id: a.id, title: a.title }));
  if (kind === "languages")
    return (Object.keys(TRANSLATIONS) as Translation[]).map((t) => ({
      id: t,
      title: TRANSLATIONS[t].label,
    }));
  return [];
}

/**
 * A scope's name: an area's, a language's, or the whole concern's. A community is named by the
 * database's lists (`contribution_title`), which read its city; here it is its id.
 */
export function scopeTitle(concern: Concern, scope: string, areas: readonly Area[]): string {
  if (!scope) return "All";
  const community = scopeCommunity(scope);
  if (community) return community;
  const kind = CONCERNS[concern].scopes;
  if (kind === "areas") return areaTitle(scope, areas);
  if (kind === "languages") return TRANSLATIONS[scope as Translation]?.label ?? scope;
  return scope;
}

/** What a grant or a request covers, as a person reads it: "Communities, Australia". */
export const accessTitle = (concern: Concern, scope: string, areas: readonly Area[]) =>
  scope
    ? `${CONCERNS[concern].title}, ${scopeTitle(concern, scope, areas)}`
    : CONCERNS[concern].title;

/** A grant as the viewer holds it. */
export interface Grant {
  concern: Concern;
  scope: string;
}

/**
 * Whether grants cover a concern, or one scope of it: a grant of the whole concern, of that
 * scope, or of the record itself (`record`, a narrower scope such as one community's). A scope
 * left out asks for a grant that adds to the list, as a list does before a record is chosen:
 * the whole concern or one of its own units (an area, a language), never a single record's.
 */
export function covers(
  grants: readonly Grant[],
  concern: Concern,
  scope?: string,
  record?: string,
): boolean {
  return grants.some(
    (g) =>
      g.concern === concern &&
      (g.scope === "" ||
        (scope === undefined ? !g.scope.includes(":") : g.scope === scope) ||
        (record !== undefined && g.scope === record)),
  );
}

/**
 * A step as the record says it, with who took it where that is someone else: "Approved by
 * Sarim". The app says the same words.
 */
export function stepWords(kind: string, actor: string | null): string {
  const by = (words: string) => (actor && actor !== "You" ? `${words} by ${actor}` : words);
  switch (kind) {
    case "asked":
      return "Asked";
    case "renoted":
      return "Changed the note";
    case "withdrawn":
      return "Withdrew the request";
    case "approved":
      return by("Approved");
    case "declined":
      return by("Declined");
    case "closed":
      return "Closed when the role changed";
    case "granted":
      return by("Given");
    case "revoked":
      return by("Removed");
    case "left":
      return "Stopped editing";
    case "ended":
      return "Ended when the role changed";
    default:
      return kind;
  }
}
