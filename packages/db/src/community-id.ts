/**
 * An id for a place, minted once from its name: the key members are tagged with and the public
 * address. A developer may change one (`change_community_id`), which everything naming it
 * follows. It is the name in full, its words joined by hyphens (Upstate New York is
 * upstate-new-york, Dubai dubai), folded to ASCII lowercase, at most 32 long and cut between
 * words where it can be; a collision takes the next free number. The database holds the same
 * shape. The same formula mints the online groups' ids, so it lives here with its shape.
 */
export const COMMUNITY_ID = /^(?=.{1,32}$)[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const MAX = 32;

const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** The words joined, as many as fit whole; a first word too long by itself is cut. */
const joined = (words: readonly string[], max: number): string => {
  let out = (words[0] ?? "").slice(0, max);
  for (const word of words.slice(1)) {
    if (out.length + 1 + word.length > max) break;
    out += `-${word}`;
  }
  return out;
};

export function communityId(name: string, taken: Iterable<string> = []): string {
  const words = fold(name)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (!/^[a-z]/.test(words[0] ?? "")) words[0] = `c${words[0] ?? ""}`;
  const used = new Set(taken);
  const stem = joined(words, MAX);
  if (!used.has(stem)) return stem;
  for (let n = 2; ; n++) {
    const id = `${joined(words, MAX - String(n).length - 1)}-${n}`;
    if (!used.has(id)) return id;
  }
}
