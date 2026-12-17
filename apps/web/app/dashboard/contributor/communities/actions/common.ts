// What the communities' dashboard actions share: the pages' refresh, a refusal in a person's words,
// the registry's check of a field and an address as Google resolves it. Not a server action module
// itself: its exports are values the action modules read.

import { revalidatePath } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../../content/errors";
import type { authClient } from "../../../../../lib/auth/server";
import { refreshCommunities } from "../../../../../lib/communities";
import { aliasesOf } from "../../../../../lib/communities/labels";
import { GONE, NOT_YOURS, type Refusal, refusalOf } from "../../../../../lib/dashboard/refusals";
import { tabById } from "../../../../../lib/dashboard/tools";
import { asPlaceId, geocode } from "../../../../../lib/geocode";
import { readAll } from "../../../../../lib/read-all";
import type { RecordField } from "../../../_frame/record-facts";
import { CHOOSE_ADDRESS, ENDS_BEFORE_START } from "../fields";

export const refresh = () => {
  revalidatePath(tabById("communities").href, "layout");
  refreshCommunities();
};

/**
 * The database's refusals, in the dashboard's words. Made when first asked for rather than as
 * the module loads: the fields import the address lookup, which imports this file, so a word
 * taken from the fields here (`ENDS_BEFORE_START`) is not yet set while that circle is loading.
 */
const refusals = (): ReadonlyArray<Refusal> => [
  NOT_YOURS,
  ["only a developer", "Only a developer may."],
  ["needs a way to reach them", "Give them a phone, an email, an Instagram or a Discord first."],
  ["is not the community's", "Link the location to the community first."],
  ["online_communities_open_link", "Give the group its link first."],
  ["community_meetups_ends_after_start", ENDS_BEFORE_START],
  ["community_meetups_repeat_shape", "Give it the date its repeat needs."],
  ["community_meetups_tags_ok", "At most eight tags, each once, 1 to 30 characters."],
  ["online_communities_tags_ok", "At most eight tags, each once, 1 to 30 characters."],
  ["community_meetups_from_day", "The first date falls on another day."],
  GONE,
];
export const said = (error: { message: string; code?: string }): string => {
  // A create-only save found the id taken: someone added one by that name a moment before.
  if (error.code === "23505") return "One by that name was just added. Try again.";
  const known = refusalOf(error, refusals());
  if (known) return known;
  console.error("communities:", error);
  return NOT_SAVED_SHORT;
};

/**
 * Every id held at an address under /communities: the communities', their other ids and the
 * vicinities', since a community and a vicinity are read at the same one. Read a page at a time
 * past the API's thousand rows; throws the read's error, so a failed read mints nothing.
 */
export async function takenIds(db: Awaited<ReturnType<typeof authClient>>): Promise<string[]> {
  const [communities, vicinities] = await Promise.all([
    readAll((from, to) => db.from("communities").select("id, aliases").order("id").range(from, to)),
    readAll((from, to) => db.from("community_vicinities").select("id").order("id").range(from, to)),
  ]);
  return [...communities.flatMap((c) => [c.id, ...aliasesOf(c)]), ...vicinities.map((v) => v.id)];
}

/**
 * The registry's check of a field, run here as the dialog runs it, so a value sent straight to
 * the action is held to the same rules: its check, its length, and a choice among its options.
 * A key the registry does not edit is left to the database, which allows only its own keys.
 */
export function refused<T>(
  fields: ReadonlyArray<RecordField<T>>,
  key: string,
  value: string,
): string | null {
  const edit = fields.find((f) => f.key === key)?.edit;
  if (!edit) return null;
  const field = typeof edit.field === "function" ? null : edit.field;
  if (field && (field.kind === "text" || field.kind === "paragraph") && field.maxLength) {
    if (value.length > field.maxLength) return `At most ${field.maxLength} characters.`;
  }
  if (field?.kind === "choice" && field.options.length) {
    if (!field.options.some((o) => o.value === value)) return "Choose one of the options.";
  }
  return edit.check?.(value) ?? null;
}

/**
 * A location's address as Google resolves the suggestion chosen: its formatted address, place id
 * and coordinates, which the maps buttons need, and whether it is only an area (a city, a postal
 * code), which a page offers as the general area rather than the door. Only a chosen suggestion is placed; words typed
 * and left, or a suggestion Google cannot resolve, are refused rather than saved bare.
 */
export async function resolved(value: string): Promise<
  | {
      place: {
        address: string;
        latitude: number;
        longitude: number;
        place_id: string;
        approximate: boolean;
      };
    }
  | { error: string }
> {
  if (!asPlaceId(value)) return { error: CHOOSE_ADDRESS };
  const g = await geocode(value, { resolveTimeZone: false }).catch(() => null);
  if (!g) return { error: "That address did not resolve on the map. Choose another." };
  return {
    place: {
      address: g.address,
      latitude: g.latitude,
      longitude: g.longitude,
      place_id: g.placeId,
      approximate: g.approximate,
    },
  };
}
