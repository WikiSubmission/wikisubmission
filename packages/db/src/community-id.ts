/**
 * A short id for a place, minted once from its name: the key members are tagged with and the
 * public address. A developer may change one minted badly (`change_community_id`), which
 * everything naming it follows. Two or more words give their initials (Los Angeles is la,
 * Salt Lake City slc), one word gives itself (dubai, toronto), folded to ASCII lowercase with
 * nothing but letters and digits, at most 32 long (twelve once, which cut the Discord
 * group to wikisubmissi); a collision takes the next free number. The database holds the same
 * shape. The same formula may mint ids elsewhere, so it lives here with its shape.
 */
export const COMMUNITY_ID = /^[a-z][a-z0-9]{0,31}$/;
const MAX = 32;

const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function communityId(name: string, taken: Iterable<string> = []): string {
  const words = fold(name)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const base = (words.length > 1 ? words.map((w) => w[0]).join("") : (words[0] ?? "")).slice(
    0,
    MAX,
  );
  const stem = /^[a-z]/.test(base) ? base : `c${base}`.slice(0, MAX);
  const used = new Set(taken);
  if (!used.has(stem)) return stem;
  for (let n = 2; ; n++) {
    const id = `${stem.slice(0, MAX - String(n).length)}${n}`;
    if (!used.has(id)) return id;
  }
}
