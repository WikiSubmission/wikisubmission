import { creditLine as lineOf } from "../../_shared/contract/library.ts";
import type { Db, Row } from "../../_shared/db.ts";
import { catalogCandidate } from "./catalog-import.ts";
import type { Kind } from "./kinds.ts";
import { type MaterialPart, type PassageInput, READERS, type Reader } from "./sources.ts";
import { clean, speechWindows, stamp, windows } from "./text.ts";

/** A work's credits in their order, each with its role. */
type Credits = ReadonlyArray<{
  position: number;
  role?: string | null;
  library_authors: { name: string } | null;
}> | null;

const inOrder = (credits: Credits) =>
  [...(credits ?? [])]
    .sort((a, b) => a.position - b.position)
    .flatMap((c) => (c.library_authors ? [{ name: c.library_authors.name, role: c.role }] : []));

/** A work's credit line as the catalog writes it: "Dr. Rashad Khalifa (Translator)". */
export const creditLine = (credits: Credits) => lineOf(inOrder(credits));

/**
 * The names a work is credited to, without their roles, as an import names its author: an import
 * that compared the line with roles would read every translated work as changed.
 */
export const creditNames = (credits: Credits) =>
  inOrder(credits)
    .map((c) => c.name)
    .join(", ");

/** Search windows from a work's text as it stands, keeping page and time boundaries. */
export function materialPassages(parts: MaterialPart[], title: string): PassageInput[] {
  if (parts.some((p) => p.location_kind === "time"))
    return speechWindows(parts.map((p) => ({ text: p.body, at: p.start_seconds }))).map((w) => {
      const position = parts.findIndex((p) => p.start_seconds === w.at);
      return {
        body: w.text,
        locator: stamp(w.at ?? 0),
        meta: {
          start: w.at ?? 0,
          position: Math.max(position, 0),
          authority: parts[position]?.authority ?? "unresolved",
        },
        context: title,
        quality: w.quality,
      };
    });
  const groups: MaterialPart[][] = [];
  for (const part of parts) {
    const previous = groups.at(-1);
    if (previous && previous[0]?.page === part.page) previous.push(part);
    else groups.push([part]);
  }
  return groups.flatMap((group) =>
    windows(group.map((p, i) => ({ text: p.body, at: i }))).map((w) => {
      const first = group[w.at ?? 0];
      return {
        body: clean(w.text),
        locator: first?.page ? `Page ${first.page}` : `Part ${(w.at ?? 0) + 1}`,
        meta: {
          ...(first?.page ? { page: first.page } : {}),
          ...(first?.block !== undefined ? { block: first.block } : {}),
          position: first ? parts.indexOf(first) : 0,
          authority: first?.authority ?? "unresolved",
        },
        context: title,
      };
    }),
  );
}

/** What a work's document says of it, for a citation and the block Claude reads. */
export const documentMeta = (work: Row<"library_works">, author: string) => ({
  ...(work.meta as Record<string, unknown>),
  author,
  description: work.description,
  library_work: work.id,
  slug: work.slug,
  authority: work.authority,
});

/** A work's text as it stands in the Library, cut into passages. */
export async function textPassages(
  db: Db,
  work: Row<"library_works">,
  author: string,
  signal?: AbortSignal,
): Promise<PassageInput[]> {
  const parts: Row<"library_text_parts">[] = [];
  for (let position = -1; ; ) {
    const query = db
      .from("library_text_parts")
      .select("*")
      .eq("work_id", work.id)
      .gt("position", position)
      .order("position")
      .limit(1000);
    const { data: page, error } = await (signal ? query.abortSignal(signal) : query);
    if (error) throw new Error(error.message);
    parts.push(...(page ?? []));
    if ((page ?? []).length < 1000) break;
    position = page?.at(-1)?.position ?? position;
  }
  return materialPassages(
    parts.map((p) => ({
      body: p.body,
      location_kind: p.location_kind as MaterialPart["location_kind"],
      ...(p.page ? { page: p.page } : {}),
      ...(p.block !== null ? { block: p.block } : {}),
      ...(p.start_seconds !== null ? { start_seconds: p.start_seconds } : {}),
      authority: work.authority as MaterialPart["authority"],
    })),
    author ? `${work.title}, by ${author}` : work.title,
  ).map((p) => ({ ...p, meta: { ...p.meta, library_work: work.id } }));
}

/** Connectors import works; the index reads the works listed for AI use, as they stand. */
export const catalogReader: Reader = async function* (db, source, signal) {
  let after: string | null = null;
  let domain: Map<
    string,
    Awaited<ReturnType<typeof catalogCandidate>> & { passages: () => Promise<PassageInput[]> }
  > | null = null;
  const domainDocuments = async () => {
    if (domain) return domain;
    const out = new Map<
      string,
      Awaited<ReturnType<typeof catalogCandidate>> & { passages: () => Promise<PassageInput[]> }
    >();
    for await (const doc of READERS[source.kind as Kind](db, source, signal))
      out.set(doc.key, { ...(await catalogCandidate(source, doc)), passages: doc.passages });
    domain = out;
    return out;
  };
  for (;;) {
    signal?.throwIfAborted();
    let query = db
      .from("library_works")
      .select("*, library_work_authors(position, role, library_authors(name))")
      .eq("source_id", source.id)
      .eq("status", "published")
      .eq("ai_allowed", true)
      .order("id")
      .limit(100);
    if (after) query = query.gt("id", after);
    const { data, error } = await query;
    if (error) throw new Error(`Library works: ${error.message}`);
    for (const work of data ?? []) {
      const key = work.source_key;
      const { data: resources, error: re } = await db
        .from("library_resources")
        .select("*")
        .eq("work_id", work.id)
        .order("id")
        .limit(100);
      if (re) throw new Error(re.message);
      const author = creditLine(work.library_work_authors);
      yield {
        key,
        title: work.title,
        url: `/library/work/${work.slug}`,
        meta: {
          ...documentMeta(work, author),
          original_url: resources?.find((r) => r.url)?.url ?? null,
        },
        // The work as it stands: a change to its text or credits is a new fingerprint.
        fingerprint: `${work.id}:${work.revision}`,
        passages: async () => {
          // Quran material is read as it stands in its own tables, so a correction there is what
          // the AI reads next, with no import between.
          if (work.domain_ref) {
            const original = (await domainDocuments()).get(key);
            if (!original) throw new Error("The Quran material this work names is gone.");
            return original.passages();
          }
          return await textPassages(db, work, author);
        },
      };
    }
    if ((data ?? []).length < 100) return;
    after = data?.at(-1)?.id ?? null;
  }
};
