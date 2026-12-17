import { dateAt } from "@ws/practices";
import { Disclosure, Grid, List, Page, PageHeader, Row, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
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
  dateWords,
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
import { TrailBack } from "../trail-back";
import { AlsoNearby } from "./also-nearby";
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
  place: { id: string; city: string; today: string; zone: string | null };
}

/** The gatherings that next meet on one day, or with no meeting ahead (`day` null). */
interface Day {
  day: string | null;
  held: Held[];
}

/** The gatherings in their order, soonest first, a run of them for each day they next meet. */
function days(held: readonly Held[]): Day[] {
  const out: Day[] = [];
  for (const h of held) {
    const day = h.next && h.place.zone ? dateAt(h.next.starts, h.place.zone) : null;
    const last = out.at(-1);
    if (last && last.day === day) last.held.push(h);
    else out.push({ day, held: [h] });
  }
  return out;
}

/** A day's name over its gatherings: Today, Tomorrow, or its date. */
function dayWords(day: string, today: string) {
  if (day === today) return "Today";
  const tomorrow = new Date(`${today}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  return day === tomorrow.toISOString().slice(0, 10) ? "Tomorrow" : dateWords(day, today);
}

/**
 * A vicinity's gatherings as an agenda: a day's name under the chip saying how long until its first
 * gathering, then a row for each gathering that next meets
 * on it, its name, the place that holds it and how often beneath, and its times at the trailing end; the
 * row the way to the place's page, where the rest of it is. Those with no meeting ahead close it
 * under Later, each saying when it falls. One under way is the live row.
 */
function Agenda({ held, now }: { held: readonly Held[]; now: Date }) {
  const today = held[0]?.place.today ?? now.toISOString().slice(0, 10);
  return (
    <VStack spacing="lg">
      {days(held).map(({ day, held: on }) => (
        <VStack
          key={day ?? "later"}
          as="section"
          spacing="sm"
          aria-label={day ? dayWords(day, today) : "Later"}
        >
          {/* How long until the day's first gathering, once over the day rather than on each
              row: "In", since each row says how often. */}
          <VStack spacing="xs" alignment="leading">
            {on[0]?.next ? (
              <UntilPill
                starts={on[0].next.starts.toISOString()}
                ends={on[0].next.ends?.toISOString() ?? null}
                repeats={false}
                zone={on[0].place.zone}
                said={untilWords(on[0].next, now, false, on[0].place.zone)}
                live={on[0].next.starts <= now}
              />
            ) : null}
            <Text as="h3" font="heading">
              {day ? dayWords(day, today) : "Later"}
            </Text>
          </VStack>
          <List as="ul">
            {on.map(({ group, next, place }) => {
              const [first] = group;
              if (!first) return null;
              const when = scheduleWords(first, place.today);
              return (
                <li key={first.id}>
                  <Row
                    href={`/communities/${place.id}`}
                    title={gatheringName(first, first.kindTitle)}
                    meta={`${place.city} · ${when}`}
                    trailing={listed(group.map(times))}
                    live={Boolean(next && next.starts <= now && (next.ends ?? next.starts) > now)}
                    wrap
                  />
                </li>
              );
            })}
          </List>
        </VStack>
      ))}
    </VStack>
  );
}

/**
 * A vicinity's page, its places in brief: its name, then every place in it side by side, each a
 * community's own tile, so Toronto and Vaughan are read as the places of one wider place; then
 * Upcoming gatherings, every gathering among them as an agenda, a day at a time, the soonest
 * first, each a row with the place that holds it; Contact persons, everyone to reach in any of them, each saying where; Help
 * with these listings, Request to manage and Suggest a change for each; and Also nearby, the
 * communities around it (`AlsoNearby`), as a community's page closes. The rest of a place (where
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
        zone: c.time_zone,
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
          <TrailBack path={vicinityHref(vicinity.id)} />
          <PageHeader title={vicinity.title} onPicture={Boolean(picture)} ledeSpace />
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
              <div className="pt-md">
                <Agenda held={held} now={now} />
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
          <AlsoNearby of={members} own={reader?.community} />
          <CommunitiesNotice />
        </VStack>
      </VStack>
    </Page>
  );
}
