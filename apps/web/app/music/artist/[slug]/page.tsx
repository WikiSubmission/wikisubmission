import { site } from "@ws/site";
import { Artwork, Page, PageHeader, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { FeaturedShelf } from "../../../../components/music/featured-shelf";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { DESCRIPTION, type PageMeta, pageMeta } from "../../../../lib/meta/page-meta";
import { artistHref, trackHref } from "../../../../lib/music";
import { artist, artistsIn, tracks } from "../../../../lib/music/catalog";
import { ArtistShelf } from "../../artist-shelf";
import { MusicSection } from "../../music-sections";
import { PageEnds } from "../../page-ends";
import { PlayActions } from "../../play-actions";
import { TrackList } from "../../track-list";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

type Found = NonNullable<Awaited<ReturnType<typeof artist>>>;

/**
 * What an artist's page says of itself: their name and bio, their card, the trail from Music, and
 * the facts a search engine reads (their picture and their tracks). One value for the head and the
 * structured data.
 */
function meta(
  slug: string,
  a: Found | null,
  list: ReadonlyArray<{ slug: string; title: string }>,
): PageMeta {
  if (!a)
    return {
      kind: "artist",
      title: "Artist",
      description:
        "An artist of the Submission community, with tracks free to hear on WikiSubmission.",
      path: artistHref(slug),
      index: false,
    };
  return {
    kind: "artist",
    title: a.name,
    shareTitle: `${a.name} on WikiSubmission Music`,
    description:
      a.bio.length >= DESCRIPTION.min && a.bio.length <= DESCRIPTION.max
        ? a.bio
        : `Tracks by ${a.name}, an artist of the Submission community, free to hear on WikiSubmission.`.slice(
            0,
            DESCRIPTION.max,
          ),
    path: artistHref(a.slug),
    image: { kind: "artist", slug: a.slug },
    imageAlt: a.name,
    breadcrumbs: [
      ["Music", site.music],
      [a.name, artistHref(a.slug)],
    ],
    music: {
      name: a.name,
      ...(a.picture ? { picture: a.picture } : {}),
      tracks: list.map((t) => ({ name: t.title, path: trackHref(t.slug) })),
    },
  };
}

export async function generateMetadata({ params }: Props) {
  const slug = (await params).slug;
  const a = await artist(slug).catch(() => null);
  const list = a ? await tracks({ artist: a.id }).catch(() => []) : [];
  return pageMeta(meta(slug, a, list));
}

/**
 * An artist, as Apple Music sets an artist's page: their picture whole, as the apps show it, with
 * their name, Play and Shuffle beneath it on a phone and beside its foot on a desk; their featured
 * tracks as a row of artwork; every track of theirs, the newest first; their bio under About; and
 * the artists they share tracks with, as Collaborators.
 */
export default async function ArtistPage({ params }: Props) {
  const a = await artist((await params).slug);
  if (!a) notFound();
  const list = await tracks({ artist: a.id });
  if (!list.length) notFound();
  const featured = list.filter((s) => s.featured);
  const with_ = (await artistsIn(list)).filter((x) => x.slug !== a.slug);
  return (
    <Page
      backdrop="echo"
      header={
        <VStack spacing="md" alignment="leading">
          <PageEnds path={artistHref(a.slug)} title={a.name} />
          <div className="flex w-full flex-col gap-md md:flex-row md:items-end md:gap-lg">
            {a.picture ? <Artwork src={a.picture} seed={a.id} size="head" /> : null}
            <VStack spacing="md" alignment="leading" className="min-w-0">
              <PageHeader title={a.name} />
              <PlayActions tracks={list} />
            </VStack>
          </div>
        </VStack>
      }
    >
      <JsonLd page={meta(a.slug, a, list)} />
      <VStack spacing="xl">
        {featured.length ? (
          <MusicSection id="artist-featured" title="Featured">
            <FeaturedShelf tracks={featured} />
          </MusicSection>
        ) : null}
        <MusicSection id="artist-tracks" title="Tracks">
          <TrackList tracks={list} label={`Tracks by ${a.name}`} artist={a.slug} />
        </MusicSection>
        {a.bio ? (
          <MusicSection id="artist-about" title="About">
            <Text width="reading" className="whitespace-pre-line">
              {a.bio}
            </Text>
          </MusicSection>
        ) : null}
        {with_.length ? (
          <MusicSection id="artist-with" title="Collaborators">
            <ArtistShelf artists={with_} label="Collaborators" />
          </MusicSection>
        ) : null}
      </VStack>
    </Page>
  );
}
