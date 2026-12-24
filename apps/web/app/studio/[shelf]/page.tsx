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
import { StudioFiles } from "../studio-files";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ shelf: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Whole rows at two, three and four across. */
const SIZE = 48;
/** The subjects offered: enough to narrow by, never a wall of them. */
const SUBJECTS = 24;

interface Listing {
  /** Null for the newest of all. */
  shelf: Shelf | null;
  title: string;
  href: (about?: string) => string;
  meta: PageMeta;
}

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
      description: `${shelf ? title : "The newest works"} from the Submission community on WikiSubmission, to look through by subject and save for your own projects.`,
      path: href(),
      image: { kind: "page", p: "studio" },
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
  const { items, count, about, subjects } = await studioShelf(
    shelf,
    one("about").trim().slice(0, 100),
    page,
    SIZE,
  );
  const pages = Math.ceil(count / SIZE);
  const at = (n: number) => {
    const href = hrefOf(about);
    return n > 1 ? `${href}${about ? "&" : "?"}page=${n}` : href;
  };
  // The subject chosen is always among those offered, so it can be let go of.
  const offered = subjects.filter((s, i) => i < SUBJECTS || s.name === about);
  return (
    <Page
      header={
        <VStack spacing="md" alignment="leading">
          <ButtonLink href={site.studio} variant="glass">
            <ChevronGlyph direction="back" aria-hidden />
            Studio
          </ButtonLink>
          <PageHeader title={title} />
        </VStack>
      }
      backdrop="window"
    >
      <JsonLd page={meta} />
      <VStack spacing="lg">
        {offered.length > 1 ? (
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
        {items.length ? (
          <StudioFiles items={items} shelf={shelf} />
        ) : (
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
