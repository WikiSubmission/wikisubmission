import { atLeast, COMMUNITY_ID, isUuid } from "@ws/db";
import { HStack, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { MapLinks } from "../../../../../../../../components/map-links";
import { locationName } from "../../../../../../../../lib/communities/address";
import { pageMeta } from "../../../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../../../_frame/access";
import { RemoveRecord } from "../../../../../../_frame/remove-record";
import { SheetTitle } from "../../../../../../_frame/sheet-frame";
import { Group } from "../../../../../../_frame/tab-page";
import { removeLocation, unlinkLocation } from "../../../../actions/locations";
import { communityHref, locationHref } from "../../../../links";
import { community, linkedTo, location } from "../../../../reads";
import { LinkedTo } from "../../linked-to";
import { LocationFacts } from "../../parts";

type Params = { params: Promise<{ id: string; location: string }> };

export async function generateMetadata({ params }: Params) {
  const p = await params;
  return pageMeta({
    kind: "page",
    title: "Location",
    description:
      "One place a community gathers: its address, placed on the map, and what to know about it.",
    path: locationHref(decodeURIComponent(p.id), decodeURIComponent(p.location)),
    index: false,
  });
}

/**
 * One location, a page within the community's sheet: its address (placed by Google as it is
 * typed), the label it may carry, notes and the ways to reach it, the ways to open it in maps, the communities that gather there,
 * and the way to take it off this one, or, for a developer, to remove it altogether.
 */
export default async function LocationPage({ params }: Params) {
  const p = await params;
  const id = decodeURIComponent(p.id);
  const n = decodeURIComponent(p.location);
  const { viewer } = await requireTool("physical", locationHref(id, n));
  if (!COMMUNITY_ID.test(id) || !isUuid(n)) notFound();
  const [c, l, linked] = await Promise.all([
    community(id),
    location(n),
    linkedTo("community_locations", n),
  ]);
  if (!c || !l || !linked.some((x) => x.id === id)) notFound();
  return (
    <>
      <SheetTitle
        title={locationName(l)}
        caption={c.name}
        back={{ label: c.name, href: communityHref(c.id) }}
      />
      <VStack spacing="lg" alignment="leading">
        <VStack spacing="md" className="w-full">
          <LocationFacts location={l} country={c.country} />
          <MapLinks
            place={{
              name: locationName(l),
              latitude: l.latitude,
              longitude: l.longitude,
              placeId: l.place_id,
            }}
          />
        </VStack>
        <Group id="communities" title="Used by">
          <LinkedTo communities={linked} />
        </Group>
        <HStack wrap>
          <RemoveRecord
            label={`Remove from ${c.name}`}
            note={`${locationName(l)} will no longer be one of ${c.name}'s places; it stays for any other community.`}
            remove={unlinkLocation.bind(null, c.id, l.id)}
            back={communityHref(c.id)}
          />
          {atLeast(viewer.role, "developer") ? (
            <RemoveRecord
              label="Remove location"
              note={`${locationName(l)} will be gone from every community.`}
              remove={removeLocation.bind(null, l.id)}
              back={communityHref(c.id)}
            />
          ) : null}
        </HStack>
      </VStack>
    </>
  );
}
