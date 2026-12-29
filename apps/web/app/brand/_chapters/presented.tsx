// The Presented chapter of the brand page.
import { FOOTNOTE_MARK } from "@ws/quran";
import { Verse } from "@ws/reader";
import { Footnotes, PullQuote, VStack } from "@ws/ui";
import { BookDemo, WordsDemo } from "../demos";
import { ARABIC, Chapter, SAMPLE, Specimen, Specimens } from "./parts";

export function PresentedChapter() {
  return (
    <Chapter
      id="presented"
      lede="Scripture is the object. The verse, the book, the words, and the one reserved italic."
    >
      <VStack spacing="xl">
        <Specimens>
          <Specimen name="Verse">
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
            <Specimen name="WordRow in a Verse card">
              <WordsDemo />
            </Specimen>
            <Specimen name="PullQuote and Footnotes">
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
        <Specimen name="BookFlow">
          <BookDemo />
        </Specimen>
      </VStack>
    </Chapter>
  );
}
