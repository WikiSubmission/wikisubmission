import { COMMUNITY_ID } from "@ws/db";
import {
  ButtonLink,
  CheckSeal,
  ChevronGlyph,
  Disclosure,
  GlyphLink,
  HStack,
  Page,
  PageHeader,
  PlusGlyph,
  Shelf,
  VStack,
} from "@ws/ui";
import { notFound, permanentRedirect } from "next/navigation";
import { CommunityPrayers } from "../../../components/communities/community-prayers";
import { CommunityTile } from "../../../components/communities/community-tile";
import { ALSO_NEARBY, YOUR_COMMUNITY } from "../../../content/communities";
import { signInHref } from "../../../lib/auth/next";
import type { Vicinity } from "../../../lib/communities";
import {
  communityAreas,
  communityByAlias,
  type PublicCommunity,
  type PublicMeetup,
  publishedCommunities,
  publishedCommunity,
} from "../../../lib/communities";
import { locationName } from "../../../lib/communities/address";
import { areaOrder } from "../../../lib/communities/areas";
import { cityOf, placeOf, stateOf } from "../../../lib/communities/labels";
import { alsoNear } from "../../../lib/communities/near";
import { areaTone } from "../../../lib/communities/order";
import { regionCode } from "../../../lib/communities/regions";
import {
  countryName,
  gatheringName,
  isoAt,
  isRepeat,
  nextGathering,
  sunPlaceOf,
  WEEKDAYS,
} from "../../../lib/communities/time";
import { VICINITY_ID, vicinityHref } from "../../../lib/communities/vicinities";
import { communityViewer } from "../../../lib/communities/viewer";
import { communityChoices } from "../../../lib/dashboard/communities";
import { communityStanding } from "../../../lib/dashboard/contributions-server";
import { JsonLd } from "../../../lib/meta/json-ld";
import { fitting, type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { ChooseCommunity } from "../../dashboard/contributor/communities/physical/choose-community";
import { CommunitiesNotice } from "../parts";
import { CommunityDetails } from "./details";
import { CommunityEditAccess } from "./edit-access";
import { CommunityHelp } from "./help";
import { publishedVicinity, VicinityPage, vicinityMeta } from "./vicinity";

type Params = { params: Promise<{ id: string }> };

/**
 * Rendered on request, since the next gathering is counted from now; the reads beneath are cached
 * an hour and marked stale by a dashboard save.
 */
export const dynamic = "force-dynamic";

/** The state or region and the country, which stand beneath the city. */
const whereOf = (c: Parameters<typeof stateOf>[0] & { country: string }) =>
  [stateOf(c), countryName(c.country)].filter(Boolean).join(", ");

/**
 * The days the repeating gatherings fall on, as a sentence takes them: "on Fridays", "on Fridays
 * and Sundays", and "every day" where one of them is daily.
 */
function daysOf(meetups: readonly PublicMeetup[]): string {
  const repeating = meetups.filter((m) => m.repeat !== "once");
  if (repeating.some((m) => m.repeat === "daily")) return "every day";
  const days = [...new Set(repeating.map((m) => `${WEEKDAYS[m.weekday]}s`))];
  if (!days.length) return "";
  return `on ${days.length > 1 ? `${days.slice(0, -1).join(", ")} and ${days.at(-1)}` : days[0]}`;
}

/**
 * The page's description, and for its structured data the community's place and its weekly
 * gatherings, each from the next one on the community's clock where it has a zone.
 */
function metaFor(c: PublicCommunity, now: Date, shared?: Vicinity | null): PageMeta {
  const name = cityOf(c);
  const where = whereOf(c);
  const days = daysOf(c.meetups);
  const zone = c.time_zone;
  const place = [name, where].filter(Boolean).join(", ");
  const on = days ? ` ${days}` : "";
  return {
    kind: "page",
    title: `${name} community`,
    // The fullest that fits: a long place or many days give way first.
    description: fitting(
      `Submitters in ${place}: when and where they gather${on}, the people to reach, and the groups online.`,
      `Submitters in ${place}: when and where they gather${on}, and the people to reach.`,
      `Submitters in ${place}: when and where they gather, and the people to reach.`,
      `Submitters in ${name}: when and where they gather, and the people to reach.`,
    ),
    path: `/communities/${c.id}`,
    image: { kind: "community", id: c.id },
    // A place read with its neighbors stands under their vicinity, as the way back names it.
    breadcrumbs: [
      ["Communities", "/communities"],
      ...(shared ? ([[shared.title, vicinityHref(shared.id)]] as const) : []),
      [name, `/communities/${c.id}`],
    ],
    community: {
      place: {
        name,
        locality: c.locality,
        region: stateOf(c),
        country: c.country,
        latitude: c.latitude,
        longitude: c.longitude,
      },
      gatherings: c.meetups.flatMap((m) => {
        const l = m.location;
        const next = zone ? nextGathering(m, zone, now, sunPlaceOf(c)) : null;
        // A single date is its next date or nothing; one already past today is left out.
        const dated =
          m.repeat === "once" && !zone && m.on_date ? `${m.on_date}T${m.starts_at}` : undefined;
        if (m.repeat === "once" && !next && !dated) return [];
        return [
          {
            name: gatheringName(m, m.kindTitle),
            ...(isRepeat(m.repeat) ? { repeat: m.repeat } : {}),
            day: WEEKDAYS[m.weekday] ?? "",
            ...(m.nth !== null ? { nth: m.nth } : {}),
            starts: m.starts_at,
            ...(m.ends_at ? { ends: m.ends_at } : {}),
            ...(zone ? { zone } : {}),
            ...(next ? { next: isoAt(next.starts, zone) } : dated ? { next: dated } : {}),
            ...(next?.ends ? { nextEnds: isoAt(next.ends, zone) } : {}),
            ...(m.notes ? { notes: m.notes } : {}),
            ...(m.url ? { online: m.url, inPerson: Boolean(l) } : {}),
            ...(l
              ? {
                  location: {
                    name: locationName(l),
                    address: l.address,
                    latitude: l.latitude,
                    longitude: l.longitude,
                  },
                }
              : {}),
          },
        ];
      }),
    },
  };
}

export async function generateMetadata({ params }: Params) {
  const { id } = await params;
  if (VICINITY_ID.test(id)) {
    const found = await publishedVicinity(id);
    if (found) return pageMeta(vicinityMeta(found.vicinity, found.members.map(cityOf)));
  }
  const c = COMMUNITY_ID.test(id) ? await publishedCommunity(id) : null;
  if (c) {
    const within = c.vicinity ? await publishedVicinity(c.vicinity) : null;
    return pageMeta(
      metaFor(c, new Date(), within && within.members.length > 1 ? within.vicinity : null),
    );
  }
  return pageMeta({
    kind: "page",
    title: "Community",
    description: "A community of submitters: when and where they gather, and the people to reach.",
    path: `/communities/${id}`,
    index: false,
  });
}

/**
 * One community: its city as the title and its state and country beneath; its gatherings, each
 * by its name ("Friday prayer") with its details beneath (`Gathering`), the sittings of
 * one name that fall the same way together; the other places it gathers; the people to reach,
 * each with their public ways; and its groups online, each with its own people to ask. With no
 * gathering set, the page sends a reader to the people, and with none of those to the
 * organization's own address.
 */
export default async function CommunityPage({ params }: Params) {
  const { id } = await params;
  if (VICINITY_ID.test(id)) return <VicinityPage id={id} />;
  if (!COMMUNITY_ID.test(id)) notFound();
  const c = await publishedCommunity(id);
  if (!c) {
    // One of a community's other ids is sent on to its own address, as the layout sends it.
    const own = await communityByAlias(id);
    if (own) permanentRedirect(`/communities/${own}`);
    notFound();
  }
  // Beneath its name the page says where it is in full: the place's locality, region and country.
  const where = [placeOf(c), countryName(c.country)].filter(Boolean).join(", ");
  const now = new Date();
  // One of a vicinity's places goes back to the vicinity, where its neighbors stand beside it.
  const [within, standing, reader, all, areas] = await Promise.all([
    c.vicinity ? publishedVicinity(c.vicinity) : null,
    communityStanding(c.id, c.area),
    communityViewer(),
    publishedCommunities(),
    communityAreas(),
  ]);
  // The others for the row at the foot: within a drive, then the rest of its country, nearest
  // first, eight at most.
  const nearby = alsoNear(c, all);
  const order = areaOrder(areas);
  // A vicinity of several places is where the way back goes; one this place stands in alone is not.
  const shared = within && within.members.length > 1 ? within : null;
  const meta = metaFor(c, now, shared?.vicinity);
  return (
    <Page
      header={
        <VStack spacing="md" alignment="leading">
          {/* The way back leads, the community's own action trails, as the app's bar has them. */}
          <HStack spacing="sm" className="w-full justify-between">
            <ButtonLink
              href={shared ? vicinityHref(shared.vicinity.id) : "/communities"}
              variant="glass"
            >
              <ChevronGlyph direction="back" aria-hidden />
              {shared ? shared.vicinity.title : "Communities"}
            </ButtonLink>
            <HStack spacing="sm">
              {/* Whether it is the reader's own: the plus opens the chooser, where they choose;
                  the seal once it is theirs opens it to change; a stranger signs in. */}
              {reader ? (
                <ChooseCommunity
                  viewer={reader.id}
                  value={reader.community ?? ""}
                  label={reader.community === c.id ? YOUR_COMMUNITY.isYours : YOUR_COMMUNITY.set}
                  glyph={reader.community === c.id ? <CheckSeal /> : <PlusGlyph />}
                  choices={await communityChoices()}
                  here={reader.here}
                />
              ) : (
                <GlyphLink
                  href={signInHref(`/communities/${c.id}`, "community")}
                  variant="glass"
                  aria-label={YOUR_COMMUNITY.set}
                >
                  <PlusGlyph />
                </GlyphLink>
              )}
              <CommunityEditAccess id={c.id} city={cityOf(c)} standing={standing} />
            </HStack>
          </HStack>
          <PageHeader
            title={cityOf(c)}
            lede={
              // A vicinity this place stands in alone is said softly beneath where it is, since
              // the way back names only a vicinity of several.
              within && !shared ? (
                <>
                  {where}
                  <span className="cover-subtitle block">{within.vicinity.title}</span>
                </>
              ) : (
                where
              )
            }
            onPicture={Boolean(c.image_url)}
          />
        </VStack>
      }
      {...(c.image_url ? { picture: c.image_url } : { backdrop: "meridians" as const })}
    >
      <JsonLd page={meta} />
      <VStack spacing="xl" width="reading">
        <CommunityDetails c={c} now={now} />
        {/* The day's prayer times where it gathers, on its own clock, above the footnote. */}
        {c.latitude !== null && c.longitude !== null && c.time_zone ? (
          <CommunityPrayers
            place={(() => {
              const code = regionCode(c.country, c.region) || stateOf(c);
              return code ? `${cityOf(c)}, ${code}` : cityOf(c);
            })()}
            latitude={c.latitude}
            longitude={c.longitude}
            timeZone={c.time_zone}
          />
        ) : null}
        <CommunityHelp id={c.id} city={cityOf(c)} standing={standing} />
        {/* The other communities within a drive, then the rest of the country, as the index's tiles at the larger size (two
            to a wide screen, one and a fifth on a phone), in a row that scrolls sideways; open, unlike the sections above it, since it is the way on from this page. */}
        {nearby.length ? (
          <Disclosure
            heading="h2"
            defaultOpen
            className="border-t border-hairline-1 pt-xl"
            summary={ALSO_NEARBY}
          >
            <div className="pt-md">
              <Shelf label={ALSO_NEARBY} size="extraLarge">
                {nearby.map((n) => (
                  <CommunityTile
                    key={n.id}
                    community={n}
                    tone={areaTone(n.area, order)}
                    yours={n.id === reader?.community}
                  />
                ))}
              </Shelf>
            </div>
          </Disclosure>
        ) : null}
        <CommunitiesNotice of="listing" disclaimer={c.disclaimer} />
      </VStack>
    </Page>
  );
}
