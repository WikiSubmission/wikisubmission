import "server-only";

import { isUuid } from "@ws/db";
import { authClient } from "../../../../lib/auth/server";
import type { Filters } from "./links";
import { type Asset, BUCKET, type State, states, type TagKey } from "./studio";

/** A file as a page shows it, with a private address for what it holds. */
export type StudioFile = Asset & { src: string | null };
export interface Shelf {
  state: State;
  files: StudioFile[];
  count: number;
}
/** What the team has said of other files, offered for the next. */
export type Said = Record<TagKey | "credit" | "source", string[]>;

/** How long a private address opens its file: a working day on one page. */
const OPENS_FOR = 8 * 60 * 60;
/** A group beside the others, and one alone. */
const SOME = 24;
export const MANY = 60;

type Db = Awaited<ReturnType<typeof authClient>>;

async function opened(db: Db, rows: Asset[]): Promise<StudioFile[]> {
  const ids = rows.filter((a) => a.mime).map((a) => a.id);
  const { data, error } = ids.length
    ? await db.storage.from(BUCKET).createSignedUrls(ids, OPENS_FOR)
    : { data: [], error: null };
  if (error) console.error("studio: the files' addresses", error);
  const src = new Map((data ?? []).map((s) => [s.path, s.signedUrl]));
  return rows.map((a) => ({ ...a, src: src.get(a.id) || null }));
}

/** Files by where they stand, newest first: every group's first, or one group's page. */
export async function studioShelves(filters: Filters): Promise<Shelf[]> {
  const db = await authClient();
  const each = filters.state ? MANY : SOME;
  const from = filters.state ? (filters.page - 1) * MANY : 0;
  const shown = filters.state ? [filters.state] : (Object.keys(states) as State[]);
  return Promise.all(
    shown.map(async (state) => {
      let query = db
        .rpc("search_studio_assets", { p_query: filters.q }, { count: "exact" })
        .eq("state", state);
      if (filters.medium === "archives") query = query.eq("archival", true);
      else if (filters.medium) query = query.eq("medium", filters.medium);
      const { data, count, error } = await query
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, from + each - 1);
      // Past the last page there is nothing to show, which is no failure.
      if (error && error.code !== "PGRST103") throw error;
      return { state, files: await opened(db, data ?? []), count: count ?? 0 };
    }),
  );
}

/** These files in the order asked for; what is gone is left out. */
export async function studioFiles(ids: readonly string[]): Promise<StudioFile[]> {
  const known = ids.filter(isUuid);
  if (!known.length) return [];
  const db = await authClient();
  const { data, error } = await db.from("studio_assets").select("*").in("id", known);
  if (error) throw error;
  const rows = new Map(data.map((a) => [a.id, a]));
  return opened(
    db,
    known.flatMap((id) => rows.get(id) ?? []),
  );
}

export async function studioSaid(): Promise<Said> {
  const db = await authClient();
  const [labels, credits] = await Promise.all([
    db.rpc("studio_tags"),
    db
      .from("studio_assets")
      .select("credit,source")
      .order("updated_at", { ascending: false })
      .limit(200),
  ]);
  if (labels.error || credits.error)
    console.error("studio: what others say", labels.error ?? credits.error);
  const of = (key: TagKey) =>
    (labels.data ?? []).filter((t) => t.category === key).map((t) => t.label);
  const last = (key: "credit" | "source") =>
    [...new Set((credits.data ?? []).map((a) => a[key]).filter((v) => v && v.length <= 60))].slice(
      0,
      6,
    );
  return {
    subjects: of("subjects"),
    themes: of("themes"),
    moods: of("moods"),
    uses: of("uses"),
    credit: last("credit"),
    source: last("source"),
  };
}
