"use client";

import { Section, Text } from "@ws/ui";
import { usePathname } from "next/navigation";
import { BOOK_SHORT } from "../../../content/quran";
import { BASE } from "../../../lib/reader/href";

/**
 * The front page's opening: the work's name at the leading edge, the flourish past the trailing edge,
 * as every title band. The page's heading on the front page alone: under a sura, a document or a
 * topic the sheet over it names the page, and two headings had told a search engine two names.
 */
export function QuranHero() {
  const front = usePathname() === BASE;
  return (
    <Section padding="sm" backdrop="flourish" place="band" fade>
      <Text as={front ? "h1" : "p"} font="hero">
        Quran{" "}
        <Text as="span" font="hero" color="secondary">
          {BOOK_SHORT}
        </Text>
      </Text>
    </Section>
  );
}
