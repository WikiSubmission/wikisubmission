import { atLeast, COMMUNITY_ID } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import { VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { communityAreas } from "../../../../../../lib/communities";
import { countryName } from "../../../../../../lib/communities/time";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { ChangesAction } from "../../../../_frame/changes-action";
import { PublicPage } from "../../../../_frame/public-page";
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
import { ContactAdd, ContactList, LocationAdd, LocationList, MeetupAdd, MeetupList } from "./lists";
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
 * within the sheet, with one button that adds a new one or links one that matches, in the cutout
 * while the table is empty and beneath it after; its gatherings as a
 * table after the contacts, each a page within the sheet, with Add a gathering the same way; its
 * picture, which the public tile takes as its backdrop; its changes a page within the sheet, from
 * the clock in the bar; and at the foot, for a developer, Remove, and once it is public, the
 * way to its page on the site.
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
      <PageSheetFooter>
        {atLeast(viewer.role, "developer") ? (
          <div className="me-auto">
            <RemoveRecord
              label="Remove community"
              note={`${c.name} and its gatherings will be gone; its contacts and locations stay, shared as they are.`}
              remove={removeCommunity.bind(null, c.id)}
              back={tool.href}
            />
          </div>
        ) : null}
        {c.published ? <PublicPage href={publicHref(c.id)} /> : null}
      </PageSheetFooter>
      <VStack spacing="lg">
        <CommunityFacts
          community={c}
          vouches={atLeast(viewer.role, "admin")}
          renames={atLeast(viewer.role, "developer")}
          areas={areas}
          vicinities={vicinities}
        />
        <Group
          id="locations"
          title="Locations"
          add={
            locations.length ? (
              <LocationAdd community={c.id} locations={locations} every={everyLocation} glyph />
            ) : null
          }
        >
          <LocationList community={c.id} locations={locations} every={everyLocation} headed />
        </Group>
        <Group
          id="contacts"
          title="Contacts"
          add={
            contacts.length ? (
              <ContactAdd community={c.id} contacts={contacts} every={everyContact} glyph />
            ) : null
          }
        >
          <ContactList community={c.id} contacts={contacts} every={everyContact} headed />
        </Group>
        <Group
          id="gatherings"
          title="Gatherings"
          add={
            meetups.length ? (
              <MeetupAdd community={c.id} locations={locations} words={words} glyph />
            ) : null
          }
        >
          <MeetupList
            headed
            community={c.id}
            meetups={meetups}
            kinds={kinds}
            locations={locations}
            words={words}
          />
        </Group>
        <Group id="picture" title="Picture">
          <CommunityImage id={c.id} name={c.name} url={c.image_url} />
        </Group>
      </VStack>
    </>
  );
}
