import { site } from "@ws/site";
import { absolute, breadcrumbJsonLd, ids, organizationJsonLd, webSiteJsonLd } from "@ws/site/meta";
import type { Metadata } from "next";
import { DOCUMENTS } from "../../content/quran.ts";
import { CARD_SIZE, CARD_TYPE, type CardSpec, cardPath } from "./card-spec.ts";
import { KINDS, type Kind } from "./kinds.ts";

/** A trail of named paths from the top of a section to the page, for breadcrumbs. */
export type Trail = ReadonlyArray<readonly [name: string, path: string]>;

/**
 * What a track or an artist says of itself beyond its page, for Open Graph's music tags and the
 * structured data: a track its name, artists, length, genre, recording and artwork; an artist
 * their name, picture and tracks. Addresses are paths; the file and the picture are absolute.
 */
export interface MusicFacts {
  name: string;
  /** A track's artists in its order, each with their page. */
  by?: ReadonlyArray<{ name: string; path: string }>;
  /** A track's length, in seconds. */
  duration?: number;
  genre?: string;
  /** The recording, where it streams from, and its media type. */
  audio?: { url: string; type: string };
  /** The recording under the track's card as an MP4, which link previews play and audio they do not. */
  video?: string;
  /** The track's artwork, or the artist's picture. */
  picture?: string;
  /** An artist's tracks, each with its page. */
  tracks?: ReadonlyArray<{ name: string; path: string }>;
}

/** A point on the map, where one is known. */
interface Coordinates {
  latitude: number | null;
  longitude: number | null;
}

/**
 * What a community's page says of its place and its gatherings, for the structured data: the
 * place with its coordinates, and each gathering with its schedule on the place's clock, or its
 * one date, so a search for a city and Friday prayer can find the page.
 */
export interface CommunityFacts {
  place: Coordinates & { name: string; locality?: string; region?: string; country?: string };
  gatherings?: ReadonlyArray<{
    /** "Friday prayer". */
    name: string;
    /** How it repeats; weekly where unsaid. A single date has no schedule, only `next`. */
    repeat?: "once" | "daily" | "weekly" | "fortnightly" | "monthly";
    /** The day as schema.org names it: "Friday". */
    day: string;
    /** For a monthly one, which of the month's weekdays: 1 to 4, or -1 for the last. */
    nth?: number;
    /** Times as the database keeps them: "13:00:00". */
    starts: string;
    ends?: string;
    /** The zone the times are on: "America/Phoenix". */
    zone?: string;
    /** The next one's start with its offset: "2026-10-30T13:00:00-07:00". */
    next?: string;
    /** The next one's end with its offset, where it has one. */
    nextEnds?: string;
    notes?: string;
    /** Where it meets, where that is an address of its own rather than the place. */
    location?: Coordinates & { name: string; address?: string };
    /** Where it meets online: the link to join. */
    online?: string;
    /** Whether it also meets in person, at its location or the place, for one that meets online. */
    inPerson?: boolean;
  }>;
}

/** A length as schema.org and Open Graph's duration read it: PT3M20S. */
const isoDuration = (seconds: number) =>
  `PT${Math.floor(seconds / 60)}M${Math.round(seconds % 60)}S`;

/** Everything a page says about itself to search engines and link previews. */
export interface PageMeta {
  kind: Kind;
  /** The page's own title; the root layout's template adds the site's name. */
  title: string;
  /** The title a link preview shows, where that says more than the page's own. */
  shareTitle?: string;
  /** One sentence, 50 to 160 characters, about this page and no other. */
  description: string;
  /** The canonical path. Settings and landing marks in the query are never part of it. */
  path: string;
  /** The language the page reads in, as a BCP 47 tag, when it is not English. */
  lang?: string;
  /** The preview picture; the site's default card when absent. */
  image?: CardSpec;
  /** What a messenger plays in the picture's place: a small MP4 and its size (a clip of Studio's). */
  video?: { url: string; width: number; height: number };
  /** What the picture shows, for a reader who cannot see it. Defaults to the title. */
  imageAlt?: string;
  breadcrumbs?: Trail;
  /** False keeps the page out of search results: noindex, nofollow. */
  index?: boolean;
  /**
   * When the page was first published and last changed, as ISO dates: in the article's Open Graph
   * tags, and in the structured data of any kind.
   */
  published?: string;
  modified?: string;
  /** Set the title as is, without the site's name after it (the home page). */
  absoluteTitle?: boolean;
  /** A track's or an artist's own facts (`track` and `artist` kinds). */
  music?: MusicFacts;
  /** A community's place and gatherings (a `page`). */
  community?: CommunityFacts;
}

