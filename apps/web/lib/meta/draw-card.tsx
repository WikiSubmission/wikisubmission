import { site } from "@ws/site";
import { describe } from "@ws/site/meta";
import { clock } from "@ws/ui";
import { ImageResponse } from "next/og";
import { DOCUMENTS } from "../../content/quran";
import { communityVicinities, publishedCommunities, publishedCommunity } from "../communities";
import { cityOf, stateOf } from "../communities/labels";
import { countryName } from "../communities/time";
import { vicinityMembers, vicinityWhere } from "../communities/vicinities";
import { publicLibrary } from "../library";
import { libraryFormat } from "../library/labels";
import { creditLine } from "../music";
import { artist, track, tracks } from "../music/catalog";
import { getAppendices, getReading } from "../quran";
import { suraFacts } from "../quran/sura-facts";
import { getTopic } from "../quran/topics";
import { countOf, isAudio, isImage, RECENT, type StudioFile, shelves, typeOf } from "../studio";
import { albumShown, studioAlbum, studioCovers, studioFile } from "../studio/catalog";
import {
  type Artwork,
  artworkPicture,
  artworkWall,
  Card,
  type CardContent,
  cardAssets,
  cardJpeg,
  coverPicture,
  devicesPicture,
  photoPicture,
  WALL_COUNT,
  wallPictures,
} from "./card";
import { CARD_AREAS, CARD_PAGES, type CardArea } from "./card-pages";
import { CARD_SIZE, type CardSpec } from "./card-spec";

/**
 * A page's card as a JPEG, from its spec, or null where the data has no such page: what the card
 * route sends, and the picture a track's preview holds while it plays (`lib/music/preview-file.ts`).
 */
export async function drawCard(spec: CardSpec): Promise<Buffer | null> {
  const content = await contentOf(spec);
  if (!content) return null;
  const { fonts, mark } = await cardAssets();
  const drawn = new ImageResponse(<Card content={content} mark={mark} />, { ...CARD_SIZE, fonts });
  return cardJpeg(await drawn.arrayBuffer());
}

const count = (n: number, one: string, many: string) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
/** The newest tracks' artwork, those with a cover of their own first. */
async function musicWall() {
  const list = await tracks().catch(() => []);
  const covered = [...list].sort((a, b) => Number(!a.artwork) - Number(!b.artwork));
  return artworkWall(covered.slice(0, WALL_COUNT).map((s) => ({ picture: s.artwork, seed: s.id })));
}
/** The largest picture read whole to draw a card from. */
const PICTURE_MOST = 25_000_000;
/** A file of Studio's as a card draws it: its picture, or what stands in for it on the site. */
const studioArtwork = (file: StudioFile, cover: string | null = null): Artwork => ({
  picture: file.poster ?? (isImage(file) && file.bytes <= PICTURE_MOST ? file.src : cover),
  seed: file.id,
  // A still can be replaced at its address, so when the file last changed names it too.
  kept: isImage(file) || file.poster ? `${file.id}:${file.updated_at}` : (cover ?? file.id),
  heard: isAudio(file),
  upright: true,
});
/** A shelf's works as a wall, or all of Studio's while the shelf has too few to fill one. */
async function studioWall(shelf: Parameters<typeof studioCovers>[0]) {
  const wall = async (of: typeof shelf) =>
    artworkWall((await studioCovers(of, WALL_COUNT).catch(() => [])).map((f) => studioArtwork(f)));
  return (await wall(shelf)) ?? (shelf ? await wall(null) : undefined);
}
/** The topic's kinds, as its card names it over its title. */
const TOPIC_LABELS = { topic: "Topic", theme: "Theme", figure: "Figure" } as const;

