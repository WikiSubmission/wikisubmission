import { site } from "@ws/site";
import { describe } from "@ws/site/meta";
import { clock, geometryFor } from "@ws/ui";
import { ImageResponse } from "next/og";
import { DOCUMENTS } from "../../content/quran";
import {
  communityVicinities,
  publishedCommunities,
  publishedCommunity,
} from "../../lib/communities";
import { cityOf, stateOf } from "../../lib/communities/labels";
import { countryName } from "../../lib/communities/time";
import { vicinityMembers, vicinityWhere } from "../../lib/communities/vicinities";
import { publicLibrary } from "../../lib/library";
import { libraryFormat, librarySectionTone } from "../../lib/library/labels";
import {
  Card,
  type CardContent,
  type CardTile,
  cardAssets,
  coverPicture,
  devicesPicture,
  photoPicture,
} from "../../lib/meta/card";
import { CARD_AREAS, CARD_PAGES, type CardArea } from "../../lib/meta/card-pages";
import { CARD_SIZE, type CardSpec, cardPath, parseCard } from "../../lib/meta/card-spec";
import { creditLine } from "../../lib/music";
import { artist, track } from "../../lib/music/catalog";
import { getAppendices, getReading } from "../../lib/quran";
import { CHAPTER_TILE, chapterTone } from "../../lib/quran/chapter-tile";
import { suraFacts } from "../../lib/quran/sura-facts";
import { getTopic } from "../../lib/quran/topics";

/**
 * The default card draws the mark alone and its design has a version in the address, so it is kept
 * for good. A card that quotes the book is kept a day: a verse or title corrected in production is
 * drawn anew at the same address, and a cache may show the old one a while longer as it fetches.
 */
const KEEP = {
  design: "public, max-age=31536000, immutable",
  content: "public, max-age=86400, stale-while-revalidate=604800",
} as const;

/**
 * The link preview's picture for any page, from the spec in its address (`/og?k=verse&c=2&v=255`).
 * The spec is a closed vocabulary checked against the data, so this draws only cards the site
 * links: anything else is a 404. A card has one address, the one `cardPath` writes, and any other
 * spelling of it (an older design version, an extra or reordered parameter) is sent there, so an
 * address a scraper kept from an older design still lands, and junk in the query never makes the
 * one web process draw a card again.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const spec = parseCard(url.searchParams);
  const content = spec ? await contentOf(spec) : null;
  if (!spec || !content) return new Response("Not found", { status: 404 });
  const canonical = cardPath(spec);
  if (`${url.pathname}${url.search}` !== canonical)
    return new Response(null, {
      status: 301,
      headers: { location: canonical, "cache-control": KEEP.content },
    });
  const { fonts, marks } = await cardAssets();
  return new ImageResponse(<Card content={content} marks={marks} />, {
    ...CARD_SIZE,
    fonts,
    headers: { "cache-control": spec.kind === "default" ? KEEP.design : KEEP.content },
  });
}

/** An area's tile, as every page of the area shows it: its tone, its pattern, its glyph and name. */
const areaTile = (area: CardArea, glyph?: CardTile["glyph"]): CardTile => {
  const a = CARD_AREAS[area];
  return {
    tone: a.tone,
    kind: geometryFor(`area-${area}`).kind,
    label: a.label,
    glyph: glyph ?? a.glyph,
  };
};

const count = (n: number, one: string, many: string) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
/** The topic's kinds, as its tile names it. */
const TOPIC_LABELS = { topic: "Topic", theme: "Theme", figure: "Figure" } as const;

/** A document's tile, from the same seed on every card. */
const documentTile = (seed: string, label: string, figure?: string) => {
  const { tone, kind } = geometryFor(seed);
  return { tone, kind, label, ...(figure ? { figure } : {}) };
};

