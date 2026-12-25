import { site } from "@ws/site";
import {
  ButtonLink,
  ChevronGlyph,
  ChipGroup,
  ChipLink,
  EmptyState,
  Page,
  PageHeader,
  Pagination,
  VStack,
} from "@ws/ui";
import { notFound } from "next/navigation";
import { NOTHING_PUBLISHED } from "../../../content/errors";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { RECENT, recentHref, type Shelf, shelfAt, shelfHref, shelves } from "../../../lib/studio";
import { studioShelf } from "../../../lib/studio/catalog";
import { StudioCollections, StudioFiles, StudioThings } from "../studio-files";
import { StudioSection } from "../studio-section";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ shelf: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Whole rows at two, three and four across. */
const SIZE = 48;
/** The collections over the files, two rows at most, before all of them are a page of their own. */
const COLLECTIONS = 8;
/** The subjects offered: enough to narrow by, never a wall of them. */
const SUBJECTS = 24;

interface Listing {
  /** Null for the newest of all. */
  shelf: Shelf | null;
  title: string;
  href: (about?: string) => string;
  meta: PageMeta;
}

/** What each shelf holds, as its preview says it. */
const SAYS: Record<Shelf | "recent", string> = {
  recent: "The newest works from the Submission community",
  footage: "Video clips from the Submission community",
  photo: "Photos from the Submission community",
  graphic: "Graphics from the Submission community",
  music: "Music from the Submission community",
  sound: "Sounds from the Submission community",
  template: "Editable templates from the Submission community",
  community: "Images, clips and files passed on by the Submission community",
  archives: "Archival works kept by the Submission community",
};

function listingAt(slug: string): Listing | null {
  const recent = slug === RECENT.toLowerCase();
  const shelf = shelfAt(slug);
  if (!shelf && !recent) return null;
  const title = shelf ? shelves[shelf] : RECENT;
  const href = (about?: string) => (shelf ? shelfHref(shelf, about) : recentHref(about));
  return {
    shelf,
    title,
    href,
    meta: {
      kind: "page",
      title: shelf ? `Studio ${title.toLowerCase()}` : "Recent in Studio",
      shareTitle: shelf ? `${title}, WikiSubmission Studio` : "New in WikiSubmission Studio",
      description: `${SAYS[shelf ?? "recent"]}, to look through by subject and download.`,
      path: href(),
      image: { kind: "studio-shelf", shelf: shelf ?? "recent" },
      breadcrumbs: [
        ["Studio", site.studio],
        [title, href()],
      ],
    },
  };
}

export async function generateMetadata({ params }: Props) {
  const listing = listingAt((await params).shelf);
  return listing ? pageMeta(listing.meta) : {};
}

/** All of one shelf, or the newest of every one, a page at a time, narrowed by what is in it. */
export default async function StudioShelfPage({ params, searchParams }: Props) {
  const listing = listingAt((await params).shelf);
  if (!listing) notFound();
  const { shelf, title, href: hrefOf, meta } = listing;
  const asked = await searchParams;
  const one = (key: string) => (typeof asked[key] === "string" ? asked[key] : "");
  const page = Math.max(1, Math.floor(Number(one("page"))) || 1);
  // The collections alone, once there are more than stand over the files.
  const only = !!shelf && one("show") === "collections";
  const { collections, collected, things, count, about, subjects } = await studioShelf(shelf, {
    about: one("about").trim().slice(0, 100),
    page,
    size: SIZE,
    first: COLLECTIONS,
    only,
  });
  const files = things.flatMap(({ file }) => file ?? []);
  const pages = Math.ceil((only ? collected : count) / SIZE);
  const at = (n: number, sets = only) => {
    const more = [...(sets ? ["show=collections"] : []), ...(n > 1 ? [`page=${n}`] : [])].join("&");
    const href = hrefOf(about);
    return more ? `${href}${about ? "&" : "?"}${more}` : href;
  };
  // They open the shelf, and its later pages go on with the files alone.
  const sets = only || page === 1 ? collections : [];
  // The subject chosen is always among those offered, so it can be let go of.
  const offered = subjects.filter((s, i) => i < SUBJECTS || s.name === about);
  const heading = !shelf && about ? about : title;
  return (
    <Page
      header={
        <VStack spacing="md" alignment="leading">
          <ButtonLink href={only ? hrefOf(about) : site.studio} variant="glass">
            <ChevronGlyph direction="back" aria-hidden />
            {only ? title : "Studio"}
          </ButtonLink>
          <PageHeader title={only ? `${title} collections` : heading} />
        </VStack>
      }
      backdrop="window"
    >
      <JsonLd page={meta} />
      <VStack spacing="lg">
        {offered.length > 1 || about ? (
          <ChipGroup label="Subject" scroll>
            <ChipLink href={hrefOf()} selected={!about}>
              All
            </ChipLink>
            {offered.map((s) => (
              <ChipLink key={s.name} href={hrefOf(s.name)} selected={s.name === about}>
                {s.name}
              </ChipLink>
            ))}
          </ChipGroup>
        ) : null}
        {only ? (
          <StudioCollections albums={sets} />
        ) : sets.length ? (
          <StudioSection
            id="studio-collections"
            title="Collections"
            {...(collected > sets.length ? { href: at(1, true) } : {})}
          >
            <StudioCollections albums={sets} />
          </StudioSection>
        ) : null}
        {!shelf && things.length ? (
          <StudioThings things={things} />
        ) : files.length && sets.length ? (
          <StudioSection id="studio-all" title="More files">
            <StudioFiles files={files} shelf={shelf} />
          </StudioSection>
        ) : files.length ? (
          <StudioFiles files={files} shelf={shelf} />
        ) : sets.length ? null : (
          <EmptyState>{about ? "Nothing here matches." : NOTHING_PUBLISHED}</EmptyState>
        )}
        {pages > 1 ? (
          <Pagination
            page={page}
            pages={pages}
            previous={page > 1 ? at(page - 1) : null}
            next={page < pages ? at(page + 1) : null}
          />
        ) : null}
      </VStack>
    </Page>
  );
}
