import { Artwork, CheckSeal, Row } from "@ws/ui";
import { YOUR_COMMUNITY } from "../../content/communities";
import type { PublicCommunity } from "../../lib/communities";
import { cityOf, stateOf } from "../../lib/communities/labels";
import { countryName } from "../../lib/communities/time";
import { type ListedPlace, vicinityHref, vicinityWhere } from "../../lib/communities/vicinities";
import { NearYou } from "./community-tile";

/**
 * A place as a row, where the page lists the places rather than shelving their cards: its picture
 * (the tile's pattern where it has none), its city or its vicinity's name with where it is beneath,
 * as its card says them, and the seal or Nearby at its end. The app's list of every community sets its rows so (`CommunitySearch`). A
 * vicinity of one place opens that place itself, as its card does.
 */
export function PlaceRow({
  place: p,
  near,
  own,
  named = false,
}: {
  place: ListedPlace;
  near?: ReadonlySet<string> | undefined;
  own?: string | null | undefined;
  /** Its country in place of its state, for an area of many countries. */
  named?: boolean;
}) {
  const members: readonly PublicCommunity[] = p.kind === "vicinity" ? p.members : [p.community];
  const [only] = members.length === 1 ? members : [];
  const picture =
    p.kind === "vicinity"
      ? p.vicinity.image_url || members.find((c) => c.image_url)?.image_url
      : p.community.image_url;
  const yours = members.some((c) => c.id === own);
  const close = members.some((c) => near?.has(c.id));
  return (
    <Row
      href={
        p.kind === "community" || only
          ? `/communities/${(only ?? members[0])?.id}`
          : vicinityHref(p.vicinity.id)
      }
      artwork={
        <Artwork
          src={picture || null}
          seed={p.kind === "vicinity" ? `vicinity-${p.vicinity.id}` : `community-${p.community.id}`}
          size="fill"
          glyph={false}
          className="h-full rounded-none"
        />
      }
      title={p.kind === "vicinity" ? p.vicinity.title : cityOf(p.community)}
      meta={
        p.kind === "vicinity"
          ? vicinityWhere(p.members)
          : named
            ? countryName(p.community.country)
            : stateOf(p.community)
      }
      trailing={
        yours ? <CheckSeal label={YOUR_COMMUNITY.title} /> : close ? <NearYou /> : undefined
      }
    />
  );
}
