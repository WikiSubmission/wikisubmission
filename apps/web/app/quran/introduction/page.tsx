import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "../../../lib/meta/json-ld";
import { pageMeta } from "../../../lib/meta/page-meta";
import { introductionMeta } from "../../../lib/meta/scripture";
import { getAppendices, getDocument, getFigureOverview } from "../../../lib/quran";
import { appendixHref, DOCUMENTS, readerStateFrom } from "../../../lib/reader/href";
import { quranQuery, type RawQuery } from "../../../lib/reader/params";
import { DocumentMenu } from "../_document/document-menu";
import { DocumentView, documentStops } from "../_document/document-view";
import { QuranFrame } from "../_shell/frame";

export async function generateMetadata(): Promise<Metadata> {
  const meta = await introductionMeta();
  return meta ? pageMeta(meta) : {};
}

/** The introduction to the translation, read in the reader. It leads into Appendix 1. */
export default async function IntroductionPage({
  searchParams,
}: {
  searchParams: Promise<RawQuery>;
}) {
  const query = quranQuery(await searchParams);
  const state = readerStateFrom(query, { kind: "introduction" });
  const [appendices, document, meta, account] = await Promise.all([
    getAppendices(),
    getDocument("introduction"),
    introductionMeta(),
    getFigureOverview("document", "introduction"),
  ]);
  if (!document) notFound();
  const first = appendices[0];

  return (
    <QuranFrame
      state={state}
      place={{ kind: "document", title: DOCUMENTS.introduction, caption: DOCUMENTS.book }}
    >
      {meta ? <JsonLd page={meta} /> : null}
      {/* The overview and the PDF sit in the sheet's menu, as a sura's do. */}
      <DocumentMenu
        account={account}
        question="What does Dr. Khalifa's introduction to his translation set out?"
        scope="everything"
        pdf={document.pdf}
      />
      <DocumentView
        title="Introduction"
        blocks={document.blocks}
        focus={query.block}
        stops={documentStops(state, appendices, "introduction")}
        next={
          first
            ? { href: appendixHref(state, first.number), label: `Appendix ${first.number}` }
            : undefined
        }
      />
    </QuranFrame>
  );
}
