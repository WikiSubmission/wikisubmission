/*
 * Collaborators on anything that has them, named by email (`docs/Features/collaborators.md`). The
 * database says by a thing's kind who may change its list and who may see it.
 */

/** The kinds that have collaborators, as `keeps_collaborators` names them. */
export type CollaborationKind = "studio_album";

/** One as whoever keeps the thing sees them. */
export interface Collaborator {
  id: string;
  /** Set where an account was picked, whose address nobody is shown. */
  member: string | null;
  /** The address typed in, or null for a picked account. */
  email: string | null;
  /** The account's name, or null while no account has the address. */
  name: string | null;
  avatar: string | null;
}

/** One as anyone sees them. */
export interface Person {
  name: string;
  avatar: string | null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What was typed as addresses, each once, or null where one of them is none. */
export function emailsOf(typed: string): string[] | null {
  const given = typed
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((e) => e.toLowerCase());
  return given.every((e) => e.length <= 254 && EMAIL.test(e)) ? [...new Set(given)] : null;
}

/** As a page lists them: the accounts, then those only ever given by name, each once. */
export function peopleNamed(people: readonly Person[], named: readonly string[]): Person[] {
  const have = new Set(people.map((p) => p.name.toLowerCase()));
  return [
    ...people,
    ...named.filter((n) => !have.has(n.toLowerCase())).map((name) => ({ name, avatar: null })),
  ];
}
