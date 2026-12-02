import {
  type LibrarySection,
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
  page?: string;
};

/** How many works the list shows at a time. */
export const PAGE_SIZE = 50;

/**
 * The Works list as the address asks for it: every shelf with how many works it holds for the
 * words, the section chosen (else the first that holds any), the shelf within it, and a page of
 * that shelf's works in the shelf's own order. Four reads, however many shelves there are. With a
 * gap chosen (Needs attention), the counts are of the works that lack that thing, and the
 * section and shelf chosen are the first that hold one where the address's hold none, so the
 * row is a lens over the whole Library rather than one shelf.
 */
export async function worksPage(db: WsClient, filters: WorksFilters) {
  const gap = libraryGap(filters.gap);
  const [sections, all, gaps] = await Promise.all([
    libraryShelves(db),
    libraryCounts(db, filters.q),
    libraryGapCounts(db, filters.q),
  ]);
  const counts = gap ? gaps.byShelf[gap] : all;
  const held = (s: LibrarySection) => libraryLeaves(s).reduce((n, l) => n + (counts[l.id] ?? 0), 0);
  const named = sections.find((s) => s.slug === filters.section);
  const section =
    (named && (!gap || held(named) > 0) ? named : undefined) ??
    sections.find((s) => held(s) > 0) ??
    named ??
    sections[0] ??
    null;
  const leaves = section ? libraryLeaves(section) : [];
  const namedShelf = leaves.find((l) => l.slug === filters.shelf);
  const shelf =
    (namedShelf && (!gap || (counts[namedShelf.id] ?? 0) > 0) ? namedShelf : undefined) ??
    leaves.find((l) => (counts[l.id] ?? 0) > 0) ??
    namedShelf ??
    leaves[0] ??
    null;
  const page = Math.max(1, Number(filters.page) || 1);
  const entries = shelf
    ? await libraryEntries(db, {
        shelf: shelf.id,
        sort: shelf.sort,
        query: filters.q,
        gap,
        page,
        limit: PAGE_SIZE,
      })
    : { rows: [], more: false, page };
  return {
    sections: sections.map((s) => ({ ...s, total: held(s) })),
    counts,
    /** How many works in the whole Library lack each thing, for the Needs attention row. */
    gaps: gaps.total,
    section,
    shelf,
    ...entries,
  };
}

export type WorksPage = Awaited<ReturnType<typeof worksPage>>;
