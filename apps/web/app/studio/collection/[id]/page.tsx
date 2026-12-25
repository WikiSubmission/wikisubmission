import { site } from "@ws/site";
import { describe } from "@ws/site/meta";
import {
  ArrowOutGlyph,
  ButtonLink,
  ChevronGlyph,
  ChipGroup,
  ChipLink,
  Page,
  PageHeader,
  Text,
  VStack,
} from "@ws/ui";
import { notFound, permanentRedirect } from "next/navigation";
import { People } from "../../../../components/people";
import { StudioMarks } from "../../../../components/studio/studio-marks";
import { StudioTally } from "../../../../components/studio/studio-tally";
import { YouManage } from "../../../../components/you-manage";
import { plural } from "../../../../lib/format";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { DESCRIPTION, type PageMeta, pageMeta } from "../../../../lib/meta/page-meta";
import { namesOf } from "../../../../lib/names";
import {
  albumHref,
  albumSaveHref,
  countOf,
  creditLine,
  isShelf,
  shelfHref,
  shelves,
  sizeOf,
  termMarks,
} from "../../../../lib/studio";
import { albumShown, studioAlbum, studioRecitation } from "../../../../lib/studio/catalog";
import { managesAlbum } from "../../../../lib/studio/manages";
import { cardMark } from "../../../../lib/studio/preview";
import { collectionPage } from "../../../dashboard/contributor/studio/links";
import { StudioFiles } from "../../studio-files";
import { CollectionActions } from "./collection-actions";

export const dynamic = "force-dynamic";

/** The most people a collection's credit names. */
const NAMED = 3;

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
type Album = NonNullable<Awaited<ReturnType<typeof studioAlbum>>>;

/** What a preview says under its title: its keeper's own words, else what it holds and whose. */
function collectionSays(album: Album) {
  const about = describe(album.about, DESCRIPTION.max);
  if (about.length >= DESCRIPTION.min) return about;
  const by = [...new Set(album.files.map((a) => a.credit))].slice(0, NAMED);
  return describe(
    `A collection of ${countOf(album.files)} by ${namesOf(by)}, to look through and download.`,
    DESCRIPTION.max,
  );
}

function meta(id: string, album: Album | null): PageMeta {
  const title = album?.title ?? "A collection in Studio";
  return {
    kind: "page",
    ...(album?.files.every((a) => a.state !== "review") ? { index: false } : {}),
    title,
    ...(album ? { shareTitle: `${title}, a collection in WikiSubmission Studio` } : {}),
    description: album
      ? collectionSays(album)
      : "A collection of creative works in WikiSubmission Studio.",
    path: albumHref(album ?? { code: id }),
    image: album
      ? {
          kind: "studio-collection",
          id: album.id,
          at: cardMark(album.files, album.title, album.credit, album.picture),
        }
      : { kind: "page", p: "studio" },
    ...(album
      ? {
          breadcrumbs: [
            ["Studio", site.studio],
            ...(isShelf(album.shelf)
              ? [[shelves[album.shelf], shelfHref(album.shelf)] as const]
              : []),
            [title, albumHref(album)],
          ] as const,
        }
      : { index: false }),
  };
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return pageMeta(meta(id, await studioAlbum(id).catch(() => null)));
}

/** A collection in its order, one style of it at a time where it was made in several. */
export default async function StudioCollectionPage({ params, searchParams }: Props) {
  const { id } = await params;
  const album = await studioAlbum(id);
  if (!album) notFound();
  const asked = (await searchParams).style;
  if (id !== album.code)
    permanentRedirect(albumHref(album, typeof asked === "string" ? asked : undefined));
  const [recitation, manages] = await Promise.all([
    studioRecitation(album.id).catch((error: unknown) => {
      console.error(`studio verses ${album.id}:`, error);
      return null;
    }),
    managesAlbum(album.id),
  ]);
  const verses = recitation?.suras.flatMap((s) => s.verses) ?? [];
  const size = sizeOf(album.files.reduce((n, a) => n + a.bytes, 0));
  const style = album.styles.find((s) => s === asked) ?? album.styles[0] ?? "";
  const files = await albumShown(
    album.files.filter((a) => a.style === style),
    id,
  );
  const medium = files.every((a) => a.medium === files[0]?.medium) ? files[0]?.medium : null;
  // Said of the files as they stand: an open collection holds more than one person's.
  const by = [...new Set(album.files.map((a) => a.credit))];
  const terms = [...new Set(album.files.map((a) => a.terms))];
  const shared = terms.length === 1 ? { terms: terms[0] ?? "" } : null;
  const names = by.length > NAMED ? `${by.slice(0, NAMED).join(", ")} and others` : namesOf(by);
  // Terms of its own are read in full; the offered ones are marks beneath.
  const own = shared && !termMarks(shared) ? `${shared.terms.replace(/\.$/u, "")}.` : "";
  const up = isShelf(album.shelf) ? album.shelf : null;
  return (
    <Page
      header={
        <VStack spacing="md" alignment="leading">
          <ButtonLink href={up ? shelfHref(up) : site.studio} variant="glass">
            <ChevronGlyph direction="back" aria-hidden />
            {up ? shelves[up] : "Studio"}
          </ButtonLink>
          <PageHeader title={album.title} {...(own ? { lede: own } : {})} />
          <Text as="div" color="secondary">
            <StudioTally files={album.files} by={names} />
          </Text>
          <People people={album.people} />
          <StudioMarks
            language={album.language}
            ai={album.ai_label}
            of={shared}
            credit={creditLine({ title: album.title, credit: namesOf(by) })}
          />
          {album.about ? (
            <Text color="secondary" width="reading" className="whitespace-pre-line">
              {album.about}
            </Text>
          ) : null}
          {album.link ? (
            <ButtonLink variant="glass" href={album.link} target="_blank" rel="noreferrer">
              <ArrowOutGlyph aria-hidden />
              {new URL(album.link).hostname.replace(/^www\./, "")}
            </ButtonLink>
          ) : null}
          {manages ? (
            <YouManage what="collection" why={manages} href={collectionPage(album.id)} />
          ) : null}
        </VStack>
      }
      backdrop="window"
    >
      <JsonLd page={meta(id, album)} />
      <CollectionActions
        title={album.title}
        path={albumHref(album)}
        downloads={
          verses.length
            ? [
                {
                  title: "Full chapters",
                  says: `${plural(album.files.length, "MP3", "MP3s")} in a ZIP, ${size}`,
                  href: albumSaveHref(id),
                },
                {
                  title: "Separate verses",
                  says: `${plural(verses.length, "MP3", "MP3s")} in a ZIP, ${sizeOf(verses.reduce((n, v) => n + v.bytes, 0))}`,
                  href: albumSaveHref(id, true),
                },
              ]
            : [
                {
                  title: "Download",
                  says: `${countOf(album.files)} in a ZIP, ${size}`,
                  href: albumSaveHref(id),
                },
              ]
        }
      />
      <VStack spacing="lg">
        {album.styles.length > 1 ? (
          <ChipGroup label="Style" scroll>
            {album.styles.map((s) => (
              <ChipLink key={s} href={albumHref(album, s)} selected={s === style}>
                {s || "Other"}
              </ChipLink>
            ))}
          </ChipGroup>
        ) : null}
        <StudioFiles files={files} shelf={isShelf(medium) ? medium : null} own />
      </VStack>
    </Page>
  );
}
