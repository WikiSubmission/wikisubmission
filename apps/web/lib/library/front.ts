import "server-only";
import {
  type LibrarySection,
  type LibraryShelf,
  type LibraryTile,
  libraryCounts,
  libraryEntries,
  libraryLeaves,
  libraryShelves,
  listedLibrary,
} from "@ws/db";
import { unstable_cache } from "next/cache";
import { LIBRARY_TAG, publicLibrary } from ".";

/** A section's shelves with a row of works each, as the home page and the app's Library front draw them. */
export interface LibraryFrontSection {
  section: LibrarySection;
  rows: Array<{ shelf: LibraryShelf; works: LibraryTile[] }>;
}

/** How many works a shelf's row shows on the home page, as the app's Library front shows. */
const ROW = 8;

/**
 * The Library's front for a page that is not the Library's: every section visible that holds
 * works, the reduced left to the Library's own pages (`listedLibrary` with `front`), each
 * of its shelves with its first works in the shelf's own order, a day's cache under the Library's
 * tag, which a dashboard publish clears. A failed read is no sections, so the home page stands
 * without its Library row rather than failing for it.
 */
export const libraryFront = unstable_cache(
  async (): Promise<LibraryFrontSection[]> => {
    const db = publicLibrary();
    const [sections, counts] = await Promise.all([libraryShelves(db), libraryCounts(db)]);
    const shown = await Promise.all(
      listedLibrary(sections, { front: true }).map(async (section) => {
        const leaves = libraryLeaves(section).filter((l) => counts[l.id]);
        const rows = await Promise.all(
          leaves.map(async (shelf) => ({
            shelf,
            works: (await libraryEntries(db, { shelf: shelf.id, sort: shelf.sort, limit: ROW }))
              .rows,
          })),
        );
        return { section, rows: rows.filter((r) => r.works.length) };
      }),
    );
    return shown.filter((s) => s.rows.length);
  },
  ["library-front"],
  { revalidate: 86_400, tags: [LIBRARY_TAG] },
);
