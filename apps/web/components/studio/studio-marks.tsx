import { HStack, Pill } from "@ws/ui";
import { languageLabel, languageMark } from "../../lib/quran/recitations";
import { saysLanguage, termNature, termsOf } from "../../lib/studio";
import { TermsMark } from "./terms-mark";

/** The language to mark beside a title, or nothing where the title says it. */
export const unsaidLanguage = (title: string, language: string) =>
  language && !saysLanguage(title, languageLabel(language)) ? language : "";

/** The language a collection is in, in its two letters, as a reciter's stand beside their name. */
export const LanguagePill = ({ language, full = false }: { language: string; full?: boolean }) =>
  language ? (
    <Pill tone="outline" size={full ? "regular" : "small"}>
      {full ? (
        languageLabel(language)
      ) : (
        <>
          <span aria-hidden>{languageMark(language)}</span>
          <span className="sr-only">{languageLabel(language)}</span>
        </>
      )}
    </Pill>
  ) : null;

/**
 * What is said of a file or a collection at a glance, under its title: its language and its terms
 * (`TermsMark`). Nothing where there is nothing to say.
 */
export function StudioMarks({
  language = "",
  of = null,
  credit = "",
}: {
  language?: string;
  /** Whose terms, or null where they are not one and the same, or are said elsewhere on the page. */
  of?: { terms: string; rights?: string } | null;
  /** The line to give where credit is asked for. */
  credit?: string;
}) {
  const terms = of ? termsOf(of) : "";
  // Terms of its own are read in full elsewhere; a mark is for those everyone knows.
  const marked = terms && termNature(terms);
  if (!language && !marked) return null;
  return (
    <HStack spacing="xs" wrap>
      <LanguagePill language={language} full />
      {marked ? <TermsMark terms={terms} credit={credit} /> : null}
    </HStack>
  );
}
