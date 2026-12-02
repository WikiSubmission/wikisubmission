// The Layout chapter of the brand page.
import {
  Article,
  ArticleSection,
  BACKDROP_HOST,
  Backdrop,
  type BackdropKind,
  Contents,
  cn,
  Feature,
  Grid,
  PageHeader,
  Section,
  Text,
  VStack,
} from "@ws/ui";
import { Figure } from "../../../components/figures";
import { Chapter, Specimen, Specimens } from "./parts";

export function LayoutChapter() {
  return (
    <Section id="layout" treatment="band" aria-labelledby="layout-title">
      <Chapter
        id="layout"
        note="One page frame, one alignment authority, and sections that separate by alternating the page and the band. Nothing else separates them."
      />
      <VStack spacing="xl">
        <Specimens>
          <Specimen
            name="Section"
            usage='<Section>  <Section treatment="band" padding="lg" reveal>'
            note="Two treatments only. The band is flat: no hairline, no sheen, no highlight."
          >
            <Grid cols={2} base={2} spacing="sm">
              <Text
                as="div"
                font="caption"
                className="flex h-hit items-center justify-center rounded-card border border-dashed border-hairline-2"
              >
                page
              </Text>
              <Text
                as="div"
                font="caption"
                className="panel-surface flex h-hit items-center justify-center rounded-card"
              >
                band
              </Text>
            </Grid>
          </Specimen>
          <Specimen
            name="PageHeader"
            usage='<PageHeader title lede aside>  <PageHeader size="small" alignment="center">'
            note="The page's opening on the band: the title, its aside beside it, then the lede. Small names a place the reader is already inside."
          >
            <VStack spacing="lg">
              <PageHeader
                title="Communities"
                lede="Where Submitters gather, in person and online."
              />
              <PageHeader size="small" title="Sura 2" lede="The Heifer" />
            </VStack>
          </Specimen>
        </Specimens>
        <Specimen
          name="Backdrop"
          usage='<Section backdrop="meridians" fade>  <Backdrop kind="lattice" place="scene">'
          note="Hairlines on the page ground behind an opening section, once per page. Meridians, lattice, or dots."
        >
          <Grid cols={3} spacing="sm">
            {(["meridians", "lattice", "dots"] as const satisfies readonly BackdropKind[]).map(
              (kind) => (
                <div
                  key={kind}
                  className={cn(
                    BACKDROP_HOST,
                    "flex h-figure-card items-end rounded-card border border-hairline-1 p-md",
                  )}
                >
                  <Backdrop kind={kind} place="scene" />
                  <Text as="span" font="caption">
                    {kind}
                  </Text>
                </div>
              ),
            )}
          </Grid>
        </Specimen>
        <Specimen
          name="Article and Contents"
          usage="<Article aside={<Contents items selected>}><ArticleSection id title>"
          note="A document on the page: sections two thirds wide, the aside a third, keeping its place beneath the bar. The aside comes first on a phone."
        >
          <Article
            aside={
              <VStack spacing="md">
                <Contents
                  items={[
                    { id: "gallery-reading", title: "Reading" },
                    { id: "gallery-accounts", title: "Accounts" },
                  ]}
                />
                <Text font="caption">Last changed September 27, 2026.</Text>
              </VStack>
            }
          >
            <ArticleSection id="gallery-reading" title="Reading">
              <Text>Reading, searching and studying need no account and leave no profile.</Text>
            </ArticleSection>
            <ArticleSection id="gallery-accounts" title="Accounts">
              <Text>
                Accounts are for the people who run the site. Ask us to remove an account and we
                will.
              </Text>
            </ArticleSection>
          </Article>
        </Specimen>
        <Specimen
          name="Feature"
          usage='<Feature figure picture="trailing">'
          note="A thing shown beside what it is: the picture in one half, the words in the other, the picture first on a phone. Pictures alternate sides down a page."
        >
          <Feature figure={<Figure name="community-table" />} picture="trailing">
            <Text as="h4" font="title">
              Open source, and no account required.
            </Text>
            <Text>
              Every app, tool, and dataset is public. Reading and searching need no account.
            </Text>
          </Feature>
        </Specimen>
      </VStack>
    </Section>
  );
}
