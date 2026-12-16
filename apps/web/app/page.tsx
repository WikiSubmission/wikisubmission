import { site } from "@ws/site";
import { ArrowGlyph, ArrowOutGlyph, ButtonLink, Feature, Section, Text, VStack } from "@ws/ui";
import { AppButtons } from "../components/app-store-badge";
import { Beliefs } from "../components/beliefs";
import { PairDevices, SuiteDevices } from "../components/devices";
import { ScripturePassages } from "../components/scripture-passages";
import { tenets } from "../content/beliefs";
import { READ_BOOK } from "../content/quran";
import { aiConfigured } from "../lib/ai";
import { JsonLd } from "../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../lib/meta/page-meta";
import { indexHref, plainState } from "../lib/reader/href";
import { CommunitiesGlobe } from "./_landing/communities-globe";
import { BookSection, LibrarySection, MusicSection } from "./_landing/home-sections";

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

/**
 * The sections under the opening, in the order the app's Explore sets its own: the book
 * (SubmissionAI folded into it), the communities and the Library; then what the site alone
 * holds here: music, the belief, the scriptures' words and the app.
 */
const SECTIONS = ["book", "communities", "library", "music", "beliefs", "passages", "app"] as const;

/** A section's ground: the band and the page in turn, the band first under the opening. */
const turn = (section: (typeof SECTIONS)[number]) =>
  SECTIONS.indexOf(section) % 2 === 0 ? "band" : "page";

export default function Landing() {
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
            <Text
              font="heading"
              weight="light"
              color="secondary"
              width="sheet"
              className="text-balance"
            >
              We create faith-based technology and creative works. All open-source, in the cause of
              God.
            </Text>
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
        padding="lg"
        treatment={turn("communities")}
        backdrop="town"
        place="section-head"
        reveal
      >
        <CommunitiesGlobe />
      </Section>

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
            <Text width="status" font="lead">
              {site.appAvailability}
            </Text>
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