async function contentOf(spec: CardSpec): Promise<CardContent | null> {
  switch (spec.kind) {
    case "apps":
      return {
        title: "Apps",
        line: site.appAvailability,
        devices: await devicesPicture(),
      };
    case "default":
      // The site's tagline before a wall of the book's paintings, the name beside the mark above it.
      return { title: site.tagline, site: true, wall: await wallPictures() };
    case "page": {
      const page: { title: string; line?: string | undefined; area: CardArea } = CARD_PAGES[spec.p];
      const area = CARD_AREAS[page.area];
      return {
        // The area over the page's name, where the name does not say it already ("The Library").
        ...(page.title.includes(area) ? {} : { kicker: area }),
        title: page.title,
        ...(page.area === "music" ? { note: true, wall: await musicWall() } : {}),
        ...(page.area === "studio" ? { wall: await studioWall(null) } : {}),
        ...(page.line ? { line: page.line } : {}),
        // The Quran's own card shows the book's first painting, the introduction's.
        ...(spec.p === "quran" ? { picture: await coverPicture("introduction") } : {}),
      };
    }
    case "studio-shelf":
      return {
        kicker: CARD_AREAS.studio,
        title: spec.shelf === "recent" ? RECENT : shelves[spec.shelf],
        wall: await studioWall(spec.shelf === "recent" ? null : spec.shelf),
      };
    case "studio-file": {
      const file = await studioFile(spec.id).catch(() => null);
      if (!file) return null;
      const album = isImage(file) ? null : await studioAlbum(file.album).catch(() => null);
      return {
        kicker: CARD_AREAS.studio,
        title: file.title,
        line: [typeOf(file), file.credit].filter(Boolean).join(" · "),
        picture: await artworkPicture(studioArtwork(file, album?.picture ?? null)),
      };
    }
    case "studio-collection": {
      const album = await studioAlbum(spec.id).catch(() => null);
      if (!album) return null;
      const works = (await albumShown(album.files.slice(0, WALL_COUNT)).catch(() => [])).map((f) =>
        studioArtwork(f, album.picture),
      );
      // One picture for all of it is shown once, never as a wall of itself.
      const wall = album.picture ? undefined : await artworkWall(works);
      const [first] = works;
      return {
        kicker: `${CARD_AREAS.studio} collection`,
        title: album.title,
        line: [countOf(album.files), album.credit].filter(Boolean).join(" · "),
        // Too few for a wall, it is its first work, on a pile where there is more than one.
        ...(wall
          ? { wall }
          : first
            ? { picture: await artworkPicture(first), piled: works.length > 1 }
            : {}),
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
        kicker: TOPIC_LABELS[topic.kind],
        title: topic.title,
        ...(facts.length ? { line: facts.join(" · ") } : {}),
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
        kicker: CARD_AREAS.library,
        title: w.title,
        line: [w.author || w.publisher, libraryFormat(w.format), w.published_on?.slice(0, 4)]
          .filter(Boolean)
          .join(" · "),
      };
    }
    case "community": {
      const c = await publishedCommunity(spec.id).catch(() => null);
      if (!c) return null;
      return {
        kicker: "Community",
        title: cityOf(c),
        line: [stateOf(c), countryName(c.country)].filter(Boolean).join(", "),
        // Its own photograph where it has one, filling the card; its words alone otherwise.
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
      // Its own photograph, else the first of its places'; its words alone where none has one.
      const photo = vicinity.image_url || members.find((c) => c.image_url)?.image_url;
      return {
        kicker: "Communities",
        title: vicinity.title,
        line: vicinityWhere(members),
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
        picture: await coverPicture(`sura-${chapter.number}`),
        figure: String(chapter.number),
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
        figure: verse.key,
      };
    }
    case "track": {
      const s = await track(spec.slug).catch(() => null);
      if (!s) return null;
      return {
        kicker: CARD_AREAS.music,
        title: s.title,
        picture: await artworkPicture({ picture: s.artwork, seed: s.id }),
        line: [creditLine(s.artists), s.released?.slice(0, 4), s.genre?.name ?? clock(s.duration)]
          .filter(Boolean)
          .join(" · "),
      };
    }
    case "artist": {
      const a = await artist(spec.slug).catch(() => null);
      if (!a) return null;
      return {
        kicker: CARD_AREAS.music,
        title: a.name,
        picture: await artworkPicture({ picture: a.picture, seed: a.id }),
        ...(a.bio ? { line: describe(a.bio, 140) } : {}),
      };
    }
    case "document": {
      if (spec.appendix === null)
        return {
          kicker: DOCUMENTS.book,
          title: "Introduction",
          line: "The introduction to the authorized English translation by Dr. Rashad Khalifa.",
          picture: await coverPicture("introduction"),
        };
      const appendix = (await getAppendices()).find((a) => a.number === spec.appendix);
      if (!appendix) return null;
      return {
        kicker: DOCUMENTS.book,
        title: appendix.title,
        line: describe(appendix.preview, 140),
        picture: await coverPicture(`appendix-${appendix.number}`),
        figure: String(appendix.number),
      };
    }
  }
}
