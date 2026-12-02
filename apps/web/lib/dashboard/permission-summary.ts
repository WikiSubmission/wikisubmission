import { EDIT_REQUEST, PERMISSIONS } from "../../content/access.ts";

export interface PermissionLabel {
  title: string;
  manages: boolean;
}

/** A pill's words, and every name behind them for a hover. */
export interface PermissionPill {
  label: string;
  fullText: string;
}

/** Up to three names whole; more than that, the first two and how many more. */
export function shown(names: readonly string[]): string {
  return names.length <= 3
    ? names.join(", ")
    : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
}

/** What a set of titles is about, a concern once however many of its scopes: "Communities, Turkey" is Communities. */
function concerns(titles: readonly string[]): string[] {
  return titles.length === 1
    ? [...titles]
    : [...new Set(titles.map((title) => title.split(", ")[0] ?? title))];
}

/**
 * What a person holds, as pills: the communities they manage and what else they edit, each one
 * pill however many, so the resting view is the same at one permission or fifteen. The names
 * behind a pill stay in `fullText`.
 */
export function permissionSummaries(grants: readonly PermissionLabel[]): PermissionPill[] {
  return [true, false].flatMap((manages) => {
    const titles = grants.filter((grant) => grant.manages === manages).map((grant) => grant.title);
    if (!titles.length) return [];
    const verb = manages ? PERMISSIONS.manages : PERMISSIONS.edits;
    const names = manages ? titles : concerns(titles);
    return [{ label: `${verb} ${shown(names)}`, fullText: `${verb} ${titles.join(", ")}` }];
  });
}

/** What a person has asked for and is waiting on, as one pill, or none. */
export function requestedSummary(titles: readonly string[]): PermissionPill | null {
  if (!titles.length) return null;
  return {
    label: `${EDIT_REQUEST.sent} ${shown(concerns(titles))}`,
    fullText: `${EDIT_REQUEST.sent} ${titles.join(", ")}`,
  };
}

/** The database returns JSON, so check its shape before displaying it. */
export function permissionLabels(value: unknown): PermissionLabel[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is PermissionLabel =>
      typeof item === "object" &&
      item !== null &&
      typeof item.title === "string" &&
      typeof item.manages === "boolean",
  );
}
