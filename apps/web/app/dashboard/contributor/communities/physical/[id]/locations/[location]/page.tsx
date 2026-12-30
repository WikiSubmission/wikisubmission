import { atLeast, COMMUNITY_ID } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import { VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { MapLinks } from "../../../../../../../../components/map-links";
import { locationName } from "../../../../../../../../lib/communities/address";
import { addressed } from "../../../../../../../../lib/dashboard/codes";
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
    path: locationHref(decodeURIComponent(p.id), { code: p.location }),
    index: false,
  });
}

/**
 * One location, a page within the community's sheet: its address (placed by Google as it is
 * typed), the label it may carry, notes and the ways to reach it, the ways to open it in maps,
 * the communities that gather there, and at the foot, for a developer, Remove, which takes it off
 * every community, and Unlink, which takes it off this one.
 */
export default async function LocationPage({ params }: Params) {
  const p = await params;
  const id = decodeURIComponent(p.id);
  const { viewer } = await requireTool("physical", locationHref(id, { code: p.location }));
  if (!COMMUNITY_ID.test(id)) notFound();
  const n = await addressed("locations", p.location);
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
      <PageSheetFooter>
        {atLeast(viewer.role, "developer") ? (
          <div className="me-auto">
            <RemoveRecord
              label="Remove location"
              note={`${locationName(l)} will be gone from every community.`}
              remove={removeLocation.bind(null, l.id)}
              back={communityHref(c.id)}
            />
          </div>
        ) : null}
        <RemoveRecord
          label="Unlink"
          confirm="Unlink"
          note={`${locationName(l)} will no longer be one of ${c.name}'s locations; it stays for any other community.`}
          remove={unlinkLocation.bind(null, c.id, l.id)}
          back={communityHref(c.id)}
        />
      </PageSheetFooter>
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
        <Group id="communities" title="Communities">
          <LinkedTo communities={linked} />
        </Group>
      </VStack>
    </>
  );
}
