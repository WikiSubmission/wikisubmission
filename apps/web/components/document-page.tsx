import { slug } from "@ws/db/contract";
import { site } from "@ws/site";
import {
  Article,
  ArticleSection,
  Fact,
  Facts,
  Footnotes,
  Page,
  PageHeader,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import type { ReactNode } from "react";
import type { Document } from "../content/document";
import { longDay } from "../lib/format";
import { JsonLd } from "../lib/meta/json-ld";
import type { PageMeta, Trail } from "../lib/meta/page-meta";
import { DocumentContents } from "./document-contents";
import { DocumentText, external } from "./document-text";

/** A document's metadata, from the document itself. */
export const documentMeta = (document: Document, path: string, breadcrumbs?: Trail): PageMeta => ({
  kind: "page",
  title: document.title,
  description: document.description,
  path,
  modified: document.updated,
  ...(breadcrumbs ? { breadcrumbs } : {}),
});

/** Every change to the text, in the open: the file's history in the repository, while it is public. */
export const historyHref = (document: Pick<Document, "file">) =>
  site.repositoryPublic ? `${site.repository}/commits/main/${document.file}` : null;

/**
 * A document: its title on the band with one paragraph in plain words beneath it, then its sections, then the footnotes
 * its marks point to, with the contents beside them following the reader, and beneath the
 * contents the date it changed, which links to the text's history while the repository is public.
 */
export function DocumentPage({
  document,
  path,
  breadcrumbs,
  underBar = false,
  append,
  headings,
  footnotes = [],
  foot,
  footEntry,
}: {
  document: Document;
  path: string;
  breadcrumbs?: Trail;
  /** The page sits beneath a section bar as well as the navbar, so anchors clear both. */
  underBar?: boolean;
  /** Live content a section ends with (a list fetched at request time), by the section's id. */
  append?: Partial<Record<string, ReactNode>>;
  /** A section's heading drawn in place of its title's words (a way to its whole set), by its id. */
  headings?: Partial<Record<string, ReactNode>>;
  /** The notes the text's marks point to, gathered at the foot of the column. */
  footnotes?: ReactNode[];
  /** What closes the column after the notes: a signed document's signatures. */
  foot?: ReactNode;
  /** The foot's own line in the contents, after the sections: its anchor and its heading. */
  footEntry?: { id: string; title: string };
}) {
  const history = historyHref(document);
  const sections = document.sections.map((section) => ({
    ...section,
    id: section.id ?? slug(section.title),
  }));
  // A slot is keyed by its section's anchor. One that names no section, a section retitled
  // without an id, would drop its live list without a word, so it fails here instead.
  for (const key of [...Object.keys(append ?? {}), ...Object.keys(headings ?? {})])
    if (!sections.some((section) => section.id === key))
      throw new Error(`${path} appends to "${key}", which no section of ${document.title} is`);
  return (
    <Page
      header={<PageHeader title={document.title} lede={document.summary} />}
      backdrop="meridians"
    >
      <JsonLd page={documentMeta(document, path, breadcrumbs)} />
      <Article
        asideOnPhone={false}
        className={underBar ? "under-bars" : undefined}
        aside={
          <VStack spacing="md">
            <DocumentContents items={footEntry ? [...sections, footEntry] : sections} />
            <Text font="caption">
              Updated{" "}
              {history ? (
                <TextLink font="caption" href={history} {...external("http")}>
                  {longDay(document.updated)}
                </TextLink>
              ) : (
                longDay(document.updated)
              )}
            </Text>
          </VStack>
        }
      >
        <VStack spacing="lg" width="reading">
          {sections.map((section) => (
            <ArticleSection
              key={section.id}
              id={section.id}
              title={headings?.[section.id] ?? section.title}
              className={underBar ? "scroll-mt-bars gap-md" : "gap-md"}
            >
              {section.facts?.length ? (
                <Facts label={section.title}>
                  {section.facts.map((fact) => (
                    <Fact
                      key={fact.name}
                      name={fact.name}
                      {...(fact.href ? { href: fact.href, ...external(fact.href) } : {})}
                    >
                      {fact.value}
                    </Fact>
                  ))}
                </Facts>
              ) : null}
              {section.paragraphs.map((paragraph) => (
                <Text key={paragraph}>
                  <DocumentText text={paragraph} />
                </Text>
              ))}
              {append?.[section.id] ?? null}
            </ArticleSection>
          ))}
          <Footnotes items={footnotes} />
          {foot ?? null}
        </VStack>
      </Article>
    </Page>
  );
}
