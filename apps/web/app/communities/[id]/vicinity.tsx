import { dateAt } from "@ws/practices";
import {
  ButtonLink,
  ChevronGlyph,
  Disclosure,
  Grid,
  NavLink,
  Page,
  PageHeader,
  Text,
  VStack,
} from "@ws/ui";
import { notFound } from "next/navigation";
import { Branches } from "../../../components/communities/branches";
import { CommunityTile } from "../../../components/communities/community-tile";
import { UntilPill } from "../../../components/communities/until-pill";
import {
  type Contact,
  communityAreas,
  communityVicinities,
  type PublicMeetup,
  publishedCommunities,
  publishedCommunity,
  type Vicinity,
} from "../../../lib/communities";
import { areaOrder } from "../../../lib/communities/areas";
import { cityOf, reachable } from "../../../lib/communities/labels";
import { areaTone, together } from "../../../lib/communities/order";
import {
  bySoonest,
  gatheringName,
  listed,
  type NextGathering,
  scheduleWords,
  soonestFirst,
  sunPlaceOf,
  times,
  untilWords,
} from "../../../lib/communities/time";
import { vicinityHref, vicinityMembers } from "../../../lib/communities/vicinities";
import { communityViewer } from "../../../lib/communities/viewer";
import { communityStanding } from "../../../lib/dashboard/contributions-server";
import { JsonLd } from "../../../lib/meta/json-ld";
import { fitting, type PageMeta } from "../../../lib/meta/page-meta";
import { CommunitiesNotice } from "../parts";
import { ContactPersons } from "./details";
import { VicinityHelp } from "./help";

/** A vicinity that holds two published communities or more, with them, or null. */
export async function publishedVicinity(id: string) {
  const [vicinities, all] = await Promise.all([communityVicinities(), publishedCommunities()]);
  const vicinity = vicinities.find((v) => v.id === id);
  const members = vicinity ? vicinityMembers(id, all).sort(together) : [];
  return vicinity && members.length ? { vicinity, members } : null;
}

export function vicinityMeta(vicinity: Vicinity, cities: readonly string[]): PageMeta {
  return {
    kind: "page",
    title: `Communities in ${vicinity.title}`,
    description: fitting(
      `The communities of Submitters in ${vicinity.title} (${cities.join(", ")}): when each gathers, where, and the people to reach.`,
      `The communities of Submitters in ${vicinity.title}: when each gathers, where, and the people to reach.`,
      `Submitters' communities in ${vicinity.title}: when each gathers and where.`,
    ),
    path: vicinityHref(vicinity.id),
    // Its own card: its name over its picture, else its first place's.
    image: { kind: "vicinity", id: vicinity.id },
    breadcrumbs: [
      ["Communities", "/communities"],
      [vicinity.title, vicinityHref(vicinity.id)],
    ],
  };
}

/** One of a vicinity's gatherings, with the place that holds it. */
interface Held {
  group: PublicMeetup[];
  next: NextGathering | null;
  place: { id: string; city: string; today: string };
}

/**
 * A gathering on a vicinity's page, in brief: the chip saying how long until it meets, its name,
 * when it falls with its times, and the place that holds it, the way to that place's page, where
 * the rest of it is (where, the people to reach).
 */
function HeldGathering({ held, now }: { held: Held; now: Date }) {
  const { group, next, place } = held;
  const [first] = group;
  if (!first) return null;
  return (
    <VStack spacing="xs">
      {/* How long until it meets over its name, "In" rather than "Next in", since the line
          beneath already says how often. */}
      {next ? (
        <div>
          <UntilPill
            starts={next.starts.toISOString()}
            ends={next.ends?.toISOString() ?? null}
            repeats={false}
            said={untilWords(next, now, false)}
            live={next.starts <= now}
          />
        </div>
      ) : null}
      <Text as="h3" font="heading">
        {gatheringName(first, first.kindTitle)}
      </Text>
      <Text font="lead" color="secondary">
        {`${scheduleWords(first, place.today)}, ${listed(group.map(times))}`}
      </Text>
      <div>
        {/* The place in the accent, the way on to its own page, as the app sets it. */}
        <NavLink href={`/communities/${place.id}`} color="accent" className="gap-xs">
          {place.city}
          <ChevronGlyph aria-hidden />
        </NavLink>
      </div>
    </VStack>
  );
}

