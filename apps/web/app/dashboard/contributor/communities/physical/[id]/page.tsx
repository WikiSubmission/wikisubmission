import { atLeast, COMMUNITY_ID } from "@ws/db";
import { ArrowOutGlyph, ButtonLink, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { communityAreas } from "../../../../../../lib/communities";
import { countryName } from "../../../../../../lib/communities/time";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { ChangesAction } from "../../../../_frame/changes-action";
import { RemoveRecord } from "../../../../_frame/remove-record";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { Group } from "../../../../_frame/tab-page";
import { removeCommunity } from "../../actions/community";
import { changesHref, communityHref, publicHref } from "../../links";
import {
  allContacts,
  allLocations,
  allVicinities,
  community,
  contactsOf,
  locationsOf,
  meetupKindChoices,
  meetupsOf,
  meetupWords,
} from "../../reads";
import { CommunityImage } from "./community-image";
import { ContactList, LocationList, MeetupList } from "./lists";
import { CommunityFacts } from "./parts";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  // The tab reads the community by its name, as its sheet does; an id that names none says so.
  const c = COMMUNITY_ID.test(id) ? await community(id) : null;
  return pageMeta({
    kind: "page",
    title: c?.name ?? "Community",
    description:
      "One of the submitters' communities: where it is, when and where it meets, and the people to reach.",
    path: communityHref(id),
    index: false,
  });
}

/**
 * One community, in the sheet over the places: its facts, Public the last of them; its locations
 * and its contacts as tables, each a record shared with other communities and each opening a page
 * within the sheet, with one pill that adds a new one or links one that matches, in the cutout while the table is empty and beneath it after; its gatherings as a
 * table after the contacts, each a page within the sheet, with Add a gathering the same way; its
 * picture, which the public tile takes as its backdrop; its changes a page within the sheet, from
 * the clock in the bar; and, for a developer, Remove at the foot.
 */
export default async function CommunitySheet({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  const { tool, viewer } = await requireTool("physical", communityHref(id));
  if (!COMMUNITY_ID.test(id)) notFound();
  const [
    c,
    meetups,
    contacts,
    locations,
    everyContact,
    everyLocation,
    areas,
    kinds,
    words,
    vicinities,
  ] = await Promise.all([
    community(id),
    meetupsOf(id),
    contactsOf(id),
    locationsOf(id),
    allContacts(),
    allLocations(),
    communityAreas(),
    meetupKindChoices(),
    meetupWords(),
    allVicinities(),
  ]);
  if (!c) notFound();
  const where = [c.locality, c.region, countryName(c.country)].filter(Boolean).join(", ");
  return (
    <>
      <SheetTitle title={c.name} caption={where || c.id} />
      <ChangesAction href={changesHref(c.id)} />
      <VStack spacing="lg">
        {/* Once public, the way to its page on the site, in a tab of its own, as a pill beneath
            the facts as Add a location stands beneath the locations. */}
        <VStack spacing="xs">
          <CommunityFacts
            community={c}
            vouches={atLeast(viewer.role, "admin")}
            renames={atLeast(viewer.role, "developer")}
            areas={areas}
            vicinities={vicinities}
          />
          {c.published ? (
            <div>
              <ButtonLink
                variant="primary"
                href={publicHref(c.id)}
                target="_blank"
                rel="noreferrer"
              >
                See public page
                <ArrowOutGlyph aria-hidden />
              </ButtonLink>
            </div>
          ) : null}
        </VStack>
        <Group id="locations" title="Locations">
          <LocationList community={c.id} locations={locations} every={everyLocation} />
        </Group>
        <Group id="contacts" title="Contacts">
          <ContactList community={c.id} contacts={contacts} every={everyContact} />
        </Group>
        <Group id="gatherings" title="Gatherings">
          <MeetupList
            community={c.id}
            meetups={meetups}
            kinds={kinds}
            locations={locations}
            words={words}
          />
        </Group>
        <Group id="image" title="Image">
          <CommunityImage id={c.id} name={c.name} url={c.image_url} />
        </Group>
        {atLeast(viewer.role, "developer") ? (
          <div>
            <RemoveRecord
              label="Remove community"
              note={`${c.name} and its gatherings will be gone; its contacts and locations stay, shared as they are.`}
              remove={removeCommunity.bind(null, c.id)}
              back={tool.href}
            />
          </div>
        ) : null}
      </VStack>
    </>
  );
}