async function contentOf(spec: CardSpec): Promise<CardContent | null> {
  switch (spec.kind) {
    case "apps":
      return {
        title: "Apps",
        line: "The Quran, prayer times, the Library and music, on iPhone and iPad.",
        devices: await devicesPicture(),
      };
    case "default":
      // The site's name and tagline centered over the meridians, as its 404 page stands, the
      // areas' glyphs scattered about them.
      return {
        title: site.name,
        line: site.tagline,
        glyphs: (["quran", "practices", "music", "library", "communities", "ai"] as const).map(
          (area) => CARD_AREAS[area].glyph,
        ),
      };
    case "page": {
      const page: {
        title: string;
        line?: string | undefined;
        area: CardArea;
        glyph?: CardTile["glyph"];
      } = CARD_PAGES[spec.p];
      return {
        title: page.title,
        ...(page.line ? { line: page.line } : {}),
        tile: areaTile(page.area, page.glyph),
      };
    }
    case "topic": {
      const topic = await getTopic(spec.slug);
      if (!topic) return null;
      const facts = [
        topic.passages ? count(topic.passages, "passage", "passages") : "",
        topic.positions ? count(topic.positions, "statement", "statements") : "",
        topic.works ? count(topic.works, "work", "works") : "",
      ].filter(Boolean);
      return {
        title: topic.title,
        ...(facts.length ? { line: facts.join(" · ") } : {}),
        light: true,
        tile: { ...geometryFor(topic.slug), label: TOPIC_LABELS[topic.kind], glyph: "book" },
      };
    }
    case "work": {
      const { data: w } = await publicLibrary()
        .from("library_catalog")
        .select("id,title,author,publisher,format,published_on,section_slug,status")
        .eq("slug", spec.slug)
        .maybeSingle();
      if (!w?.id || !w.title || w.status !== "published") return null;
      return {
        title: w.title,
        line: [w.author || w.publisher, libraryFormat(w.format), w.published_on?.slice(0, 4)]
          .filter(Boolean)
          .join(" · "),
        light: true,
        tile: {
          tone: librarySectionTone(w.section_slug),
          kind: geometryFor(w.id).kind,
          label: CARD_AREAS.library.label,
          glyph: CARD_AREAS.library.glyph,
        },
      };
    }
    case "chat": {
      // The question the chat opens on, as its link reads it; a chat no longer shared draws none.
      const { data } = await publicLibrary().rpc("ai_shared_conversation", { p_share: spec.share });
      const asked = data?.find((m) => m.role === "user")?.text ?? data?.[0]?.title;
      if (!asked?.trim()) return null;
      return {
        kicker: "Shared chat",
        title: describe(asked, 140),
        quote: true,
        tile: areaTile("ai"),
      };
    }
    case "community": {
      const c = await publishedCommunity(spec.id).catch(() => null);
      if (!c) return null;
      return {
        title: cityOf(c),
        line: [stateOf(c), countryName(c.country)].filter(Boolean).join(", "),
        light: true,
        tile: areaTile("communities"),
        // Its own photograph where it has one, filling the card; the area's tile otherwise.
        photo: c.image_url ? await photoPicture(c.image_url) : undefined,
        badge: "Community",
      };
    }
    case "vicinity": {
      const [vicinities, all] = await Promise.all([
        communityVicinities().catch(() => []),
        publishedCommunities().catch(() => []),
      ]);
      const vicinity = vicinities.find((v) => v.id === spec.id);
      const members = vicinity ? vicinityMembers(vicinity.id, all) : [];
      if (!vicinity || !members.length) return null;
      // Its own photograph, else the first of its places'; the area's tile where none has one.
      const photo = vicinity.image_url || members.find((c) => c.image_url)?.image_url;
      return {
        title: vicinity.title,
        line: vicinityWhere(members),
        light: true,
        tile: areaTile("communities"),
        photo: photo ? await photoPicture(photo) : undefined,
        badge: "Communities",
      };
    }
    case "chapter": {
      const reading = await getReading(spec.n, spec.t);
      if (!reading) return null;
      const { chapter } = reading;
      return {
        kicker: `Sura ${chapter.number}`,
        title: chapter.title,
        line: suraFacts(chapter, { place: false }),
        light: true,
        picture: await coverPicture(`sura-${chapter.number}`),
        tile: {
          tone: chapterTone(chapter.number),
          kind: CHAPTER_TILE.pattern,
          label: "Sura",
          figure: String(chapter.number),
        },
      };
    }
    case "verse": {
      const reading = await getReading(spec.c, spec.t);
      const verse = reading?.verses.find((v) => v.verse === spec.v);
      if (!reading || !verse) return null;
      return {
        kicker: `${verse.key} · ${reading.chapter.title}`,
        title: describe(verse.plain, 220),
        quote: true,
        picture: await coverPicture(`sura-${spec.c}`),
        tile: {
          tone: chapterTone(spec.c),
          kind: CHAPTER_TILE.pattern,
          label: "Quran",
          figure: verse.key,
        },
      };
    }
    case "track": {
      const s = await track(spec.slug).catch(() => null);
      if (!s) return null;
      return {
        title: s.title,
        line: [creditLine(s.artists), s.released?.slice(0, 4), clock(s.duration)]
          .filter(Boolean)
          .join(" · "),
        light: true,
        tile: { ...geometryFor(s.id), label: "Music", glyph: "music" },
      };
    }
    case "artist": {
      const a = await artist(spec.slug).catch(() => null);
      if (!a) return null;
      return {
        kicker: "Music",
        title: a.name,
        ...(a.bio ? { line: describe(a.bio, 140) } : {}),
        tile: { ...geometryFor(a.id), label: "Artist" },
      };
    }
    case "document": {
      if (spec.appendix === null)
        return {
          kicker: DOCUMENTS.book,
          title: "Introduction",
          line: "The introduction to the authorized English translation by Dr. Rashad Khalifa.",
          tile: documentTile("introduction", "Introduction"),
          picture: await coverPicture("introduction"),
        };
      const appendix = (await getAppendices()).find((a) => a.number === spec.appendix);
      if (!appendix) return null;
      return {
        kicker: DOCUMENTS.book,
        title: appendix.title,
        line: describe(appendix.preview, 140),
        tile: documentTile(`appendix-${appendix.number}`, "Appendix", String(appendix.number)),
        picture: await coverPicture(`appendix-${appendix.number}`),
      };
    }
  }
}
