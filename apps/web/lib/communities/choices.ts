import type { CommunityChoice } from "../dashboard/communities";
import { regionCode } from "./regions";
import { countryName } from "./time";

/**
 * A community as a choice names it, the same in every list that chooses one, as the dashboard's
 * table names a community and the app's step rows it: the city with its state's code, or its
 * state in full where it has none ("Los Angeles, CA", "Dubai"), and beneath, its state in full,
 * or its country, with its vicinity after it ("California (Greater Los Angeles)").
 */
export const choiceCity = (c: CommunityChoice) => c.locality || c.label;

export function choiceTitle(c: CommunityChoice) {
  const state =
    c.region && c.region.localeCompare(choiceCity(c), undefined, { sensitivity: "base" }) !== 0
      ? c.region
      : "";
  const after = regionCode(c.country, c.region) || state;
  return after ? `${choiceCity(c)}, ${after}` : choiceCity(c);
}

export function choiceWhere(c: CommunityChoice) {
  const named = c.region || countryName(c.country);
  return c.vicinity ? `${named} (${c.vicinity})` : named;
}

const compare = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" });

/**
 * Choices by their state (the line beneath each), then within it by city, a vicinity's places
 * kept together under the first of their cities, so Los Angeles and Orange County stand side by
 * side as the one wider place they are.
 */
export function byState<T extends CommunityChoice>(rows: readonly T[]): T[] {
  const anchor = new Map<string, string>();
  for (const c of rows) {
    if (!c.vicinity) continue;
    const was = anchor.get(c.vicinity);
    if (was === undefined || compare(choiceCity(c), was) < 0) anchor.set(c.vicinity, choiceCity(c));
  }
  const filed = (c: T) => (c.vicinity && anchor.get(c.vicinity)) || choiceCity(c);
  return [...rows].sort(
    (a, b) =>
      compare(a.region, b.region) ||
      compare(filed(a), filed(b)) ||
      compare(choiceCity(a), choiceCity(b)),
  );
}

/**
 * The choices as a field dialog's options, for a fact that names a community: None first, then
 * each community under its region in the regions' order, by state and city within it
 * (`byState`), named and placed as the reader's own chooser rows them.
 */
export function communityOptions(choices: ReadonlyArray<CommunityChoice>) {
  const areas = [...new Set(choices.filter((c) => c.value).map((c) => c.area))];
  return [
    ...choices.filter((c) => !c.value).map((c) => ({ value: c.value, label: c.label })),
    ...areas.flatMap((area) =>
      byState(choices.filter((c) => c.value && c.area === area)).map((c) => ({
        value: c.value,
        label: choiceTitle(c),
        subtitle: choiceWhere(c) || undefined,
        group: c.areaTitle || "Elsewhere",
      })),
    ),
  ];
}

/** The community a fact names, as its chooser names it, or None. */
export function namedChoice(choices: ReadonlyArray<CommunityChoice>, value: string) {
  const c = choices.find((c) => c.value === value);
  return c?.value ? choiceTitle(c) : "None";
}
