// The Quran's themes and figures (its prophets and messengers): Library topics with a kind, each opening on its passages in
// order (library_topic_passages). The cron-suggest worker puts them on shelves, the ai service
// writes each one's account, and the web gives each its page under /quran/topics. A folder whose
// name starts with an underscore is shared code, never deployed as a function of its own.
import type { Db } from "./db.ts";

export type SubjectKind = "theme" | "figure";

export interface Subject {
  id: string;
  slug: string;
  title: string;
  kind: SubjectKind;
  /** The passages its page opens with, in reading order: "2:153", "12:4-6". */
  passages: string[];
}

/** Every theme and figure by title, or those of one kind, with passages; throws on failure. */
export async function readSubjects(
  db: Db,
  kind?: SubjectKind,
  signal?: AbortSignal,
): Promise<Subject[]> {
  let query = db
    .from("library_topics")
    .select("id, slug, title, kind, library_topic_passages(position, ref)")
    .in("kind", kind ? [kind] : ["theme", "figure"])
    .order("title");
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw new Error(`subjects: ${error.message}`);
  return (data ?? []).map((t) => ({
    id: t.id,
    slug: t.slug,
    title: t.title,
    kind: t.kind as SubjectKind,
    passages: [...(t.library_topic_passages ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((p) => p.ref),
  }));
}
