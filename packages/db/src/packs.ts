import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PACK_FORMAT,
  PACK_IDS,
  type PackFile,
  type PackId,
  type PackManifest,
  type PackTable,
} from "../supabase/functions/_shared/contract/packs.ts";
import type { WsClient } from "./index.ts";
import type { Database } from "./types.gen.ts";

/**
 * What each offline pack holds (docs/Features/offline.md). A pack is built through the public key,
 * so it holds what a stranger may read and nothing more: a published work, a published community,
 * a published reciter. A table is read whole in its key's order; a call is a database function's
 * answer kept as a table of its own, where the app shows what the function works out (how many
 * works a shelf holds). `versionedBy` is every content table whose change changes the pack.
 *
 * Every source names the columns it sends, and a pack carries those and no others: a column added
 * to a table reaches a phone only when it is named here, which changes the definition and so the
 * version. Read with `*`, a new column would change the bytes under a version a phone already holds,
 * and the phone, seeing the version it has, would never take them.
 */
interface TableSource {
  table: string;
  columns: readonly string[];
  order: string[];
  /** Rows kept only where the column holds the value, as the app's own read filters them. */
  where?: [string, string | boolean];
}

interface CallSource {
  /** The table the answer is kept as, on the phone. */
  table: string;
  call: string;
  args: Record<string, unknown>;
  columns: readonly string[];
  /** The columns the answer is paged in, which together name one row. */
  order: string[];
}

type Source = TableSource | CallSource;

interface PackDefinition {
  sources: Source[];
  versionedBy: string[];
}

type Readable = Database["public"]["Tables"] & Database["public"]["Views"];
type Calls = Database["public"]["Functions"];

/** A table's source, its columns checked against the generated types. */
const read = <T extends keyof Readable & string>(
  table: T,
  columns: ReadonlyArray<keyof Readable[T]["Row"] & string>,
  order: Array<keyof Readable[T]["Row"] & string>,
  where?: [keyof Readable[T]["Row"] & string, string | boolean],
): TableSource => ({ table, columns, order, ...(where ? { where } : {}) });

/** A call's source, its columns checked against what the function returns. */
const call = <F extends keyof Calls & string>(
  table: string,
  name: F,
  args: Calls[F]["Args"],
  columns: ReadonlyArray<
    keyof (Calls[F]["Returns"] extends ReadonlyArray<infer R> ? R : never) & string
  >,
  order: Array<keyof (Calls[F]["Returns"] extends ReadonlyArray<infer R> ? R : never) & string>,
): CallSource => ({ table, call: name, args: args as Record<string, unknown>, columns, order });

/** The translations a verse, a footnote and a subtitle carry, in one order. */
const LANGUAGES = [
  "english",
  "turkish",
  "french",
  "german",
  "bahasa",
  "persian",
  "tamil",
  "swedish",
  "russian",
  "bengali",
  "urdu",
  "spanish",
] as const;

const QURAN_TABLES = [
  "quran_chapters",
  "quran_verses",
  "quran_words",
  "quran_footnotes",
  "quran_subtitles",
  "quran_verse_notes",
  "quran_documents",
  "quran_document_blocks",
  "quran_reciters",
];

