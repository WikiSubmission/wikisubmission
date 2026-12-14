/**
 * The offline packs the apps keep (docs/Features/offline.md): read-only content, versioned, served
 * by the web app and imported whole into each app's own database, so the Quran, the Library's
 * catalog and the communities read on a phone with no connection. Every app, iOS now and Android
 * later, reads these shapes and nothing else of the server's to do it.
 */

/** Every pack, in the order an app takes them: the Quran first, the Library's text last. */
export const PACK_IDS = [
  "quran",
  "library",
  "communities",
  "community-reference",
  "library-text",
] as const;
export type PackId = (typeof PACK_IDS)[number];

export const isPackId = (v: string): v is PackId => (PACK_IDS as readonly string[]).includes(v);

/**
 * The manifest's and a pack's format; a change an older app cannot read raises it. 2 added the
 * closing line (`PackEndLine`) and the definition's part of the version.
 */
export const PACK_FORMAT = 2;

/**
 * The tables each pack carries, each exactly once, which an app holds a pack to: one that names
 * another, repeats one or leaves one out is refused whole.
 */
export const PACK_TABLES: Record<PackId, readonly string[]> = {
  quran: [
    "quran_chapters",
    "quran_verses",
    "quran_words",
    "quran_footnotes",
    "quran_subtitles",
    "quran_verse_notes",
    "quran_documents",
    "quran_document_blocks",
    "quran_reciters",
  ],
  library: [
    "library_shelves",
    "library_catalog",
    "library_works",
    "library_resources",
    "library_topics",
    "library_work_topics",
    "library_counts",
    "library_topic_counts",
  ],
  communities: [
    "communities",
    "community_meetups",
    "locations",
    "community_locations",
    "online_communities",
  ],
  // The areas of the world and the kinds of gathering, a pack of their own: an app holds a pack
  // to its tables, so a table added to `communities` would have an older build refuse the whole.
  "community-reference": ["community_areas", "community_meetup_kinds"],
  "library-text": ["library_text_parts"],
};

/** One pack as the manifest lists it. */
export interface PackEntry {
  id: PackId;
  /**
   * What its bytes are: the newest change among its tables ("0" for none yet) and the sum of their
   * revisions, as `content_revisions` answers, then a dot and a short hash of what the pack reads
   * (`PACKS`), so a change to its columns or tables makes a new version though no row changed. An
   * app compares it whole and never reads into it.
   */
  version: string;
  /**
   * Where it is fetched, relative to the site's origin. It carries the version, and its answer is
   * those bytes or a refusal, never another version's.
   */
  path: string;
}

/** `GET /api/packs`: every pack and its version. */
export interface PackManifest {
  format: typeof PACK_FORMAT;
  packs: PackEntry[];
}

/**
 * A table as a pack carries it: its columns once, then each row as an array in that order. A
 * json or array column is the value itself; the app keeps it as JSON text.
 */
export interface PackTable {
  columns: string[];
  rows: unknown[][];
}

/** A pack's tables, each replacing the app's copy whole. */
export interface PackFile {
  format: typeof PACK_FORMAT;
  id: PackId;
  version: string;
  tables: Record<string, PackTable>;
}

/** The first line of a pack as it is sent. */
export interface PackHeader {
  format: typeof PACK_FORMAT;
  id: PackId;
  version: string;
}

/** The line that opens each table, before its rows. */
export interface PackTableLine {
  table: string;
  columns: string[];
}

/**
 * The last line of a pack: each table and how many rows it sent, so an app knows it read the whole
 * pack and not a download that stopped between two rows.
 */
export interface PackEndLine {
  end: true;
  tables: Record<string, number>;
}

/**
 * `GET /api/packs/<id>?v=<version>`, gzipped: one JSON value a line, so an app imports it as it
 * reads it rather than holding it whole. The header (`PackHeader`) first; then for each table the
 * line that names it and its columns (`PackTableLine`, an object), and each of its rows (an array,
 * as wide as the columns, in their order); then the end (`PackEndLine`), and nothing after it.
 */
export function packLines(pack: PackFile): string {
  const lines = [
    JSON.stringify({
      format: pack.format,
      id: pack.id,
      version: pack.version,
    } satisfies PackHeader),
  ];
  for (const [table, { columns, rows }] of Object.entries(pack.tables)) {
    lines.push(JSON.stringify({ table, columns } satisfies PackTableLine));
    for (const row of rows) lines.push(JSON.stringify(row));
  }
  const counts = Object.fromEntries(
    Object.entries(pack.tables).map(([table, { rows }]) => [table, rows.length]),
  );
  lines.push(JSON.stringify({ end: true, tables: counts } satisfies PackEndLine));
  return `${lines.join("\n")}\n`;
}
