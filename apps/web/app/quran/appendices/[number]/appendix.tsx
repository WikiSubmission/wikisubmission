import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { pageMeta } from "../../../../lib/meta/page-meta";
import { appendixMeta } from "../../../../lib/meta/scripture";
import { getAppendices, getDocument, getFigureOverview } from "../../../../lib/quran";
import { readerStateFrom } from "../../../../lib/reader/href";
import type { QuranQuery } from "../../../../lib/reader/params";
import { DocumentMenu } from "../../_document/document-menu";
import { DocumentView, documentStops } from "../../_document/document-view";
import { QuranFrame } from "../../_shell/frame";

export async function appendixMetadata(n: number | null): Promise<Metadata> {
  const meta = n ? await appendixMeta(n) : null;
  return meta ? pageMeta(meta) : {};
}

/**
 * An appendix in the reader, at its bare address, its kept forms (`~/[key]`) and its live one
 * (`~live`). Appendix 1 follows the introduction.
 */
export async function Appendix({ n, query }: { n: number; query: QuranQuery }) {
  const [appendices, document, meta, account] = await Promise.all([
    getAppendices(),
    getDocument(`appendix-${n}`),
    appendixMeta(n),
    getFigureOverview("document", `appendix-${n}`),
  ]);
  const appendix = appendices.find((a) => a.number === n);
  if (!appendix || !document) notFound();
  const state = readerStateFrom(query, { kind: "appendix", appendix: n });
  const caption = `Appendix ${n} of ${appendices.length}`;

  return (
    <QuranFrame state={state} place={{ kind: "document", title: appendix.title, caption }}>
      {meta ? <JsonLd page={meta} /> : null}
      {/* Bookmark, the overview and the PDF sit in the sheet's menu, as a sura's do. */}
      <DocumentMenu
        bookmark={{ target: { kind: "appendix", ref: String(n) }, name: `Appendix ${n}` }}
        account={account}
        question={`What does Appendix ${n}, ${appendix.title}, show?`}
        scope="everything"
        pdf={document.pdf}
      />
      <DocumentView
        title={appendix.title}
        blocks={document.blocks}
        focus={query.block}
        stops={documentStops(state, appendices, n)}
      />
    </QuranFrame>
  );
}