/** The longest title a search result shows whole. */
export const TITLE_MAX = 60;
/** The title as the root layout's template writes it. */
const withSiteName = (title: string) => `${title} | ${site.name}`;

/** The limits a description is held to. Search results cut past 160; under 50 says too little. */
export const DESCRIPTION = { min: 50, max: 160 } as const;

/**
 * The first of a page's descriptions, fullest first, that fits the limit: a description built
 * from a record's names (a city, its region, its days) grows with them, and one past the limit
 * fails the page in development and is cut in a search result. The last should always fit.
 */
export const fitting = (...descriptions: readonly string[]): string =>
  descriptions.find((d) => d.length <= DESCRIPTION.max) ?? descriptions.at(-1) ?? "";

/** Open Graph wants a territory beside the language; these are the translations' main ones. */
const LOCALES: Record<string, string> = {
  en: "en_US",
  tr: "tr_TR",
  fr: "fr_FR",
  de: "de_DE",
  es: "es_ES",
  id: "id_ID",
  sv: "sv_SE",
  ru: "ru_RU",
  fa: "fa_IR",
  ur: "ur_PK",
  bn: "bn_BD",
  ta: "ta_IN",
};

export const ogLocale = (lang = "en") => LOCALES[lang] ?? lang;

/** Keeps a page out of search results. For layouts, which set it once for every page beneath. */
export const NOINDEX = { index: false, follow: false } as const;

/**
 * A card as Open Graph and X take it: its address, its size, what it shows for a reader who cannot
 * see it, and its type. A page's head and the root layout's default build theirs here.
 */
export const cardImage = (spec: CardSpec, alt: string) => ({
  url: cardPath(spec),
  ...CARD_SIZE,
  alt,
  type: CARD_TYPE,
});

/**
 * The one way a route says what it is. Returns Next's `Metadata` with the canonical address, the
 * full Open Graph and X cards, and robots. Outside production a description outside the limits
 * throws, so a page with a weak or overlong description fails in development and in tests.
 */
export function pageMeta(page: PageMeta): Metadata {
  const { length } = page.description;
  if (
    process.env.NODE_ENV !== "production" &&
    (length < DESCRIPTION.min || length > DESCRIPTION.max)
  )
    throw new Error(
      `The description of ${page.path} is ${length} characters; keep it between ${DESCRIPTION.min} and ${DESCRIPTION.max}: "${page.description}"`,
    );
  const image = cardImage(page.image ?? { kind: "default" }, page.imageAlt ?? page.title);
  const kind = KINDS[page.kind];
  const article = kind.og === "article";
  const music = page.music;
  // A track tells the platforms it is one: its length, its artists' pages, and the file to play.
  const track =
    kind.og === "music.song" && music
      ? {
          ...(music.duration ? { duration: Math.round(music.duration) } : {}),
          ...(music.by?.length ? { musicians: music.by.map((a) => absolute(a.path)) } : {}),
          ...(music.audio ? { audio: [{ url: music.audio.url, type: music.audio.type }] } : {}),
          ...(music.video
            ? {
                videos: [
                  { url: music.video, secureUrl: music.video, type: "video/mp4", ...CARD_SIZE },
                ],
              }
            : {}),
        }
      : {};
  return {
    // A title that would run past the limit with the site's name after it stands alone.
    title:
      page.absoluteTitle || withSiteName(page.title).length > TITLE_MAX
        ? { absolute: page.title }
        : page.title,
    description: page.description,
    alternates: { canonical: page.path },
    openGraph: {
      siteName: site.name,
      type: kind.og,
      title: page.shareTitle ?? page.title,
      description: page.description,
      url: page.path,
      locale: ogLocale(page.lang),
      images: [image],
      ...(article && page.published ? { publishedTime: page.published } : {}),
      ...(article && page.modified ? { modifiedTime: page.modified } : {}),
      ...(page.video
        ? { videos: [{ ...page.video, secureUrl: page.video.url, type: "video/mp4" }] }
        : {}),
      ...track,
    },
    twitter: {
      card: "summary_large_image",
      site: site.handles.x,
      title: page.shareTitle ?? page.title,
      description: page.description,
      images: [image],
    },
    ...(page.index === false ? { robots: NOINDEX } : {}),
  };
}

