import { CheckGlyph, HStack, MailGlyph, Pill, SparkleGlyph } from "@ws/ui";
import { languageLabel, languageMark } from "../../lib/quran/recitations";
import { type TermNature, termMarks } from "../../lib/studio";
import { CreditPill } from "./credit-pill";
import { TermsMark } from "./terms-mark";

/**
 * How each fact is drawn, by what it is: how a thing was made is a quiet pill, which does nothing;
 * a permission takes the success ink, and that and what is asked in return are glass, since each
 * answers a press.
 */
const TERMS: Record<Exclude<TermNature, "credit">, { words: string; Glyph: typeof CheckGlyph }> = {
  free: { words: "Free to use", Glyph: CheckGlyph },
  ask: { words: "Ask before using", Glyph: MailGlyph },
};

const USES_AI = "Uses AI";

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
 * That AI had a part in it, never how large a part: two letters beside a name, or in full under a
 * page's title.
 */
export const AiMark = ({ full = false }: { full?: boolean }) => (
  <Pill size={full ? "regular" : "small"}>
    <SparkleGlyph aria-hidden className="size-icon-sm" />
    {full ? (
      USES_AI
    ) : (
      <>
        <span aria-hidden>AI</span>
        <span className="sr-only">{USES_AI}</span>
      </>
    )}
  </Pill>
);

/**
 * What is said of a file or a collection at a glance, under its title: its language, that it uses AI, and its terms,
 * which open guidance on acting on them, or, where credit is asked for, copy it. Nothing where there is nothing to say.
 */
export function StudioMarks({
  language = "",
  ai = false,
  of,
  credit,
}: {
  language?: string;
  /** Its keeper turned the label on. Never read from how a file was made. */
  ai?: boolean;
  /** Whose terms, or null where they are not one and the same. */
  of: { terms: string; rights?: string } | null;
  /** The line to give where credit is asked for. */
  credit: string;
}) {
  const terms = of ? (termMarks(of) ?? []) : [];
  if (!language && !ai && !terms.length) return null;
  return (
    <HStack spacing="xs" wrap>
      <LanguagePill language={language} full />
      {ai ? <AiMark full /> : null}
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