export const PACKS: Record<PackId, PackDefinition> = {
  quran: {
    sources: [
      read(
        "quran_chapters",
        [
          "chapter_number",
          "verse_count",
          "revelation_order",
          "title_arabic",
          "title_transliterated",
          ...LANGUAGES.map((l) => `title_${l}` as const),
        ],
        ["chapter_number"],
      ),
      read(
        "quran_verses",
        [
          "verse_index",
          "verse_id",
          "chapter_number",
          "verse_number",
          "arabic",
          "arabic_clean",
          "transliterated",
          ...LANGUAGES,
        ],
        ["chapter_number", "verse_number"],
      ),
      read(
        "quran_words",
        [
          "verse_id",
          "chapter_number",
          "verse_number",
          "word_index",
          "root_word",
          "arabic",
          "english",
          "transliterated",
          "meanings",
        ],
        ["chapter_number", "verse_number", "word_index"],
      ),
      read(
        "quran_footnotes",
        ["verse_id", "chapter_number", "verse_number", ...LANGUAGES],
        ["chapter_number", "verse_number"],
      ),
      read(
        "quran_subtitles",
        ["verse_id", "chapter_number", "verse_number", ...LANGUAGES],
        ["chapter_number", "verse_number"],
      ),
      read(
        "quran_verse_notes",
        [
          "verse_id",
          "chapter_number",
          "verse_number",
          "gist",
          "related",
          "topics",
          "model",
          "generated_at",
        ],
        ["verse_id"],
      ),
      read(
        "quran_documents",
        [
          "key",
          "appendix_number",
          "title",
          "position",
          "first_page",
          "last_page",
          "source_pdf",
          "preview",
        ],
        ["key"],
      ),
      read(
        "quran_document_blocks",
        ["document", "position", "page", "kind", "content", "plain"],
        ["document", "position"],
      ),
      read(
        "quran_reciters",
        [
          "id",
          "name",
          "short_name",
          "language",
          "position",
          "published",
          "in_progress",
          "created_at",
          "updated_at",
        ],
        ["id"],
        ["published", true],
      ),
    ],
    versionedBy: QURAN_TABLES,
  },
  library: {
    sources: [
      read(
        "library_shelves",
        [
          "id",
          "parent_id",
          "slug",
          "title",
          "description",
          "sort",
          "position",
          "revision",
          "created_at",
          "ai_enabled",
          "ai_weight",
          "listed",
          "visibility",
        ],
        ["id"],
      ),
      read(
        "library_catalog",
        [
          "id",
          "slug",
          "title",
          "author",
          "publisher",
          "format",
          "description",
          "published_on",
          "position",
          "status",
          "access",
          "ai_allowed",
          "attention",
          "created_at",
          "updated_at",
          "shelf_id",
          "shelf_slug",
          "shelf_title",
          "section_id",
          "section_slug",
          "section_title",
          "topic_ids",
          "author_ids",
          "hosted",
          "linked",
        ],
        ["id"],
      ),
      read("library_works", ["id", "domain_ref"], ["id"]),
      read(
        "library_resources",
        [
          "id",
          "work_id",
          "kind",
          "label",
          "url",
          "storage_path",
          "file_hash",
          "media_type",
          "size_bytes",
          "extraction_error",
          "created_at",
        ],
        ["id"],
      ),
      read("library_topics", ["id", "slug", "title", "revision", "kind"], ["id"]),
      read("library_work_topics", ["work_id", "topic_id"], ["work_id", "topic_id"]),
      call(
        "library_counts",
        "library_counts",
        { p_query: "" },
        ["shelf_id", "total"],
        ["shelf_id"],
      ),
      call(
        "library_topic_counts",
        "library_topic_counts",
        {},
        ["topic_id", "slug", "title", "kind", "positions", "works", "passages"],
        ["topic_id"],
      ),
    ],
    versionedBy: [
      "library_shelves",
      "library_works",
      "library_resources",
      "library_topics",
      "library_work_topics",
      "library_topic_passages",
      "library_authors",
      "library_work_authors",
      "ai_positions",
      "ai_position_topics",
      "ai_position_evidence",
    ],
  },
  communities: {
    sources: [
      read(
        "communities",
        [
          "id",
          "name",
          "description",
          "address",
          "locality",
          "region",
          "country",
          "latitude",
          "longitude",
          "place_id",
          "time_zone",
          "published",
          "position",
          "created_at",
          "updated_at",
          "area",
          "image_url",
          "disclaimer",
          "vicinity",
          "aliases",
        ],
        ["id"],
      ),
      read(
        "community_meetups",
        [
          "id",
          "community_id",
          "weekday",
          "starts_at",
          "ends_at",
          "notes",
          "created_at",
          "updated_at",
          "location_id",
          "kind",
          "on_date",
          "name",
          "tags",
          "repeat",
          "nth",
          "from_date",
          "position",
          "url",
          "sun",
          "sun_offset",
        ],
        ["id"],
      ),
      read(
        "locations",
        [
          "id",
          "name",
          "address",
          "approximate",
          "latitude",
          "longitude",
          "place_id",
          "notes",
          "website",
          "email",
          "phone",
          "instagram",
          "created_at",
          "updated_at",
        ],
        ["id"],
      ),
      read(
        "community_locations",
        ["community_id", "location_id", "position"],
        ["community_id", "location_id"],
      ),
      read(
        "online_communities",
        [
          "id",
          "name",
          "platform",
          "url",
          "description",
          "community_id",
          "published",
          "access",
          "position",
          "disclaimer",
          "tags",
          "created_at",
          "updated_at",
        ],
        ["id"],
      ),
    ],
    // The people to contact are read online, as the public reads them, never kept on the phone.
    versionedBy: [
      "communities",
      "community_meetups",
      "locations",
      "community_locations",
      "online_communities",
    ],
  },
  "community-reference": {
    sources: [
      read("community_areas", ["id", "title", "position", "countries"], ["position", "id"]),
      read("community_meetup_kinds", ["id", "title", "position"], ["position", "id"]),
    ],
    versionedBy: ["community_areas", "community_meetup_kinds"],
  },
  "library-text": {
    sources: [
      read(
        "library_text_parts",
        ["id", "work_id", "position", "body", "location_kind", "meta"],
        ["id"],
      ),
    ],
    versionedBy: ["library_text_parts", "library_works"],
  },
};