/** The Quran as a book, which every sura and document on the site is part of. */
const BOOK = {
  "@type": "Book",
  "@id": `${site.url}/quran#book`,
  name: DOCUMENTS.book,
  url: absolute("/quran"),
  publisher: { "@id": ids.organization },
};

const KHALIFA = { "@type": "Person", name: "Rashad Khalifa" };

const geo = ({ latitude, longitude }: Coordinates) =>
  latitude !== null && longitude !== null
    ? { geo: { "@type": "GeoCoordinates", latitude, longitude } }
    : {};

type CommunityGathering = NonNullable<CommunityFacts["gatherings"]>[number];

/** How a gathering repeats, as schema.org's `Schedule` says it; none for a single date. */
function schedule(g: CommunityGathering) {
  const repeat = g.repeat ?? "weekly";
  if (repeat === "once" || (repeat === "monthly" && !(g.nth && g.nth > 0))) return null;
  return {
    eventSchedule: {
      "@type": "Schedule",
      repeatFrequency:
        repeat === "daily"
          ? "P1D"
          : repeat === "monthly"
            ? "P1M"
            : repeat === "fortnightly"
              ? "P2W"
              : "P1W",
      // Every day names no day of the week.
      ...(repeat === "daily" ? {} : { byDay: `https://schema.org/${g.day}` }),
      ...(repeat === "monthly" ? { byMonthWeek: g.nth } : {}),
      startTime: g.starts,
      ...(g.ends ? { endTime: g.ends } : {}),
      ...(g.zone ? { scheduleTimezone: g.zone } : {}),
    },
  };
}

/**
 * A community's place, with its address as far as it is known and its coordinates, and each
 * gathering an `Event` at its own location or else the place, from its next date when the zone
 * gives one: one that repeats carries its `eventSchedule` (a `Schedule`, every day, every week,
 * every other week, or the nth weekday of the month), a single date its start and end alone. One
 * that meets online says so, at its link alone or beside the place it also meets at. The last weekday
 * of a month is beyond what `byMonthWeek` says, so that one carries its next date alone.
 */
function communityGraph(c: CommunityFacts, url: string): Record<string, unknown>[] {
  const p = c.place;
  const address = {
    ...(p.locality ? { addressLocality: p.locality } : {}),
    ...(p.region ? { addressRegion: p.region } : {}),
    ...(p.country ? { addressCountry: p.country } : {}),
  };
  const place = {
    "@type": "Place",
    "@id": `${url}#place`,
    name: p.name,
    ...(Object.keys(address).length ? { address: { "@type": "PostalAddress", ...address } } : {}),
    ...geo(p),
  };
  const events = (c.gatherings ?? []).map((g) => ({
    "@type": "Event",
    name: `${g.name}, ${p.name}`,
    url,
    ...(g.notes ? { description: g.notes } : {}),
    ...(g.next ? { startDate: g.next } : {}),
    ...(g.nextEnds ? { endDate: g.nextEnds } : {}),
    eventAttendanceMode: `https://schema.org/${
      g.online ? (g.inPerson ? "Mixed" : "Online") : "Offline"
    }EventAttendanceMode`,
    eventStatus: "https://schema.org/EventScheduled",
    isAccessibleForFree: true,
    location: ((at) => {
      const online = g.online ? { "@type": "VirtualLocation", url: g.online } : null;
      return online ? (g.inPerson ? [at, online] : online) : at;
    })(
      g.location
        ? {
            "@type": "Place",
            name: g.location.name,
            ...(g.location.address ? { address: g.location.address } : {}),
            ...geo(g.location),
          }
        : place,
    ),
    ...(schedule(g) ?? {}),
  }));
  return [place, ...events];
}

