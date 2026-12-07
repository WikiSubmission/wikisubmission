import { COMMUNITY_ID } from "@ws/db";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../../_frame/access";
import { SheetTitle } from "../../../../../_frame/sheet-frame";
import { communityHref, locationsHref } from "../../../links";
import { allLocations, community, locationsOf } from "../../../reads";
import { LocationList } from "../lists";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  return pageMeta({
    kind: "page",
    title: "Locations",
    description:
      "The places a community gathers, where its gatherings are held and where newcomers can find it.",
    path: locationsHref(id),
    index: false,
  });
}

/**
 * A community's locations on their own, a page within its sheet with back to the community: the
 * list the peek on Physical opens, where they are added, linked, and opened to change or take off.
 */
export default async function LocationsPage({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  await requireTool("physical", locationsHref(id));
  if (!COMMUNITY_ID.test(id)) notFound();
  const [c, locations, every] = await Promise.all([community(id), locationsOf(id), allLocations()]);
  if (!c) notFound();
  return (
    <>
      <SheetTitle
        title="Locations"
        caption={c.name}
        back={{ label: c.name, href: communityHref(c.id) }}
      />
      <LocationList community={c.id} locations={locations} every={every} />
    </>
  );
}
