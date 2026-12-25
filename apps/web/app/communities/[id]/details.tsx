import { addCalendarDays, dateAt } from "@ws/practices";
import { site } from "@ws/site";
import {
  ArrowOutGlyph,
  ButtonLink,
  CalendarGlyph,
  Disclosure,
  EmptyState,
  GlobeGlyph,
  HStack,
  Lede,
  LocationGlyph,
  PersonGlyph,
  Pill,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import type { ReactNode } from "react";
import { Branches } from "../../../components/communities/branches";
import { LocalTime } from "../../../components/communities/local-time";
import { OnlineList } from "../../../components/communities/online-list";
import { ContactWays, hostOf, PlaceWays } from "../../../components/communities/reach";
import { UntilPill } from "../../../components/communities/until-pill";
import { MapLinks, MapsArrow } from "../../../components/map-links";
import { AREA_ONLY, NO_GATHERING, PLACE_ONLY } from "../../../content/communities";
import type { CommunityPage, Contact, PublicMeetup } from "../../../lib/communities";
import { addressLines, locationName } from "../../../lib/communities/address";
import { cityOf, reachable } from "../../../lib/communities/labels";
import {
  bySoonest,
  dateWords,
  gatheringName,
  listed,
  type NextGathering,
  scheduleWords,
  startWords,
  sunPlaceOf,
  times,
  untilWords,
  zoneWords,
} from "../../../lib/communities/time";
import { timeOfDay } from "../../../lib/format";

/*
 * What a community's page says of it, below its name and above its prayer times: the
 * description, its gatherings, its other places, the people to reach and its groups online.
 */

/**
 * A place, under its glyph: its street as the lead and the rest of its address on one line under
 * it, then (where the gathering meets at several places) its times there, its notes, and one row
 * of small buttons, Address first (the maps and the copy), then its ways to reach it
 * (`PlaceWays`). A place given only as its area (`approximate`) leads with the area alone and
 * its times under it, the arrow into maps beside it, then says so and where to ask for the exact
 * address (`ask`), in place of Address, which would offer the area as the door.
 */
function PlaceBlock({
  l,
  at,
  ask,
}: {
  l: NonNullable<PublicMeetup["location"]>;
  at?: string | undefined;
  ask: ReactNode;
}) {
  const lines = addressLines(l.address);
  const place = {
    name: locationName(l),
    latitude: l.latitude,
    longitude: l.longitude,
    placeId: l.place_id,
  };
  if (l.approximate)
    // Its area alone, the country left to the page's place, its times under it as When sets
    // them, and the arrow into maps beside it, so a reader can see where the area is.
    return (
      <DetailBlock
        glyph={LocationGlyph}
        lead={[lines[0] ?? locationName(l), ...(at ? [at] : [])]}
        trailing={<MapsArrow place={place} />}
      >
        {ask}
        {l.notes ? (
          <Text font="subhead" color="secondary">
            {l.notes}
          </Text>
        ) : null}
        {l.website || l.phone || l.email || l.instagram ? (
          <HStack spacing="xs" wrap>
            <PlaceWays place={l} />
          </HStack>
        ) : null}
      </DetailBlock>
    );
  // The street, then the rest of the address on one line ("Tucson, AZ 85712, USA").
  const [street, ...rest] = lines;
  return (
    <DetailBlock
      glyph={LocationGlyph}
      lead={street ? [street, ...(rest.length ? [rest.join(", ")] : [])] : [locationName(l)]}
    >
      {at ? (
        <Text font="subhead" color="secondary">
          {at}
        </Text>
      ) : null}
      {l.notes ? (
        <Text font="subhead" color="secondary">
          {l.notes}
        </Text>
      ) : null}
      {/* Address first, under the address it opens, then the ways to reach the place. */}
      <MapLinks compact address={l.address} place={place} after={<PlaceWays place={l} />} />
    </DetailBlock>
  );
}

/**
 * One of a gathering's details with no card and no label: its glyph in a narrow leading column,
 * level with the first line, saying what it is (the calendar for when, the pin for where); its
 * lead beside it in the lead's size, a step under the gathering's name, the first line in the
 * first ink and the rest in the second; then what else it holds, indented with it, so the
 * gathering's name above reads as the heading and these as its parts.
 */
function DetailBlock({
  glyph: Glyph,
  lead,
  trailing,
  children,
}: {
  glyph: typeof LocationGlyph;
  lead: readonly string[];
  /** Set inline after the lead's first line: the arrow into maps for a place given as its area. */
  trailing?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <HStack spacing="sm" alignment="top">
      {/* A line of the lead's height (an empty character gives the line its box), so the glyph
          centers on the first line of the lead beside it, where the connector's tick meets it. */}
      <Text as="span" font="lead" aria-hidden className="flex shrink-0 items-center">
        <Glyph color="secondary" />
        {"\u200b"}
      </Text>
      {/* What it holds a short step under the lead, so it reads as the lead's own. */}
      <VStack spacing="xs" className="min-w-0 flex-1">
        <div className="flex flex-col">
          {/* The first line says it (the schedule, the street); what follows fills it in. */}
          {lead.map((line, i) => (
            // A line that carries the arrow is a row centering it on the words, and a block,
            // since its menu is one and a paragraph holds none.
            <Text
              key={line}
              as={i === 0 && trailing ? "div" : "p"}
              font="lead"
              color={i === 0 ? "primary" : "secondary"}
              // The lines after the first sit close under it, as one address or one schedule; the
              // first keeps the role's full line, which the glyph and the connector meet.
              {...(i === 0 && trailing
                ? { className: "flex items-center gap-xs" }
                : i > 0
                  ? { className: "leading-tight" }
                  : {})}
            >
              {i === 0 && trailing ? (
                <>
                  <span>{line}</span>
                  {trailing}
                </>
              ) : (
                line
              )}
            </Text>
          ))}
        </div>
        {children}
      </VStack>
    </HStack>
  );
}

/** Each tag once, whatever its case, in the order the gatherings give them. */
const tagsOf = (group: readonly PublicMeetup[]) => [
  ...new Map(group.flatMap((m) => m.tags.map((t) => [t.toLowerCase(), t] as const))).values(),
];

/**
 * A gathering within the page's Gatherings: its name in the heading's size under the section's
 * title, one row of chips under it, how long until it next meets (`untilWords`, where the
 * community keeps a clock) and then its tags, its notes, then its details with no cards and no
 * tree of their own, each under its glyph, close together. When says the schedule
 * ("Every Friday") and the times on the community's clock; Where, the place, with the ways to
 * reach it, open it in maps and copy its address. The sittings of one gathering (the Friday
 * prayer at noon and at one) share the schedule: at one place the times are listed once; at
 * several, When lists the starts and each place carries its own times. A gathering with no place
 * has no Where.
 *
 * One that starts by the sun says so ("1 hour before sunrise") and, under it, the time that
 * comes to on the day it next meets ("5:21 AM today"). One that meets online names the clock its
 * times are on, since its readers are on others, then the same on the reader's own clock, in
 * brackets close under it (`LocalTime`), and closes with where it meets online: the link's host
 * and Join.
 */
function Gathering({
  name,
  group,
  today,
  next,
  zone,
  now,
  ask,
}: {
  name: string;
  group: readonly PublicMeetup[];
  today: string;
  /** When it next meets; null where none is ahead or known. */
  next: NextGathering | null;
  /** The community's zone, where it keeps a clock. */
  zone: string | null;
  now: Date;
  /** Where to ask for the exact address of a place given only as its area. */
  ask: ReactNode;
}) {
  const [first] = group;
  if (!first) return null;
  // The places of the group's sittings, each once, in the order they come.
  const places = [
    ...new Map(
      group.flatMap((m) => (m.location ? [[m.location.id, m.location] as const] : [])),
    ).values(),
  ];
  const several = places.length > 1 || (places.length === 1 && group.some((m) => !m.location));
  const at = (where: string | null) =>
    listed(group.filter((m) => (m.location?.id ?? null) === where).map(times));
  const notes = [...new Set(group.map((m) => m.notes).filter(Boolean))];
  const tags = tagsOf(group);
  const when = several ? listed(group.map(startWords)) : at(places[0]?.id ?? null);
  const repeats = first.repeat !== "once";
  // Where it meets online, each link once.
  const links = [...new Set(group.flatMap((m) => (m.url ? [m.url] : [])))];
  const clockName = links.length && zone ? zoneWords(zone, next?.starts ?? now) : "";
  // The day its next start by the sun falls on, as a reader says it.
  const sunDay =
    !next || !zone || !group.some((m) => m.sun)
      ? ""
      : next.date === today
        ? "today"
        : next.date === addCalendarDays(today, 1)
          ? "tomorrow"
          : `on ${dateWords(next.date, today)}`;
  const sunClock =
    sunDay && next && zone
      ? `${timeOfDay(next.starts, { timeZone: zone })} ${sunDay}${clockName ? `, ${clockName}` : ""}`
      : "";
  return (
    // The name alone heads the gathering, never a sentence with its time; one row of chips under
    // it, how long until it meets and then its tags.
    <VStack spacing="xs">
      <Text as="h3" font="heading">
        {name}
      </Text>
      {next || tags.length ? (
        <HStack spacing="xs" wrap>
          {next ? (
            <UntilPill
              starts={next.starts.toISOString()}
              ends={next.ends?.toISOString() ?? null}
              repeats={repeats}
              zone={zone}
              said={untilWords(next, now, repeats, zone)}
              live={next.starts <= now}
            />
          ) : null}
          {tags.map((t) => (
            <Pill key={t}>{t}</Pill>
          ))}
        </HStack>
      ) : null}
      <VStack spacing="md" className="pt-sm">
        {notes.map((note) => (
          <Text key={note} color="secondary">
            {note}
          </Text>
        ))}
        {/* Its details under its name, each under its glyph, with no tree of their own: the
            gathering already hangs on the section's. */}
        <VStack spacing="md">
          {[
            // The times on the community's clock, its zone named only for a gathering online.
            <DetailBlock
              key="when"
              glyph={CalendarGlyph}
              lead={[
                scheduleWords(first, today),
                clockName && !sunClock ? `${when}, ${clockName}` : when,
              ]}
            >
              {sunClock ? (
                <Text font="subhead" color="secondary">
                  {sunClock}
                </Text>
              ) : null}
              {links.length && next && zone ? (
                <LocalTime
                  starts={next.starts.toISOString()}
                  ends={next.ends?.toISOString() ?? null}
                  zone={zone}
                />
              ) : null}
            </DetailBlock>,
            // Each place under its own pin.
            ...places.map((l) => (
              <PlaceBlock key={l.id} l={l} at={several ? at(l.id) : undefined} ask={ask} />
            )),
            // Where it meets online, under the globe: the link's host, and the way in.
            ...links.map((url) => (
              <DetailBlock key={url} glyph={GlobeGlyph} lead={["Online", hostOf(url)]}>
                <div>
                  <ButtonLink
                    variant="glass"
                    size="small"
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Join online, ${hostOf(url)}`}
                  >
                    Join
                    <ArrowOutGlyph aria-hidden />
                  </ButtonLink>
                </div>
              </DetailBlock>
            )),
          ]}
        </VStack>
      </VStack>
    </VStack>
  );
}

/**
 * The people to reach, set as the gatherings' details are: each under the person's glyph, the
 * name leading and the ways beneath, hung from the section's title and folded by its chevron, the
 * section set apart by a hairline where something stands above it. On a vicinity's page each
 * says where under the name (`where`), its places there being several.
 */
export function ContactPersons({
  people,
  divided,
}: {
  people: readonly { contact: Contact; where?: string }[];
  divided: boolean;
}) {
  return (
    <Disclosure
      heading="h2"
      defaultOpen
      {...(divided ? { className: "border-t border-hairline-1 pt-xl" } : {})}
      summary="Contact persons"
    >
      <div className="pt-md">
        <Branches>
          {people.map(({ contact, where }) => (
            <DetailBlock key={contact.id} glyph={PersonGlyph} lead={[contact.short_name ?? ""]}>
              {where ? (
                <Text font="subhead" color="secondary">
                  {where}
                </Text>
              ) : null}
              <ContactWays contact={contact} />
            </DetailBlock>
          ))}
        </Branches>
      </div>
    </Disclosure>
  );
}

/**
 * A community's description, then its gatherings in one section under Gatherings, the soonest to
 * meet first, its other places closing it; or, with none, its places and where to ask; then the
 * people to reach and its groups online, each a section of its own. With no gathering set it
 * sends a reader to the people, and with none of those to the organization's own address.
 */
export function CommunityDetails({ c, now }: { c: CommunityPage; now: Date }) {
  // The community's day, for a date's year and a repeat that has not begun.
  const today = c.time_zone ? dateAt(now, c.time_zone) : now.toISOString().slice(0, 10);
  // Every contact a published community has, past those with no way yet to reach them.
  const contacts = c.contacts.filter(reachable);
  const set = bySoonest(c.meetups, c.time_zone, now, sunPlaceOf(c));
  const gatheredAt = new Set(c.meetups.map((m) => m.location?.id));
  const others = c.locations.filter((l) => !gatheredAt.has(l.id));
  const write = (
    <TextLink
      href={`mailto:${site.contact}?subject=${encodeURIComponent(NO_GATHERING.subject(cityOf(c)))}`}
    >
      {site.contact}
    </TextLink>
  );
  // Under a place given only as its area, as a compact note, so it is read before the area is
  // taken for the door: the people below to ask, else us.
  const ask = (
    <EmptyState compact>
      {contacts.length ? (
        AREA_ONLY.people
      ) : (
        <>
          {AREA_ONLY.lead} {write} {AREA_ONLY.after}
        </>
      )}
    </EmptyState>
  );
  return (
    <>
      {c.description ? <Text font="lead">{c.description}</Text> : null}
      {set.length ? (
        // One section for every gathering, so a section after it (Contact persons) never reads
        // as one more gathering; each within it a step under the title.
        <Disclosure heading="h2" defaultOpen summary="Gatherings">
          <VStack spacing="xl" className="pt-md">
            {/* Each gathering hung from the title on the page's tree, its tick meeting the name,
                its own details on a tree of their own within. */}
            <Branches>
              {set.map(({ group, next }) => (
                <Gathering
                  key={group[0]?.id}
                  name={group[0] ? gatheringName(group[0], group[0].kindTitle) : ""}
                  group={group}
                  today={today}
                  next={next}
                  zone={c.time_zone || null}
                  now={now}
                  ask={ask}
                />
              ))}
            </Branches>
            {/* The other places it gathers close the section, with no heading of their own, one
                to a row as a gathering's own places are: side by side, each kept half the width
                and its note and its buttons wrapped. */}
            {others.length ? (
              <VStack spacing="md">
                {others.map((l) => (
                  <PlaceBlock key={l.id} l={l} ask={ask} />
                ))}
              </VStack>
            ) : null}
          </VStack>
        </Disclosure>
      ) : others.length ? (
        // A place and no gathering yet: the place is the section, hung from its title as a
        // gathering's details are, one given as its area saying so as it does under a gathering.
        // The compact note beneath says no times are listed and where to ask, and is left out
        // where every place is given as its area, each having already said where to ask.
        <Disclosure heading="h2" defaultOpen summary={PLACE_ONLY.title}>
          <VStack spacing="lg" className="pt-md">
            <Branches>
              {others.map((l) => (
                <PlaceBlock key={l.id} l={l} ask={ask} />
              ))}
            </Branches>
            {others.every((l) => l.approximate) ? null : (
              <EmptyState compact>
                {contacts.length ? (
                  PLACE_ONLY.people
                ) : (
                  <>
                    {PLACE_ONLY.lead} {write}
                    {PLACE_ONLY.after}
                  </>
                )}
              </EmptyState>
            )}
          </VStack>
        </Disclosure>
      ) : (
        <VStack spacing="sm">
          <Text as="h2" font="title">
            When we gather
          </Text>
          {contacts.length ? (
            <Lede>Reach out to the people below for this week's gathering.</Lede>
          ) : (
            <Lede>
              {NO_GATHERING.lead}{" "}
              <TextLink
                href={`mailto:${site.contact}?subject=${encodeURIComponent(NO_GATHERING.subject(cityOf(c)))}`}
              >
                {site.contact}
              </TextLink>{" "}
              {NO_GATHERING.after}
            </Lede>
          )}
        </VStack>
      )}
      {contacts.length ? (
        <ContactPersons people={contacts.map((contact) => ({ contact }))} divided={!!set.length} />
      ) : null}
      {c.online.length ? (
        // Set apart by a hairline and folding under its title, as each section after the
        // gatherings is, open at first.
        <Disclosure
          heading="h2"
          defaultOpen
          className="border-t border-hairline-1 pt-xl"
          summary="Online"
        >
          <div className="pt-md">
            <OnlineList groups={c.online} />
          </div>
        </Disclosure>
      ) : null}
    </>
  );
}
