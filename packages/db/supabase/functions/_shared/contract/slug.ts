/**
 * A title as a slug, the one way every address, file name, id and anchor is made from words:
 * accents folded ("Café" is "cafe"), then lowercase ASCII words joined by single hyphens, at most
 * `max` characters and never ending in one. Empty where no Latin letter or digit is left; the
 * caller names its own fallback ("work", "image").
 *
 * An apostrophe is dropped ("Shu'aib" is "shuaib"), as the artwork's names and the music's
 * addresses have it, unless `apostrophes` is "split": the Library's topics, authors and shelves
 * split there ("shu-aib"), as the database's `library_slug` does, which the AI's writers match
 * them by.
 */
export const slug = (
  text: string,
  max = Number.POSITIVE_INFINITY,
  apostrophes: "drop" | "split" = "drop",
): string =>
  text
    .normalize("NFKD")
    .replace(apostrophes === "drop" ? /[̀-ͯ'’]/g : /[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/, "");

/** What a slug looks like: lowercase words of letters and digits joined by single hyphens. */
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
