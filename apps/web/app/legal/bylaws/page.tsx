import {
  Document,
  DocumentBlock,
  DocumentCaption,
  DocumentHeading,
  DocumentParagraph,
} from "@ws/reader";
import { List, Page, PageHeader, Row, Text, TextLink, VStack } from "@ws/ui";
import { historyHref } from "../../../components/document-page";
import { BYLAWS, type BylawArticle } from "../../../content/bylaws";
import { DIRECTORS } from "../../../content/transparency";
import { longDay } from "../../../lib/format";
import { legalTrail } from "../../../lib/legal";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";

const path = "/legal/bylaws";
const meta: PageMeta = {
  kind: "page",
  title: "Bylaws",
  description: BYLAWS.description,
  path,
  modified: BYLAWS.updated,
  image: { kind: "page", p: "bylaws" },
  breadcrumbs: legalTrail("Bylaws", path),
};
export const metadata = pageMeta(meta);

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const roman = (n: number) => ROMAN[n - 1] ?? String(n);
const anchor = (article: BylawArticle) => `article-${article.number}`;
const history = historyHref(BYLAWS);

/** Keep the section number on the first paragraph and let longer provisions breathe. */
function Section({ number, title, text }: { number: string; title: string; text: string }) {
  return (
    <DocumentBlock id={`section-${number}`} className="scroll-mt-bars" shape="section">
      {text.split("\n\n").map((paragraph, index) => (
        <DocumentBlock key={paragraph} shape="paragraph">
          <DocumentParagraph runIn={index === 0 ? `${number} ${title}.` : undefined}>
            {paragraph}
          </DocumentParagraph>
        </DocumentBlock>
      ))}
    </DocumentBlock>
  );
}

function Article({ article }: { article: BylawArticle }) {
  return (
    <div>
      <DocumentBlock id={anchor(article)} className="scroll-mt-bars" shape="heading">
        <DocumentHeading level="subheading" as="p">
          Article {roman(article.number)}
        </DocumentHeading>
        <DocumentHeading>{article.title}</DocumentHeading>
      </DocumentBlock>
      {article.sections.map((section) => (
        <Section key={section.number} {...section} />
      ))}
    </div>
  );
}

/**
 * The bylaws set as the introduction and the appendices are: the voice face, justified and
 * hyphenated, heads centered, the article's number in small caps above its name, each section's
 * number and title run into its first line, and the recital opening on a drop initial. A contents
 * of the articles follows the founding principles; the directors' adoption, every one pending, and
 * the draft's date close the document.
 */
export default function BylawsPage() {
  const initial = BYLAWS.recital.charAt(0);
  const [principles, ...operatingArticles] = BYLAWS.articles;
  return (
    <Page width="reading" header={<PageHeader title="Bylaws" />} backdrop="meridians">
      <JsonLd page={meta} />
      <Document className="under-bars pb-lg" dir="ltr">
        <DocumentBlock shape="paragraph">
          <DocumentParagraph opens initial={initial}>
            {BYLAWS.recital.slice(1)}
          </DocumentParagraph>
        </DocumentBlock>

        {principles && <Article article={principles} />}

        <DocumentBlock shape="heading">
          <DocumentHeading level="subheading">Contents</DocumentHeading>
        </DocumentBlock>
        <DocumentBlock shape="list">
          <List as="nav" variant="plain" aria-label="Articles">
            {BYLAWS.articles.map((article) => (
              <Row
                key={article.number}
                href={`#${anchor(article)}`}
                leading={roman(article.number)}
                title={article.title}
                leader
                trailing={`${article.sections[0]?.number} to ${article.sections.at(-1)?.number}`}
              />
            ))}
          </List>
        </DocumentBlock>

        {operatingArticles.map((article) => (
          <Article key={article.number} article={article} />
        ))}

        <section
          id="director-signatures"
          aria-labelledby="director-signatures-title"
          className="mt-lg scroll-mt-bars border-hairline-2 border-t pt-lg"
        >
          <VStack spacing="md">
            <VStack>
              <Text as="h2" id="director-signatures-title" font="heading">
                Adoption of bylaws
              </Text>
              <Text>
                These signatures record the directors' approval to adopt these bylaws as
                WikiSubmission's governing rules. Adoption remains pending until every director has
                approved the same final text and the decision is recorded.
              </Text>
            </VStack>
            <div>
              {DIRECTORS.map((director) => (
                <div
                  key={director.id}
                  className="grid grid-cols-2 items-center gap-md border-hairline-2 border-b py-sm"
                >
                  <Text color="primary">{director.name}</Text>
                  {/* Every director's approval waits on the same final text. */}
                  <div className="flex h-hit-lg items-center justify-end">
                    <Text font="subhead">Pending</Text>
                  </div>
                </div>
              ))}
            </div>
          </VStack>
        </section>

        <DocumentBlock className="mt-md" shape="caption">
          <DocumentCaption color="tertiary">
            Draft of{" "}
            {history ? (
              <TextLink font="subhead" href={history} target="_blank" rel="noreferrer">
                {longDay(BYLAWS.updated)}
              </TextLink>
            ) : (
              longDay(BYLAWS.updated)
            )}
            .
          </DocumentCaption>
        </DocumentBlock>
      </Document>
    </Page>
  );
}
