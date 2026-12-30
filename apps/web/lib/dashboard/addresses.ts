import type { Database } from "@ws/db";

type Tables = Database["public"]["Tables"];
/** The tables whose records are addressed by a short code. */
export type CodedTable = {
  [T in keyof Tables]: Tables[T]["Row"] extends { id: string; code: string } ? T : never;
}[keyof Tables];

/** Where in the dashboard each kind of record is named, by the part of its address before it. */
const PLACES: ReadonlyArray<readonly [RegExp, CodedTable]> = [
  [/^contributor\/music\/sounds\/$/, "music_sounds"],
  [/^contributor\/music\/artists\/$/, "music_artists"],
  [/^contributor\/music\/genres\/$/, "music_genres"],
  [/^contributor\/music\/$/, "music_tracks"],
  [/^contributor\/music\?sound=$/, "music_sounds"],
  [/^contributor\/library\/positions\/$/, "ai_positions"],
  [/^contributor\/library\/shelves\/topics\/$/, "library_topics"],
  [/^contributor\/library\/shelves\/authors\/$/, "library_authors"],
  [/^contributor\/library\/shelves\/$/, "library_shelves"],
  [/^contributor\/library\/$/, "library_works"],
  [/^contributor\/studio\/$/, "studio_assets"],
  [/^contributor\/studio\?(?:.*&)?collection=$/, "studio_albums"],
  [/^contributor\/communities\/(?:physical|online)\/[^/]+\/contacts\/$/, "contacts"],
  [/^contributor\/communities\/physical\/[^/]+\/gatherings\/$/, "community_meetups"],
  [/^contributor\/communities\/physical\/[^/]+\/locations\/$/, "locations"],
  [/^developer\/notices\/$/, "notices"],
  [/^developer\/whats-new\/$/, "whats_new_editions"],
  [/^developer\/ai\/submissionai\/runs\/$/, "ai_runs"],
  [/^developer\/ai\/submissionai\/sources\/[^/]+\/documents\/$/, "ai_documents"],
  [/^organization\/requests\/suggestions\/$/, "suggestions"],
];

const NAMED = /^\/dashboard\/(.*?)([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?=$|[/?&])/i;

/**
 * The record a dashboard address names by its id, as one from before codes does and one just made,
 * and that address with its code in the id's place; null for any other.
 */
export function namedById(address: string) {
  const [, before = "", id = ""] = NAMED.exec(address) ?? [];
  const table = id && PLACES.find(([place]) => place.test(before))?.[1];
  return table
    ? { table, id: id.toLowerCase(), at: (code: string) => address.replace(id, code) }
    : null;
}
