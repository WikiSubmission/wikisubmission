import {
  Document,
  DocumentBlock,
  DocumentHeading,
  DocumentItem,
  DocumentList,
  DocumentParagraph,
} from "@ws/reader";
import { site } from "@ws/site";
import {
  Article as ArticleLayout,
  List,
  Page,
  PageHeader,
  Row,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import { DocumentContents } from "../../components/document-contents";
import { historyHref } from "../../components/document-page";
import { DocumentSignatures } from "../../components/document-signatures";
import { BYLAWS, type BylawArticle, type BylawSection } from "../../content/bylaws";
import { SIGNATURES_ANCHOR, signedDocument } from "../../content/signed-documents";
import { longDay } from "../../lib/format";
import { legalTrail } from "../../lib/legal";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";

const path = site.bylaws;
const meta: PageMeta = {
  kind: "page",
  title: "Bylaws",
  shareTitle: "The bylaws of WikiSubmission",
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

/** The letter a point is cited by: a, b, c. No section has more points than the alphabet. */
const letter = (index: number) => String.fromCharCode(97 + index);

/**
 * A section a reader can take in at a glance: its number and name as a plain subheading, which
 * small caps at the subhead's size made too faint to find a place by, its rule in
 * one paragraph, then its points lettered, so the heads and rules alone give the document's
 * shape and a point is cited by its letter.
 */
function Section({ number, title, rule, points }: BylawSection) {
  return (
    <>
      <DocumentBlock id={`section-${number}`} className="scroll-mt-bars" shape="subheading">
        <DocumentHeading level="subheading" as="h3" plain>
          {number} {title}
        </DocumentHeading>
      </DocumentBlock>
      <DocumentBlock shape="paragraph">
        <DocumentParagraph>{rule}</DocumentParagraph>
      </DocumentBlock>
      <DocumentBlock shape="list">
        <DocumentList>
          {points.map((point, index) => (
            <DocumentItem key={point} marker={letter(index)} font="reading">
              {point}
            </DocumentItem>
          ))}
        </DocumentList>
      </DocumentBlock>
    </>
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
 * number and name a subheading over its rule and lettered points, and the recital opening on a drop initial. The page
 * opens as the other documents do, full width, with the articles as contents beside the text
 * following the reader; on a phone, which has no rail, a contents follows the founding principles; the directors' signatures, each pending until that
 * director signs the text on the dashboard close the document; its date stands in the rail.
 */
export default function BylawsPage() {
  const initial = BYLAWS.recital.charAt(0);
  const [principles, ...operatingArticles] = BYLAWS.articles;
  return (
    <Page header={<PageHeader title="Bylaws" lede={BYLAWS.description} />} backdrop="meridians">
      <JsonLd page={meta} />
      <ArticleLayout
        asideOnPhone={false}
        // Beneath the navbar and the section bar, so the rail stays clear of both as it follows.
        className="under-bars"
        aside={
          <VStack spacing="md">
            <DocumentContents
              items={[
                ...BYLAWS.articles.map((article) => ({
                  id: anchor(article),
                  title: `${roman(article.number)}. ${article.title}`,
                })),
                // The directors' signatures close the document, so the rail ends on them.
                { id: SIGNATURES_ANCHOR, title: signedDocument("bylaws").heading },
              ]}
            />
            <Text font="caption">
              Updated{" "}
              {history ? (
                <TextLink font="caption" href={history} target="_blank" rel="noreferrer">
                  {longDay(BYLAWS.updated)}
                </TextLink>
              ) : (
                longDay(BYLAWS.updated)
              )}
            </Text>
          </VStack>
        }
      >
        <Document className="pb-lg" dir="ltr">
          <DocumentBlock shape="paragraph">
            <DocumentParagraph opens initial={initial}>
              {BYLAWS.recital.slice(1)}
            </DocumentParagraph>
          </DocumentBlock>

          {principles && <Article article={principles} />}

          {/* A phone has no rail, so the contents stand in the text there. */}
          <DocumentBlock className="md:hidden" shape="heading">
            <DocumentHeading level="subheading">Contents</DocumentHeading>
          </DocumentBlock>
          <DocumentBlock className="md:hidden" shape="list">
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

          <DocumentSignatures document="bylaws" />
        </Document>
      </ArticleLayout>
    </Page>
  );
}