/**
 * The page's structured data, from the same description `pageMeta` takes: its breadcrumbs, and
 * the node of the schema.org type its kind names in `KINDS`. The home page carries the site, the
 * organization and itself. Each node names its card as its picture, the one a search result
 * should show beside it; left to choose, Google took a sura's cover from the home page's shelf.
 * A track or an artist keeps its own picture. A kind without a case here fails to type check.
 */
export function pageGraph(page: PageMeta): Record<string, unknown> {
  const node = {
    "@type": KINDS[page.kind].schema,
    url: absolute(page.path),
    description: page.description,
    inLanguage: page.lang ?? "en",
  };
  const picture = {
    "@type": "ImageObject",
    url: absolute(cardPath(page.image ?? { kind: "default" })),
    ...CARD_SIZE,
  };
  const dates = {
    ...(page.published ? { datePublished: page.published } : {}),
    ...(page.modified ? { dateModified: page.modified } : {}),
  };
  const nodes: Record<string, unknown>[] = [];
  switch (page.kind) {
    case "site":
      nodes.push(webSiteJsonLd(), organizationJsonLd(), {
        "@type": "WebPage",
        "@id": `${node.url}#webpage`,
        url: node.url,
        name: page.title,
        description: page.description,
        inLanguage: node.inLanguage,
        isPartOf: { "@id": ids.website },
        about: { "@id": ids.organization },
        primaryImageOfPage: picture,
      });
      break;
    case "page":
      nodes.push({
        ...node,
        name: page.title,
        isPartOf: { "@id": ids.website },
        primaryImageOfPage: picture,
        ...dates,
        ...(page.community ? { about: { "@id": `${node.url}#place` } } : {}),
      });
      if (page.community) nodes.push(...communityGraph(page.community, node.url));
      break;
    case "track": {
      const m = page.music;
      nodes.push({
        ...node,
        name: m?.name ?? page.title,
        isPartOf: { "@id": ids.website },
        ...dates,
        ...(m?.by?.length
          ? {
              byArtist: m.by.map((a) => ({
                "@type": "MusicGroup",
                name: a.name,
                url: absolute(a.path),
              })),
            }
          : {}),
        ...(m?.duration ? { duration: isoDuration(m.duration) } : {}),
        ...(m?.genre ? { genre: m.genre } : {}),
        ...(m?.picture ? { image: m.picture } : {}),
        ...(m?.audio
          ? {
              audio: {
                "@type": "AudioObject",
                contentUrl: m.audio.url,
                encodingFormat: m.audio.type,
                ...(m.duration ? { duration: isoDuration(m.duration) } : {}),
              },
            }
          : {}),
        isAccessibleForFree: true,
      });
      break;
    }
    case "artist": {
      const m = page.music;
      nodes.push({
        ...node,
        name: m?.name ?? page.title,
        isPartOf: { "@id": ids.website },
        ...dates,
        ...(m?.picture ? { image: m.picture } : {}),
        ...(m?.tracks?.length
          ? {
              track: m.tracks.map((t) => ({
                "@type": "MusicRecording",
                name: t.name,
                url: absolute(t.path),
              })),
            }
          : {}),
      });
      break;
    }
    case "scripture-chapter":
    case "scripture-verse":
      nodes.push({ ...node, name: page.title, image: picture, isPartOf: BOOK });
      break;
    case "document":
      nodes.push({
        ...node,
        headline: page.title,
        image: picture,
        author: KHALIFA,
        publisher: { "@id": ids.organization },
        isPartOf: BOOK,
        ...dates,
      });
      break;
    default:
      throw new Error(`no structured data for ${page.kind satisfies never}`);
  }
  if (page.breadcrumbs?.length) nodes.push(breadcrumbJsonLd(page.breadcrumbs));
  return { "@context": "https://schema.org", "@graph": nodes };
}

/**
 * The structured data as a script tag's text. A `<` is escaped so a verse or a title can never
 * close the tag early; the JSON reads back the same.
 */
export const jsonLdText = (page: PageMeta) =>
  JSON.stringify(pageGraph(page)).replace(/</g, "\\u003c");