/** Rows a page reads, PostgREST's own most. */
const PAGE = 1000;
/** Pages read at once. */
const AT_ONCE = 6;

/**
 * A short hash of what a pack reads, a 32-bit FNV-1a in hex, with the format: a change to a
 * pack's sources changes its bytes though no row changed, so it changes the version too.
 */
export function definitionHash(id: PackId): string {
  const text = JSON.stringify([PACK_FORMAT, PACKS[id]]);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

interface Revision {
  revision: number;
  changed: string;
}

/** Each named table's revision and newest change, as `content_revisions` answers them. */
async function changes(db: WsClient, tables: string[]): Promise<Map<string, Revision>> {
  const { data, error } = await db.rpc("content_revisions", { p_tables: tables });
  if (error) throw error;
  return new Map(
    (data ?? []).map((r) => [
      r.table_name,
      { revision: Number(r.revision ?? 0), changed: r.changed ?? "" },
    ]),
  );
}

/**
 * A pack's version: the newest change among its tables ("0" for none), the sum of their
 * revisions, then the hash of its definition. A revision is raised in the transaction that
 * changes its table, and a second writer raises it only once the first commits, so every commit
 * that changes a pack raises the sum: an edit that took its change id early and committed late
 * still moves the version, which the newest id alone did not. The newest id keeps a version
 * new after a restore takes the revisions back.
 */
function versionOf(id: PackId, changed: Map<string, Revision>): string {
  const rows = PACKS[id].versionedBy.map((t) => changed.get(t) ?? { revision: 0, changed: "" });
  const newest =
    rows
      .map((r) => r.changed)
      // The newest of time-ordered ids, compared as the strings they are: not numbers.
      // biome-ignore lint/complexity/useMathMinMax: strings, not numbers
      .reduce((a, b) => (b > a ? b : a), "") || "0";
  const sum = rows.reduce((total, r) => total + r.revision, 0);
  return `${newest}-r${sum}.${definitionHash(id)}`;
}

/** Each pack's version and the address of those bytes. */
export async function packManifest(db: WsClient): Promise<PackManifest> {
  const changed = await changes(db, [...new Set(PACK_IDS.flatMap((id) => PACKS[id].versionedBy))]);
  return {
    format: PACK_FORMAT,
    packs: PACK_IDS.map((id) => {
      const version = versionOf(id, changed);
      return { id, version, path: `/api/packs/${id}?v=${version}` };
    }),
  };
}

/** One pack's version, asked of the database now. */
async function packVersion(db: WsClient, id: PackId): Promise<string> {
  return versionOf(id, await changes(db, PACKS[id].versionedBy));
}

/**
 * Rows as a pack carries them: the source's columns once, each row an array of those values in
 * their order, whatever else the rows hold. A table with no rows is sent with no columns, which the
 * app keeps as an empty table that sends its screen to the network.
 */
export function packTable(
  rows: ReadonlyArray<Record<string, unknown>>,
  columns: readonly string[],
): PackTable {
  if (!rows.length) return { columns: [], rows: [] };
  return { columns: [...columns], rows: rows.map((row) => columns.map((c) => row[c] ?? null)) };
}

/**
 * A table read whole. One ordered by a single key is read by key, each page after the last row's,
 * which stays quick however deep it goes; a page read by offset past a hundred thousand rows,
 * behind row security, outruns the public key's statement time. Any other is read by offset, a few
 * pages at once.
 */
async function readTable(
  db: SupabaseClient,
  source: TableSource,
): Promise<Record<string, unknown>[]> {
  const counted = await (() => {
    let q = db.from(source.table).select("*", { count: "exact", head: true });
    if (source.where) q = q.eq(source.where[0], source.where[1]);
    return q;
  })();
  if (counted.error) throw counted.error;
  const expected = counted.count ?? 0;
  const [key, ...rest] = source.order;
  if (key && rest.length === 0) {
    const rows: Record<string, unknown>[] = [];
    let after: unknown = null;
    // A short page ends the read only once the count is reached: a server that caps a page below
    // PAGE would otherwise end it early and leave the pack whole in form but missing rows.
    while (rows.length < expected) {
      let q = db.from(source.table).select(source.columns.join(", "));
      if (source.where) q = q.eq(source.where[0], source.where[1]);
      if (after !== null) q = q.gt(key, after as string);
      const { data, error } = await q.order(key).limit(PAGE);
      if (error) throw error;
      const page = (data ?? []) as unknown as Record<string, unknown>[];
      if (!page.length) break;
      rows.push(...page);
      after = page[page.length - 1]?.[key] ?? null;
    }
    return complete(source.table, rows, expected);
  }
  const base = () => {
    let q = db.from(source.table).select(source.columns.join(", "));
    if (source.where) q = q.eq(source.where[0], source.where[1]);
    for (const column of source.order) q = q.order(column);
    return q;
  };
  const pages = Math.ceil(expected / PAGE);
  const out: Record<string, unknown>[][] = new Array(pages);
  for (let first = 0; first < pages; first += AT_ONCE) {
    await Promise.all(
      Array.from({ length: Math.min(AT_ONCE, pages - first) }, async (_, i) => {
        const page = first + i;
        const { data, error } = await base().range(page * PAGE, page * PAGE + PAGE - 1);
        if (error) throw error;
        out[page] = (data ?? []) as unknown as Record<string, unknown>[];
      }),
    );
  }
  return complete(source.table, out.flat(), expected);
}

/**
 * A function's answer read whole, in pages ordered by the columns that name a row, so the
 * server's page cap cannot cut it short unseen.
 */
async function readCall(
  db: SupabaseClient,
  source: CallSource,
): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  let expected = Number.POSITIVE_INFINITY;
  while (rows.length < expected) {
    let q = db.rpc(source.call, source.args, { count: "exact" });
    for (const column of source.order) q = q.order(column);
    const { data, error, count } = await q.range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    if (count !== null && count !== undefined) expected = count;
    const page = (data ?? []) as unknown as Record<string, unknown>[];
    if (!page.length) break;
    rows.push(...page);
  }
  return complete(source.table, rows, Number.isFinite(expected) ? expected : rows.length);
}

