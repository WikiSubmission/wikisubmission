import { GEOMETRY_TONES, type GeometryTone } from "@ws/ui";
import type { PublicCommunity } from "./index";
import { countryName } from "./time";

/**
 * Within an area, the places keep together by country, then by the order a keeper dragged them
 * into (`position`, 0 where none was set), then by region (a state, a province) and name, so
 * until an order is set two communities in one state stand side by side.
 */
export const together = (a: PublicCommunity, b: PublicCommunity) =>
  countryName(a.country).localeCompare(countryName(b.country)) ||
  a.position - b.position ||
  a.region.localeCompare(b.region) ||
  a.name.localeCompare(b.name);

/** An area's tone, the same on the index and on its own page: by its place in the areas' order. */
export const areaTone = (area: string, order: readonly string[]): GeometryTone => {
  const i = Math.max(0, order.indexOf(area));
  return GEOMETRY_TONES[i % GEOMETRY_TONES.length] ?? "indigo";
};
