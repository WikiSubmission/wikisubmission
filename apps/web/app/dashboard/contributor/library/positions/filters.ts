import type { Row, WsClient } from "@ws/db";

/**
 * What the Positions board reads from its address: the words, the state, the topic (a topic's
 * id, `topics` to group a search, `all` for every position in the state, or `none` for the ones under no topic), the page.
 */
export type PositionsFilters = {
  q?: string;
  state?: string;
  topic?: string;
  page?: string;
};

/** How many positions the board shows at a time. */
export const PAGE_SIZE = 50;

export const STATES = ["proposed", "approved", "retired"] as const;
export type PositionState = (typeof STATES)[number];
export const STATE_LABELS: Record<PositionState, string> = {
  proposed: "Proposed",
  approved: "Approved",
  retired: "Retired",
};
export const isState = (value: unknown): value is PositionState =>
  STATES.includes(value as PositionState);

export const VOICES = ["khalifa", "quran", "other"] as const;
export type Voice = (typeof VOICES)[number];
export const VOICE_LABELS: Record<Voice, string> = {
  khalifa: "His own words",
  quran: "A verse he cites",
  other: "Another voice",
};

export type PositionRow = Pick<
  Row<"ai_positions">,
  "id" | "code" | "statement" | "voice" | "state" | "work_id" | "created_at"
> & {
  library_works: { title: string } | null;
};

/**
 * The board as the address asks for it: how many positions there are in each state and how many
 * each topic holds in the chosen one (for the words, when given; the proposed ones unless the
 * address names a state or none are proposed), and, for a topic or words, a page of the
 * positions in that state, newest first.
 */
export async function positionsPage(db: WsClient, filters: PositionsFilters) {
  const q = filters.q?.trim() || undefined;
  const page = Math.max(1, Number(filters.page) || 1);
  const [counted, topics, ...wholes] = await Promise.all([
    db.rpc("ai_position_counts", q ? { p_query: q } : {}),
    db.from("library_topics").select("id,code,title").order("title").limit(1000),
    // A position under two topics counts once in the whole.
    ...STATES.map((s) => {
      let whole = db
        .from("ai_positions")
        .select("id", { count: "exact", head: true })
        .eq("state", s);
      if (q) whole = whole.textSearch("search", q, { type: "websearch", config: "english" });
      return whole;
    }),
  ]);
  if (counted.error) throw counted.error;
  if (topics.error) throw topics.error;
  const totals = Object.fromEntries(STATES.map((s, i) => [s, wholes[i]?.count ?? 0])) as Record<
    PositionState,
    number
  >;
  // The board opens on what is waiting; with nothing proposed, on the first state that holds any.
  const state: PositionState = isState(filters.state)
    ? filters.state
    : (STATES.find((s) => totals[s] > 0) ?? "proposed");
  const perTopic: Record<string, number> = {};
  for (const c of counted.data ?? []) {
    if (c.state !== state) continue;
    perTopic[c.topic_id ?? ""] = (perTopic[c.topic_id ?? ""] ?? 0) + Number(c.positions);
  }
  const topic =
    topics.data?.find((t) => t.code === filters.topic || t.id === filters.topic) ?? null;
  // Every position in the state, or the ones filed under no topic, where the address asks.
  const scope = filters.topic === "all" || filters.topic === "none" ? filters.topic : null;
  let rows: PositionRow[] = [];
  let more = false;
  const listing = !!(topic || scope || (q && filters.topic !== "topics"));
  if (listing) {
    const columns = "id,code,statement,voice,state,work_id,created_at,library_works(title)";
    const from = (page - 1) * PAGE_SIZE;
    const to = page * PAGE_SIZE;
    const found = topic
      ? await (q
          ? db
              .from("ai_positions")
              .select(`${columns},ai_position_topics!inner(topic_id)`)
              .eq("state", state)
              .eq("ai_position_topics.topic_id", topic.id)
              .textSearch("search", q, { type: "websearch", config: "english" })
              .order("created_at", { ascending: false })
              .range(from, to)
          : db
              .from("ai_positions")
              .select(`${columns},ai_position_topics!inner(topic_id)`)
              .eq("state", state)
              .eq("ai_position_topics.topic_id", topic.id)
              .order("created_at", { ascending: false })
              .range(from, to))
      : scope === "none"
        ? // No row of the join: the position is filed nowhere.
          await (q
            ? db
                .from("ai_positions")
                .select(`${columns},ai_position_topics(topic_id)`)
                .eq("state", state)
                .is("ai_position_topics", null)
                .textSearch("search", q, { type: "websearch", config: "english" })
                .order("created_at", { ascending: false })
                .range(from, to)
            : db
                .from("ai_positions")
                .select(`${columns},ai_position_topics(topic_id)`)
                .eq("state", state)
                .is("ai_position_topics", null)
                .order("created_at", { ascending: false })
                .range(from, to))
        : await (q
            ? db
                .from("ai_positions")
                .select(columns)
                .eq("state", state)
                .textSearch("search", q, { type: "websearch", config: "english" })
                .order("created_at", { ascending: false })
                .range(from, to)
            : db
                .from("ai_positions")
                .select(columns)
                .eq("state", state)
                .order("created_at", { ascending: false })
                .range(from, to));
    if (found.error) throw found.error;
    const data: PositionRow[] = found.data ?? [];
    more = data.length > PAGE_SIZE;
    rows = data.slice(0, PAGE_SIZE).map((p) => ({
      id: p.id,
      code: p.code,
      statement: p.statement,
      voice: p.voice,
      state: p.state,
      work_id: p.work_id,
      created_at: p.created_at,
      library_works: p.library_works,
    }));
  }
  return {
    state,
    q,
    page,
    listing,
    totals,
    topic,
    scope,
    topics: (topics.data ?? [])
      .map((t) => ({ id: t.id, code: t.code, title: t.title, positions: perTopic[t.id] ?? 0 }))
      .filter((t) => t.positions > 0)
      .sort((a, b) => b.positions - a.positions || a.title.localeCompare(b.title)),
    unfiled: perTopic[""] ?? 0,
    rows,
    more,
  };
}

export type PositionsPage = Awaited<ReturnType<typeof positionsPage>>;
