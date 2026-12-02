import { site } from "@ws/site";
import { ButtonLink, ChevronGlyph, EmptyState, Page, PageHeader, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { NOTHING_PUBLISHED } from "../../../content/errors";
import { JsonLd } from "../../../lib/meta/json-ld";
import { pageMeta } from "../../../lib/meta/page-meta";
import { genreHref } from "../../../lib/music";
import { artistsIn, genre, tracks } from "../../../lib/music/catalog";
import { MusicSections } from "../music-sections";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ genre: string }> };

const describe = (name: string) => ({
  kind: "page" as const,
  title: `${name} music`,
  description: `${name} tracks shared by the Submission community, free to hear: the featured, each artist and every track, the newest first.`,
});

export async function generateMetadata({ params }: Props) {
  const slug = (await params).genre;
  const g = await genre(slug).catch(() => null);
  return pageMeta({
    ...describe(g?.name ?? "Genre"),
    path: genreHref(slug),
    image: { kind: "page", p: "music" },
  });
}

/**
 * One genre, laid out as the whole of Music is. A genre whose last track was unpublished keeps its
 * page, empty, as Music's own is with nothing published; only a genre that does not exist is a 404.
 */
export default async function GenrePage({ params }: Props) {
  const g = await genre((await params).genre);
  if (!g) notFound();
  const list = await tracks({ genre: g.id });
  return (
    <Page
      header={
        <VStack spacing="md" alignment="leading">
          <ButtonLink href={site.music} variant="glass">
            <ChevronGlyph direction="back" aria-hidden />
            Music
          </ButtonLink>
          <PageHeader title={g.name} />
        </VStack>
      }
      backdrop="echo"
    >
      <JsonLd page={{ ...describe(g.name), path: genreHref(g.slug) }} />
      {list.length ? (
        <MusicSections
          featured={list.filter((s) => s.featured)}
          artists={await artistsIn(list)}
          tracks={list}
        />
      ) : (
        <EmptyState>{NOTHING_PUBLISHED}</EmptyState>
      )}
    </Page>
  );
}
