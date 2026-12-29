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
  Geometry,
  Grid,
  PageHeader,
  Text,
  VStack,
} from "@ws/ui";
import { Chapter, Specimen } from "./parts";

export function LayoutChapter() {
  return (
    <Chapter
      id="layout"
      lede="One page frame, one alignment authority, and sections that alternate the page and the band."
    >
      <VStack spacing="xl">
        <Specimen name="Section">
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
        <Specimen name="PageHeader">
          <VStack spacing="lg">
            <PageHeader title="Communities" lede="Where Submitters gather, in person and online." />
            <PageHeader size="small" title="Sura 2" lede="The Heifer" />
          </VStack>
        </Specimen>
        <Specimen name="Backdrop">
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
        <Specimen name="Article and Contents">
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
        <Specimen name="Feature">
          <Feature
            figure={
              <span className="relative isolate aspect-tile w-full overflow-hidden rounded-card">
                <Geometry seed="feature" tone="indigo" intensity="fill" />
              </span>
            }
            picture="trailing"
          >
            <Text as="h4" font="title">
              Open source, and no account required.
            </Text>
            <Text>
              Every app, tool, and dataset is public. Reading and searching need no account.
            </Text>
          </Feature>
        </Specimen>
      </VStack>
    </Chapter>
  );
}
