import { site } from "@ws/site";
import {
  ArrowGlyph,
  ArrowOutGlyph,
  ButtonLink,
  Feature,
  Lede,
  Section,
  Text,
  VStack,
} from "@ws/ui";
import { Beliefs } from "../components/beliefs";
import { PairDevices, SuiteDevices } from "../components/devices";
import { ScripturePassages } from "../components/scripture-passages";
import { AppButtons } from "../components/store-badges";
import { tenets } from "../content/beliefs";
import { READ_BOOK } from "../content/quran";
import { aiConfigured } from "../lib/ai";
import { JsonLd } from "../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../lib/meta/page-meta";
import { indexHref, plainState } from "../lib/reader/href";
import { studioCovers } from "../lib/studio/catalog";
import { CommunitiesGlobe } from "./_landing/communities-globe";
import {
  BookSection,
  LibrarySection,
  MusicSection,
  StudioSection,
  TopicsSection,
} from "./_landing/home-sections";

const meta: PageMeta = {
  kind: "site",
  title: `${site.name}: ${site.tagline}`,
  absoluteTitle: true,
  description: site.summary,
  path: "/",
};

export const metadata = pageMeta(meta);

// Drawn ahead and kept five minutes, then drawn anew, its music, Library and random subjects
// with it. Drawn for every visit, the page was over a megabyte of work each time, for each
// visitor and each crawler, and a tap on a link to it waited on that work with nothing to show.
export const revalidate = 300;

/** Home adds Studio and Topics between Communities and the Library on the web. */
const SECTIONS = [
  "book",
  "communities",
  "studio",
  "topics",
  "library",
  "music",
  "beliefs",
  "passages",
  "app",
] as const;

export default async function Landing() {
  const studio = (await studioCovers(null, 5).catch(() => [])).flatMap(
    (file) => file.poster ?? file.src ?? [],
  );
  const sections = SECTIONS.filter((section) => section !== "studio" || studio.length);
  /** A section's ground: the band and the page in turn, the band first under the opening. */
  const turn = (section: (typeof SECTIONS)[number]) =>
    sections.indexOf(section) % 2 === 0 ? "band" : "page";
  return (
    <main id="content" className="landing flex-1">
      <JsonLd page={meta} />
      <Section padding="lg" backdrop="meridians">
        {/* Centered copy, then the devices beneath it across the column: they are the picture, so
            they get the room a picture needs rather than a slot beside the text. Both platforms follow them. */}
        <VStack spacing="xl" alignment="center">
          <VStack spacing="md" alignment="center" width="narrow" className="text-center">
            <Text as="h1" font="display">
              Scripture, prayer, and reflection.
            </Text>
            <Lede className="text-balance">
              We make the message of God freely accessible and examinable. All open-source.
            </Lede>
            <div className="flex flex-wrap justify-center gap-sm pt-xs">
              <ButtonLink variant="primary" href={indexHref(plainState)} size="large">
                {READ_BOOK}
              </ButtonLink>
              <ButtonLink href="#beliefs-title" variant="glass" size="large">
                Our belief
                <ArrowGlyph />
              </ButtonLink>
            </div>
          </VStack>
          {/* The way to the app the devices show, close under them. */}
          <VStack spacing="lg" alignment="center" className="w-full">
            <SuiteDevices lead />
            <AppButtons className="justify-center" />
          </VStack>
        </VStack>
      </Section>

      {/* The book: its suras, or its introduction and appendices, chosen with chips; then
          SubmissionAI folded in, as the app's Explore closes the book's section on it. */}
      <BookSection treatment={turn("book")} ask={aiConfigured} />

      <Section
        padding="md"
        aria-labelledby="communities-title"
        treatment={turn("communities")}
        backdrop="town"
        place="section-head"
        reveal
      >
        <CommunitiesGlobe />
      </Section>

      {studio.length ? <StudioSection treatment={turn("studio")} pictures={studio} /> : null}

      <TopicsSection treatment={turn("topics")} />

      <LibrarySection treatment={turn("library")} />

      <MusicSection treatment={turn("music")} />

      <Section padding="lg" treatment={turn("beliefs")} reveal aria-labelledby="beliefs-title">
        <Beliefs tenets={tenets} />
      </Section>

      {/* The scriptures' own words, a section of its own, then the app. */}
      <Section padding="lg" treatment={turn("passages")} reveal aria-labelledby="passages-title">
        <ScripturePassages />
      </Section>

      <Section padding="lg" treatment={turn("app")} reveal aria-labelledby="app-title">
        <Feature figure={<PairDevices />} picture="trailing">
          <VStack spacing="md" className="items-center text-center md:items-start md:text-left">
            <Text as="h2" id="app-title" font="hero" className="scroll-mt-hit-lg">
              WikiSubmission on the go
            </Text>
            <Lede>{site.appAvailability}</Lede>
            <AppButtons className="justify-center pt-xs md:justify-start" />
            {/* The Discord bot and the rest stand on the Apps page. */}
            <ButtonLink variant="glass" href={site.apps}>
              Apps
              <ArrowOutGlyph aria-hidden />
            </ButtonLink>
          </VStack>
        </Feature>
      </Section>
    </main>
  );
}
