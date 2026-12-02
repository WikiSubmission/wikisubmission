// The introduction and the appendices as a source, read from their stored blocks.

import { everyRow } from "../../../_shared/db.ts";
import { type Piece, windows } from "../text.ts";
import {
  blockStarts,
  blockText,
  type MaterialPart,
  type Reader,
  type StoredBlock,
} from "./common.ts";

/**
 * The introduction and the 38 appendices, read from their stored text (quran_documents and
 * quran_document_blocks). A passage says the book page it starts on; the heading it falls
 * under is told to the embedding model. The document's `number` (0 for the introduction) is what
 * a citation links by.
 */
export const appendices: Reader = async function* (db) {
  const { data: docs, error } = await db
    .from("quran_documents")
    .select("key,appendix_number,title")
    .order("position");
  if (error) throw new Error(`quran_documents: ${error.message}`);
  const blocksOf = async (key: string) =>
    (await everyRow(
      (from, to) =>
        db
          .from("quran_document_blocks")
          .select("position,kind,page,content")
          .eq("document", key)
          .order("position")
          .range(from, to),
      `blocks of ${key}`,
    )) as unknown as StoredBlock[];
  for (const d of docs ?? []) {
    const number = (d.appendix_number as number | null) ?? 0;
    const title = number === 0 ? "Introduction" : `Appendix ${number}, ${d.title}`;
    yield {
      key: d.key as string,
      title,
      url: number === 0 ? "/quran/introduction" : `/quran/appendices/${number}`,
      meta: { number },
      material: async () => {
        const out: MaterialPart[] = [];
        for (const b of await blocksOf(d.key)) {
          const body = blockText({ kind: b.kind, ...b.content });
          if (body.trim())
            out.push({
              body,
              location_kind: "block",
              block: b.position,
              page: b.page,
              authority: "primary",
            });
        }
        return out;
      },
      passages: async () => {
        const blocks = await blocksOf(d.key);
        // A piece's `at` is its own index, so a window's first piece gives its page label
        // ("xiii", "375"), the heading it falls under, which may not be its page's first, and the
        // block it starts on, where a link to the passage lands.
        let heading = "";
        const pieces: Array<Piece & { page: string; under: string; block: number }> = [];
        for (const b of blocks) {
          const text = blockText({ kind: b.kind, ...b.content });
          if (!text.trim()) continue;
          if (b.kind === "heading") heading = text;
          pieces.push({ text, at: pieces.length, page: b.page, under: heading, block: b.position });
        }
        return windows(pieces).map((w) => {
          const first = w.at !== undefined ? pieces[w.at] : undefined;
          const page = first?.page;
          const under = first?.under ?? "";
          return {
            body: w.text,
            locator: page ? `Page ${page}` : "",
            meta: {
              ...(page ? { page } : {}),
              ...(first?.block !== undefined ? { block: first.block } : {}),
              // Where each block starts in the passage, in characters, so a link to a place
              // inside it lands on the block that holds that place rather than on its first.
              blocks: blockStarts(w.parts ?? [], pieces),
            },
            context: [title, under].filter(Boolean).join(". "),
          };
        });
      },
    };
  }
};
