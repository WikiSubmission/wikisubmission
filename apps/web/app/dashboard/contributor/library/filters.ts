import {
  LIBRARY_GAPS,
  type LibraryGap,
  libraryCounts,
  libraryEntries,
  libraryGap,
  libraryGapCounts,
  libraryLeaves,
  libraryShelves,
  type WsClient,
} from "@ws/db";

/**
 * What the Works list reads from its address: the words, the section, the series, the gap, the page.
 */
export type WorksFilters = {
  q?: string;
  section?: string;
  shelf?: string;
  /** Works that lack one thing (`LIBRARY_GAPS`): a file, a credit, a description, AI use, or marked Check. */
  gap?: string;
  sort?: string;
  page?: string;
};

/** How many works the list shows at a time. */
export const PAGE_SIZE = 50;

/** A section includes all its series until the contributor picks one. */
export async function worksPage(db: WsClient, filters: WorksFilters) {
  const gap = libraryGap(filters.gap);
  const [tree, all, gaps] = await Promise.all([
    libraryShelves(db),
    libraryCounts(db, filters.q),
    libraryGapCounts(db, filters.q),
  ]);
  const counts = gap ? gaps.byShelf[gap] : all;
  const sum = (ids: string[], values: Record<string, number>) =>
    ids.reduce((n, id) => n + (values[id] ?? 0), 0);
  const sections = tree.map((s) => ({
    ...s,
    total: sum(
      libraryLeaves(s).map((l) => l.id),
      counts,
    ),
  }));
  const section = sections.find((s) => s.slug === filters.section);
  const leaves = section ? libraryLeaves(section) : sections.flatMap(libraryLeaves);
  const shelf =
    section &&
    (!section.series.length ? section : section.series.find((l) => l.slug === filters.shelf));
  const ids = shelf ? [shelf.id] : leaves.map((l) => l.id);
  const total = sum(ids, counts);
  const scopedGaps = { ...gaps.total };
  for (const key of Object.keys(LIBRARY_GAPS) as LibraryGap[])
    scopedGaps[key] = sum(ids, gaps.byShelf[key]);
  const page = Math.min(
    Math.max(1, Math.ceil(total / PAGE_SIZE)),
    Math.max(1, Math.floor(Number(filters.page) || 1)),
  );
  const sort = ["title", "date_asc", "date_desc"].find((s) => s === filters.sort);
  const entries = ids.length
    ? await libraryEntries(db, {
        shelf: shelf?.id ?? ids,
        sort: sort ?? shelf?.sort,
        query: filters.q,
        gap,
        page,
        limit: PAGE_SIZE,
      })
    : { rows: [], more: false, page };
  return { sections, counts, total, gaps: scopedGaps, section, shelf, gap, sort, ...entries };
}

export type WorksPage = Awaited<ReturnType<typeof worksPage>>;
