import { site } from "@ws/site";
import { notFound } from "next/navigation";
import { OpenTrack } from "../../../../components/music/open-track";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { DESCRIPTION, type PageMeta, pageMeta } from "../../../../lib/meta/page-meta";
import { artistHref, audioType, creditLine, trackHref } from "../../../../lib/music";
import { track, tracks } from "../../../../lib/music/catalog";
import { MusicHome } from "../../music-home";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

type Found = NonNullable<Awaited<ReturnType<typeof track>>>;

/**
 * What a track's page says of itself: its title and artists, its card, the trail from Music
 * through its first artist, and the facts a player or a search engine reads (its artists' pages,
 * length, genre, recording and artwork). One value for the head and the structured data.
 */
function meta(slug: string, s: Found | null): PageMeta {
  if (!s)
    return {
      kind: "track",
      title: "A track",
      description: "A track shared by the Submission community on WikiSubmission, free to hear.",
      path: trackHref(slug),
      index: false,
    };
  const by = creditLine(s.artists);
  const lead = s.artists[0];
  return {
    kind: "track",
    title: `${s.title} by ${by}`,
    description: clamp(
      `${s.title}, a track by ${by} shared on WikiSubmission: hear it free, with its words and why it may be shared.`,
      `${s.title}, a track by ${by}, free to hear on WikiSubmission.`,
    ),
    path: trackHref(s.slug),
    ...(s.released ? { published: s.released } : {}),
    image: { kind: "track", slug: s.slug },
    imageAlt: `${s.title} by ${by}`,
    breadcrumbs: [
      ["Music", site.music],
      ...(lead ? ([[lead.name, artistHref(lead.slug)]] as const) : []),
      [s.title, trackHref(s.slug)],
    ],
    music: {
      name: s.title,
      by: s.artists.map((a) => ({ name: a.name, path: artistHref(a.slug) })),
      duration: s.duration,
      ...(s.genre ? { genre: s.genre.name } : {}),
      audio: { url: s.src, type: audioType(s.src) },
      ...(s.artwork ? { picture: s.artwork } : {}),
    },
  };
}

/** The longer description where it fits a search result, else the shorter one. */
const clamp = (long: string, short: string) =>
  long.length <= DESCRIPTION.max ? long : short.slice(0, DESCRIPTION.max);

export async function generateMetadata({ params }: Props) {
  const slug = (await params).slug;
  return pageMeta(meta(slug, await track(slug).catch(() => null)));
}

/**
 * A track's address: all of Music, opened on the track, with the track in the player, the full player
 * open over the page and the track's row brought into view beneath it. The head and the structured
 * data are the track's own.
 */
export default async function TrackPage({ params }: Props) {
  const [s, list] = await Promise.all([track((await params).slug), tracks()]);
  if (!s) notFound();
  return (
    <MusicHome list={list}>
      <JsonLd page={meta(s.slug, s)} />
      <OpenTrack track={s} list={list} />
    </MusicHome>
  );
}
