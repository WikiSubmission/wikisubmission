// The Presented chapter of the brand page.
import { FOOTNOTE_MARK } from "@ws/quran";
import { Verse } from "@ws/reader";
import { Footnotes, PullQuote, Section, VStack } from "@ws/ui";
import { BookDemo, WordsDemo } from "../demos";
import { ARABIC, Chapter, SAMPLE, Specimen, Specimens } from "./parts";

export function PresentedChapter() {
  return (
    <Section id="presented" treatment="band" aria-labelledby="presented-title">
      <Chapter
        id="presented"
        note="Scripture is the object. The verse, the book, the words, and the one reserved italic."
      />
      <VStack spacing="xl">
        <Specimens>
          <Specimen
            name="Verse"
            usage='<Verse verseKey number arabic text footnotes live>  <Verse surface="card" href words>'
            note="The signature object: the number in the margin, the Arabic beneath, the footnotes in italic. Live is one accent hairline on the start edge plus the wash."
          >
            <VStack spacing="md">
              <Verse
                verseKey="1:4"
                number={4}
                arabic="مَٰلِكِ يَوْمِ ٱلدِّينِ"
                text="Master of the Day of Judgment."
                footnoteMark={FOOTNOTE_MARK}
              />
              <Verse
                verseKey="1:2"
                number={2}
                arabic="ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ"
                text="Praise be to GOD, Lord of the universe."
                footnoteMark={FOOTNOTE_MARK}
                live
              />
              <Verse
                verseKey="1:1"
                number={1}
                arabic={ARABIC}
                text={`${SAMPLE}${FOOTNOTE_MARK}`}
                footnoteMark={FOOTNOTE_MARK}
                footnotes={[
                  { id: 1, text: "The Basmalah consists of 19 Arabic letters. See Appendix 1." },
                ]}
              />
            </VStack>
          </Specimen>
          <VStack spacing="xl">
            <Specimen
              name="WordRow in a Verse card"
              usage="<WordRow words selected onChoose glance>"
              note="Right to left, one tab stop, the arrows follow the script. A glance on hover or focus, in a Popover on the top layer. The word studied takes the wash."
            >
              <WordsDemo />
            </Specimen>
            <Specimen
              name="PullQuote and Footnotes"
              usage='<PullQuote cite="74:30" href>  <Footnotes items>'
              note="The quoted verse set apart, bracketed by hairlines. The notes a page's marks point to, gathered at its foot."
            >
              <VStack spacing="md">
                <PullQuote cite="74:30">Over it is nineteen.</PullQuote>
                <Footnotes
                  items={["Quran 74:30.", "See Appendix 1, the miracle of the Quran."]}
                  group="gallery"
                />
              </VStack>
            </Specimen>
          </VStack>
        </Specimens>
        <Specimen
          name="BookFlow"
          usage="<BookFlow blocks footnoteMark label>"
          note="A sura as printed prose: the verses run on as paragraphs, a drop initial where the opening can hold it, a verse's notes beneath its paragraph under a short rule."
        >
          <BookDemo />
        </Specimen>
      </VStack>
    </Section>
  );
}