/**
 * Rows read against the count the same read gave: a pack that holds fewer rows than its source
 * is refused, so the phone keeps the pack it has rather than take one missing part of its book.
 */
function complete(
  table: string,
  rows: Record<string, unknown>[],
  expected: number,
): Record<string, unknown>[] {
  if (rows.length !== expected)
    throw new Error(`pack table ${table}: read ${rows.length} rows of ${expected}`);
  return rows;
}

/** One pack, read whole through the client it is given (the public key, for an app's pack). */
async function buildPack(db: WsClient, id: PackId, version: string): Promise<PackFile> {
  const untyped = db as unknown as SupabaseClient;
  const tables: Record<string, PackTable> = {};
  for (const source of PACKS[id].sources) {
    if ("call" in source) {
      tables[source.table] = packTable(await readCall(untyped, source), source.columns);
    } else {
      tables[source.table] = packTable(await readTable(untyped, source), source.columns);
    }
  }
  return { format: PACK_FORMAT, id, version, tables };
}

/** How many times a pack is built again when its content changed while it was read. */
const BUILD_ATTEMPTS = 3;

/**
 * A pack as its content stands, labeled with the version it is: the version is asked before and
 * after the tables are read, which take many statements, and a pack whose content changed between
 * them is built again, since it may hold rows of both. One that never holds still fails rather
 * than go out under a version it is not.
 */
export async function buildCurrentPack(db: WsClient, id: PackId): Promise<PackFile> {
  for (let attempt = 0; attempt < BUILD_ATTEMPTS; attempt++) {
    const before = await packVersion(db, id);
    const pack = await buildPack(db, id, before);
    if ((await packVersion(db, id)) === before) return pack;
  }
  throw new Error(`pack ${id}: its content changed while it was built, ${BUILD_ATTEMPTS} times`);
}
