import { countryName } from "./time.ts";

/** Accents and case set aside, so "Montreal" finds Montréal and "sao" finds São Paulo. */
export const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The words typed, plain, with nothing empty among them. */
export const wordsOf = (query: string) => plain(query).split(/\s+/).filter(Boolean);

/** Whether `text` holds every word typed, so "texas" finds Dallas and "uk london" finds London. */
export const holdsEvery = (text: string, words: readonly string[]) => {
  const t = plain(text);
  return words.every((w) => t.includes(w));
};

/**
 * The short and former names a country is commonly searched by, beside its name and its code,
 * where the name the browser gives (`countryName`) holds neither: "UAE" for the United Arab
 * Emirates, "Turkey" for Türkiye.
 */
const ALSO: Record<string, string> = {
  AE: "UAE",
  CD: "DRC",
  CI: "Ivory Coast",
  CZ: "Czech Republic",
  GB: "UK Britain",
  NL: "Holland",
  PS: "Palestine",
  SA: "KSA",
  SZ: "Swaziland",
  TR: "Turkey",
  US: "USA America",
};

/**
 * Everything a place is found by, as one text: its name, city, state or region, and its country
 * by name, code and common short name. The communities' dock and an area's own field both look
 * through this, so the same words find the same places in each.
 */
export const placeText = (c: {
  name: string;
  locality?: string | null;
  region?: string | null;
  country: string;
}) =>
  [c.name, c.locality, c.region, countryName(c.country), c.country, ALSO[c.country.toUpperCase()]]
    .filter(Boolean)
    .join(" ");
