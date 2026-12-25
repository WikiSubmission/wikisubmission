import { CheckGlyph, HStack, MailGlyph, Pill } from "@ws/ui";
import { languageLabel, languageMark } from "../../lib/quran/recitations";
import { saysLanguage, type TermNature, termMarks } from "../../lib/studio";
import { CreditPill } from "./credit-pill";
import { TermsMark } from "./terms-mark";

/**
 * How each fact is drawn, by what it is: a permission takes the success ink, and that and what is asked in return are glass, since each
 * answers a press.
 */
const TERMS: Record<Exclude<TermNature, "credit">, { words: string; Glyph: typeof CheckGlyph }> = {
  free: { words: "Free to use", Glyph: CheckGlyph },
  ask: { words: "Ask before using", Glyph: MailGlyph },
};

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
 * What is said of a file or a collection at a glance, under its title: its language and its terms,
 * which open guidance on acting on them, or, where credit is asked for, copy it. Nothing where there is nothing to say.
 */
export function StudioMarks({
  language = "",
  of,
  credit,
}: {
  language?: string;
  /** Whose terms, or null where they are not one and the same. */
  of: { terms: string; rights?: string } | null;
  /** The line to give where credit is asked for. */
  credit: string;
}) {
  const terms = of ? (termMarks(of) ?? []) : [];
  if (!language && !terms.length) return null;
  return (
    <HStack spacing="xs" wrap>
      <LanguagePill language={language} full />
      {terms.map((nature) => {
        if (nature === "credit") return <CreditPill key={nature} words={credit} />;
        const { words, Glyph } = TERMS[nature];
        return (
          <TermsMark
            key={nature}
            terms={of?.terms || words}
            credit={credit}
            positive={nature === "free"}
          >
            <Glyph aria-hidden className="size-icon-sm" />
            {words}
          </TermsMark>
        );
      })}
    </HStack>
  );
}
