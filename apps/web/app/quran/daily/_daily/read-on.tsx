import { CoverLink, Shelf, Text, VStack } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import { CoverImage } from "../../../../components/cover-image";
import { DAILY } from "../../../../content/daily";
import { keyOf, passageLabel, type ReadOn } from "../../../../lib/daily";
import { plainState, suraHref, verseHref } from "../../../../lib/reader/href";

/**
 * The Learn sheet's Read on row: the day's own passage, then the readings the study sends a reader
 * on to, each a sura's poster as the Quran's shelf of suras draws it, its name, its range and a
 * line on why, opening its sura in the reader at the range's first verse. The sheet closes on the
 * way, as for any link in it.
 */
export function ReadOnRow({ cards, names }: { cards: ReadOn[]; names: readonly string[] }) {
  if (!cards.length) return null;
  return (
    // Read in context (`data-in-context`), as the reader's passages are: a card raises its sura's
    // sheet at the range's first verse, the whole sura to read on in, not the verse alone.
    <VStack
      as="section"
      spacing="sm"
      aria-labelledby="study-read-on"
      className="study-read-on"
      data-in-context
    >
      <Text as="h3" id="study-read-on" font="label" weight="semibold" color="primary">
        {DAILY.readOn}
      </Text>
      <Shelf label={DAILY.readOn} size="extraLarge">
        {cards.map((c) => {
          const at = keyOf(c.from);
          const picture = cover("sura", c.chapter);
          return (
            <CoverLink
              key={`${c.chapter}-${c.from ?? "sura"}`}
              href={
                at ? verseHref(plainState, at.chapter, at.verse) : suraHref(plainState, c.chapter)
              }
              title={names[c.chapter - 1] ?? DAILY.sura(c.chapter, null)}
              subtitle={passageLabel(c.from, c.to) ?? DAILY.sura(c.chapter, null)}
              seed={`sura-${c.chapter}`}
              aspect="chapter"
              picture={
                picture ? (
                  <CoverImage
                    src={picture}
                    sizes="(min-width: 768px) 340px, 83vw" // tokens-allow: a responsive image hint for the browser, not a visual value
                  />
                ) : undefined
              }
              foot={
                <Text as="span" font="subhead" className="line-clamp-3">
                  {c.why ?? (c.from ? DAILY.ownPassage : DAILY.ownSura)}
                </Text>
              }
            />
          );
        })}
      </Shelf>
    </VStack>
  );
}
