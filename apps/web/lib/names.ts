/**
 * Words that go before a name rather than being it (Dr., Imam, Sister) and after it (Jr., PhD),
 * bare: no case, no stop. The database's `short_name` and `name_words` hold the same two lists
 * (20261009090000_short_name_titles.sql, 20261009100000_contact_rights.sql); a change is made in
 * all three.
 */
const TITLES = new Set([
  "dr",
  "prof",
  "professor",
  "mr",
  "mrs",
  "ms",
  "miss",
  "mx",
  "imam",
  "sheikh",
  "shaykh",
  "shaikh",
  "sheik",
  "ustadh",
  "ustaz",
  "br",
  "brother",
  "sr",
  "sis",
  "sister",
  "rev",
  "hon",
]);
const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "phd", "md", "dds", "esq"]);
const bare = (word: string) => word.toLowerCase().replace(/[.,]/g, "");

/**
 * A name in its parts: the titles before it, kept as written ("Dr."), the given name, and the
 * family name, the last word that is not a suffix ("Smith" in John Smith Jr.), or none. A name of
 * one word, or of a title alone, is its given name.
 */
function nameParts(name: string): {
  titles: string[];
  given: string;
  family: string | null;
} {
  const w = name.trim().split(/\s+/).filter(Boolean);
  let i = 0;
  while (i < w.length - 1 && TITLES.has(bare(w[i] ?? ""))) i++;
  let j = w.length - 1;
  while (j > i && SUFFIXES.has(bare(w[j] ?? ""))) j--;
  return { titles: w.slice(0, i), given: w[i] ?? "", family: j > i ? (w[j] ?? null) : null };
}

/**
 * A person's first name, for a line that names them in passing: "John" for John Appleseed, and with
 * the title they go by, "Dr. Hesham" for Dr. Hesham Tawfik.
 */
export const firstName = (name: string): string => {
  const { titles, given } = nameParts(name);
  return [...titles, given].join(" ");
};

/**
 * A person's name as the communities show it: the first name and the family name's initial, "John
 * S." for John Smith, so a list never carries a full name. A title stays with the name it goes
 * before ("Dr. Hesham T."), and a suffix is never taken for the family name ("John S." for John
 * Smith Jr.). One name stays as it is. The database's `short_name` gives the same, and a public page
 * reads that column, since the full name is not readable without a sign-in.
 */
export function shortName(name: string): string {
  const { family } = nameParts(name);
  const initial = family?.match(/\p{L}/u)?.[0]?.toUpperCase();
  return initial ? `${firstName(name)} ${initial}.` : firstName(name);
}
