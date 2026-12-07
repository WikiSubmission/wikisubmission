import { Flag, HStack } from "@ws/ui";
import { countryName } from "../../../../../lib/communities/time";
import type { Represented } from "../reads";

/**
 * The communities a person or a place stands for, each by its name alone (Los Angeles) after its
 * country's flag, as the list of places sets them, one after another on the line, and one under another with no gap
 * where the cell is too narrow for the line.
 */
export function CommunityNames({ communities }: { communities: Represented[] }) {
  if (!communities.length) return "None";
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-sm">
      {communities.map((c) => (
        <HStack key={c.id} as="span" spacing="xs" className="inline-flex">
          <Flag country={c.country} name={countryName(c.country)} />
          <span>{c.name}</span>
        </HStack>
      ))}
    </span>
  );
}

/**
 * Shared records under each region they stand in, in the areas' order and those in none last,
 * as the places are on Physical: a record with communities in two regions is under both, with
 * each region's communities alone beside it. Within a region the records keep their order.
 */
export function byRegion<T extends { communities: Represented[] }>(
  rows: T[],
  order: readonly string[],
): Array<{ area: string; rows: Array<T & { here: Represented[] }> }> {
  return order
    .map((area) => ({
      area,
      rows: rows.flatMap((r) => {
        const here = r.communities.filter((c) => c.area === area);
        return here.length ? [{ ...r, here }] : [];
      }),
    }))
    .filter((g) => g.rows.length);
}