/**
 * A vicinity's page, its places in brief: its name, then every place in it side by side, each a
 * community's own tile, so Toronto and Vaughan are read as the places of one wider place; then
 * Upcoming gatherings, every gathering among them, the soonest to meet first, each with the place
 * that holds it; Contact persons, everyone to reach in any of them, each saying where; and Help
 * with these listings, Request to manage and Suggest a change for each. The rest of a place (where
 * it meets, its groups online, its prayer times) is on its own page, which its tile and each of
 * its gatherings open.
 */
export async function VicinityPage({ id }: { id: string }) {
  const found = await publishedVicinity(id);
  if (!found) notFound();
  const { vicinity, members } = found;
  const [areas, reader, full, standings] = await Promise.all([
    communityAreas(),
    communityViewer(),
    Promise.all(members.map((m) => publishedCommunity(m.id))),
    Promise.all(members.map((m) => communityStanding(m.id, m.area))),
  ]);
  const tone = areaTone(members[0]?.area ?? "", areaOrder(areas));
  const now = new Date();
  const places = full.flatMap((c) => (c ? [c] : []));
  // Every place's gatherings together, the soonest first across them; those with none ahead
  // follow, place by place.
  const held: Held[] = places
    .flatMap((c) => {
      const place = {
        id: c.id,
        city: cityOf(c),
        today: c.time_zone ? dateAt(now, c.time_zone) : now.toISOString().slice(0, 10),
      };
      return bySoonest(c.meetups, c.time_zone, now, sunPlaceOf(c)).map((g) => ({ ...g, place }));
    })
    .sort(soonestFirst);
  // Everyone to reach in any of the places, once each, in the places' order, saying where:
  // the places they answer for, where they are reached for more than one.
  const people = new Map<string, { contact: Contact; places: string[] }>();
  for (const c of places) {
    for (const contact of c.contacts.filter(reachable)) {
      const kept = people.get(contact.id);
      if (kept) kept.places.push(cityOf(c));
      else people.set(contact.id, { contact, places: [cityOf(c)] });
    }
  }
  // Its own picture, else the first any of its places has, as its tile and its card stand.
  const picture = vicinity.image_url || members.find((c) => c.image_url)?.image_url;
  return (
    <Page
      header={
        <VStack spacing="md" alignment="leading">
          <ButtonLink href="/communities" variant="glass">
            <ChevronGlyph direction="back" aria-hidden />
            Communities
          </ButtonLink>
          <PageHeader title={vicinity.title} onPicture={Boolean(picture)} />
        </VStack>
      }
      {...(picture ? { picture } : { backdrop: "meridians" as const })}
    >
      <JsonLd page={vicinityMeta(vicinity, members.map(cityOf))} />
      <VStack spacing="xl">
        <Grid as="ul" cols={3} lg={4} aria-label={vicinity.title}>
          {members.map((c) => (
            <li key={c.id} className="flex min-w-0 flex-col">
              <CommunityTile community={c} tone={tone} yours={c.id === reader?.community} />
            </li>
          ))}
        </Grid>
        <VStack spacing="xl" width="reading">
          {held.length ? (
            // Open at first, as Contact persons is; Help below them folded.
            <Disclosure heading="h2" defaultOpen summary="Upcoming gatherings">
              {/* Each gathering hung from the title on the page's tree, as a community's gatherings
                  hang their details, so the list reads as the section's. */}
              <div className="pt-md">
                <Branches>
                  {held.map((h) => (
                    <HeldGathering key={h.group[0]?.id} held={h} now={now} />
                  ))}
                </Branches>
              </div>
            </Disclosure>
          ) : null}
          {people.size ? (
            <ContactPersons
              people={[...people.values()].map(({ contact, places }) => ({
                contact,
                where: listed(places),
              }))}
              divided={held.length > 0}
            />
          ) : null}
          <VicinityHelp
            places={members.map((m, i) => ({
              id: m.id,
              city: cityOf(m),
              standing: standings[i] ?? "signin",
            }))}
            back={vicinityHref(vicinity.id)}
          />
          <CommunitiesNotice />
        </VStack>
      </VStack>
    </Page>
  );
}
