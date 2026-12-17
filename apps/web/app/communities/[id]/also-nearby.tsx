import { Disclosure, Shelf } from "@ws/ui";
import { CommunityTile } from "../../../components/communities/community-tile";
import { ALSO_NEARBY } from "../../../content/communities";
import { communityAreas, publishedCommunities } from "../../../lib/communities";
import { areaOrder } from "../../../lib/communities/areas";
import { alsoNear } from "../../../lib/communities/near";
import { areaTone } from "../../../lib/communities/order";

/**
 * The other communities within a drive of a page's own (`of`: the community, or every place of a
 * vicinity), then the rest of the country, nearest first (`alsoNear`), as the index's tiles at the
 * larger size (two to a wide screen, one and a fifth on a phone), in a row that scrolls sideways;
 * open, unlike the sections above it, since it is the way on from the page. Nothing where there
 * are none.
 */
export async function AlsoNearby({
  of,
  own,
}: {
  of: Parameters<typeof alsoNear>[0];
  /** The reader's own community, marked on its tile. */
  own: string | null | undefined;
}) {
  const [all, areas] = await Promise.all([publishedCommunities(), communityAreas()]);
  const nearby = alsoNear(of, all);
  if (!nearby.length) return null;
  const order = areaOrder(areas);
  return (
    <Disclosure
      heading="h2"
      defaultOpen
      className="border-t border-hairline-1 pt-xl"
      summary={ALSO_NEARBY}
    >
      <div className="pt-md">
        <Shelf label={ALSO_NEARBY} size="extraLarge">
          {nearby.map((n) => (
            <CommunityTile
              key={n.id}
              community={n}
              tone={areaTone(n.area, order)}
              yours={n.id === own}
            />
          ))}
        </Shelf>
      </div>
    </Disclosure>
  );
}
