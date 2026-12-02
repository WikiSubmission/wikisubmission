import { isUuid } from "@ws/db";
/** The most a display name holds, as `set_member` caps it in the database. */
export const NAME_MAX = 60;

/** Accounts drawn at once: Members pages on the server, so it stays quick at any size. */
export const MEMBER_PAGE = 50;

/** What the Accounts list narrows to beyond a role, as `member_directory` names each. */
export const MEMBER_SHOWS = [
  { id: "access", label: "Has permissions" },
  { id: "new", label: "New this week" },
  { id: "unnotified", label: "Notifications off" },
] as const;
export type MemberShow = (typeof MEMBER_SHOWS)[number]["id"];
export const isMemberShow = (value: unknown): value is MemberShow =>
  MEMBER_SHOWS.some((show) => show.id === value);

/** The orders the Accounts list takes, as `member_directory` names each, the first the default. */
export const MEMBER_SORTS = [
  { id: "joined", label: "Newest first" },
  { id: "joined-asc", label: "Oldest first" },
  { id: "seen", label: "Recently seen" },
  { id: "seen-asc", label: "Least recently seen" },
  { id: "name", label: "Name, A to Z" },
  { id: "name-desc", label: "Name, Z to A" },
] as const;
export type MemberSort = (typeof MEMBER_SORTS)[number]["id"];
export const isMemberSort = (value: unknown): value is MemberSort =>
  MEMBER_SORTS.some((sort) => sort.id === value);

/**
 * The columns of an account the site reads, read the same way wherever one is shown. Its picture
 * is `avatarSrc` over the two picture columns (`lib/avatars`).
 */
export const PROFILE_COLUMNS =
  "id, email, display_name, avatar_url, avatar_path, avatar_style, role, created_at, providers, bio, community_id" as const;

/**
 * What an account is called: its display name, else the part of its email before the @, else
 * "Member". The navbar and the account page name the viewer by the same rule, so one person is
 * never "sam" in one place and "sam@example.com" in another.
 */
export function profileName(profile: { display_name?: string | null; email?: string | null }) {
  return profile.display_name || profile.email?.split("@")[0] || "Member";
}

/** Who made a change, as `content_changes` and `role_changes` both record it. */
interface ChangeActor {
  /** The signed-in account, when the change came through the API. */
  actor: string | null;
  /** The name a direct session set in `ws.actor`. */
  actor_label: string | null;
  /** The database role the change ran as. */
  actor_role: string;
}

/**
 * Who made a logged change: an account by name (`names`, where the viewer may read its profile),
 * the name a direct session gave in `ws.actor`, or where it came from. Studio, `pnpm db prod:run`
 * and a migration all connect to the database directly and look the same to the log (its role
 * says which database user), so an unnamed one is only a database session.
 */
export function changedBy(change: ChangeActor, names: Record<string, string>) {
  if (change.actor) return names[change.actor] ?? "An account";
  if (change.actor_label) return change.actor_label;
  return change.actor_role === "service_role" ? "A function" : "A database session";
}

/** A UUID, as an account id is; any other address under Members is not an account. */
export const isAccountId = (id: string) => isUuid(id);

/**
 * Words to find an account by, as a PostgREST `ilike` value inside an `or` filter. Only letters,
 * digits, spaces and the marks an address or a name uses are kept, and the value is quoted, so
 * nothing typed can write the filter's own syntax (a comma, a parenthesis, a quote). Null when
 * nothing is left to search for.
 */
export function searchPattern(query: string): string | null {
  const words = query
    .replace(/[^\p{L}\p{N} @.+_'-]/gu, "")
    .trim()
    .slice(0, 100);
  return words ? `"*${words}*"` : null;
}
