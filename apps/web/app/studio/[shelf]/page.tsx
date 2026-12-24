import { site } from "@ws/site";
import { ChipGroup, ChipLink, EmptyState, Page, PageHeader, Pagination, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { NOTHING_PUBLISHED } from "../../../content/errors";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { type Shelf, shelfAt, shelfHref, shelves } from "../../../lib/studio";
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

const META = (shelf: Shelf): PageMeta => ({
  kind: "page",
  title: `Studio ${shelves[shelf].toLowerCase()}`,
  description: `${shelves[shelf]} from the Submission community on WikiSubmission, to look through by subject and save for your own projects.`,
  path: shelfHref(shelf),
  image: { kind: "page", p: "studio" },
  breadcrumbs: [
    ["Studio", site.studio],
    [shelves[shelf], shelfHref(shelf)],
  ],
});

export async function generateMetadata({ params }: Props) {
  const shelf = shelfAt((await params).shelf);
  return shelf ? pageMeta(META(shelf)) : {};
}

/** All of one shelf, a page at a time, narrowed by what is in it. */
export default async function StudioShelfPage({ params, searchParams }: Props) {
  const shelf = shelfAt((await params).shelf);
  if (!shelf) notFound();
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
    const href = shelfHref(shelf, about);
    return n > 1 ? `${href}${about ? "&" : "?"}page=${n}` : href;
  };
  // The subject chosen is always among those offered, so it can be let go of.
  const offered = subjects.filter((s, i) => i < SUBJECTS || s.name === about);
  return (
    <Page header={<PageHeader title={shelves[shelf]} />} backdrop="window">
      <JsonLd page={META(shelf)} />
      <VStack spacing="lg">
        {offered.length > 1 ? (
          <ChipGroup label="Subject" scroll>
            <ChipLink href={shelfHref(shelf)} selected={!about}>
              All
            </ChipLink>
            {offered.map((s) => (
              <ChipLink key={s.name} href={shelfHref(shelf, s.name)} selected={s.name === about}>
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
