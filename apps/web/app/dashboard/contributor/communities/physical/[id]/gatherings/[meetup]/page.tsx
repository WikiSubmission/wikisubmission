import { COMMUNITY_ID, isUuid } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import { ArrowOutGlyph, ButtonLink, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { MapLinks } from "../../../../../../../../components/map-links";
import { locationName } from "../../../../../../../../lib/communities/address";
import { gatheringName } from "../../../../../../../../lib/communities/time";
import { pageMeta } from "../../../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../../../_frame/access";
import { RemoveRecord } from "../../../../../../_frame/remove-record";
import { SheetTitle } from "../../../../../../_frame/sheet-frame";
import { removeMeetup } from "../../../../actions/meetups";
import { communityHref, meetupHref, publicHref } from "../../../../links";
import { community, locationsOf, meetup, meetupKindChoices, meetupWords } from "../../../../reads";
import { MeetupFacts } from "../../parts";

type Params = { params: Promise<{ id: string; meetup: string }> };

export async function generateMetadata({ params }: Params) {
  const p = await params;
  return pageMeta({
    kind: "page",
    title: "Gathering",
    description: "One of a community's gatherings: its name, when it falls and where.",
    path: meetupHref(decodeURIComponent(p.id), decodeURIComponent(p.meetup)),
    index: false,
  });
}

/**
 * One gathering, a page within the community's sheet: its facts (its name, when it falls, its
 * times, where, its tags and its notes), the ways to open its place in maps, and at the foot the
 * way to remove it and, once the community is public, its page on the site. A new gathering opens
 * here from Add a gathering, for the long notes to be set.
 */
export default async function MeetupPage({ params }: Params) {
  const p = await params;
  const id = decodeURIComponent(p.id);
  const n = decodeURIComponent(p.meetup);
  await requireTool("physical", meetupHref(id, n));
  if (!COMMUNITY_ID.test(id) || !isUuid(n)) notFound();
  const [c, m, locations, kinds, words] = await Promise.all([
    community(id),
    meetup(n),
    locationsOf(id),
    meetupKindChoices(),
    meetupWords(),
  ]);
  if (!c || !m || m.community_id !== id) notFound();
  const kind = kinds.find((k) => k.value === m.kind)?.label ?? m.kind;
  const title = gatheringName(m, kind);
  const at = locations.find((l) => l.id === m.location_id);
  return (
    <>
      <SheetTitle
        title={title}
        caption={c.name}
        back={{ label: c.name, href: communityHref(c.id) }}
      />
      <PageSheetFooter>
        <div className="me-auto">
          <RemoveRecord
            label="Remove gathering"
            note={`The ${title} will be gone from ${c.name}.`}
            remove={removeMeetup.bind(null, m.id)}
            back={communityHref(c.id)}
          />
        </div>
        {c.published ? (
          <ButtonLink href={publicHref(c.id)} target="_blank" rel="noreferrer">
            <ArrowOutGlyph aria-hidden />
            Public page
          </ButtonLink>
        ) : null}
      </PageSheetFooter>
      <VStack spacing="md" alignment="leading" className="w-full">
        <MeetupFacts
          community={c.id}
          meetup={m}
          locations={locations.map((l) => ({ id: l.id, name: locationName(l) }))}
          names={words.names}
          tags={words.tags}
        />
        <MapLinks
          place={{
            name: at ? locationName(at) : "",
            latitude: at?.latitude ?? null,
            longitude: at?.longitude ?? null,
            placeId: at?.place_id ?? null,
          }}
        />
      </VStack>
    </>
  );
}
