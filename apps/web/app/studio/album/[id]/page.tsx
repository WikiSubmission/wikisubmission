import { site } from "@ws/site";
import { ChipGroup, ChipLink, Page, PageHeader, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../../lib/meta/page-meta";
import { albumHref, countOf, isShelf } from "../../../../lib/studio";
import { albumShown, studioAlbum } from "../../../../lib/studio/catalog";
import { StudioFiles } from "../../studio-files";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
type Album = NonNullable<Awaited<ReturnType<typeof studioAlbum>>>;

function meta(id: string, album: Album | null): PageMeta {
  const title = album?.title ?? "An album in Studio";
  return {
    kind: "page",
    title,
    description: `${title}, an album in WikiSubmission's Studio${album ? ` of ${countOf(album.files)}` : ""}, to look through in order and save for your own projects.`,
    path: albumHref(id),
    image: { kind: "page", p: "studio" },
    ...(album
      ? {
          breadcrumbs: [
            ["Studio", site.studio],
            [title, albumHref(id)],
          ] as const,
        }
      : { index: false }),
  };
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return pageMeta(meta(id, await studioAlbum(id).catch(() => null)));
}

/** An album in its order, one style of it at a time where it was made in several. */
export default async function StudioAlbumPage({ params, searchParams }: Props) {
  const { id } = await params;
  const album = await studioAlbum(id);
  if (!album) notFound();
  const asked = (await searchParams).style;
  const style = album.styles.find((s) => s === asked) ?? album.styles[0] ?? "";
  const files = await albumShown(album.files.filter((a) => a.style === style));
  const medium = files.every((a) => a.medium === files[0]?.medium) ? files[0]?.medium : null;
  return (
    <Page header={<PageHeader title={album.title} lede={countOf(album.files)} />} backdrop="window">
      <JsonLd page={meta(id, album)} />
      <VStack spacing="lg">
        {album.styles.length > 1 ? (
          <ChipGroup label="Style" scroll>
            {album.styles.map((s) => (
              <ChipLink key={s} href={albumHref(id, s)} selected={s === style}>
                {s || "Other"}
              </ChipLink>
            ))}
          </ChipGroup>
        ) : null}
        <StudioFiles
          items={files.map((file) => ({ file, album: null }))}
          shelf={isShelf(medium) ? medium : null}
        />
      </VStack>
    </Page>
  );
}
