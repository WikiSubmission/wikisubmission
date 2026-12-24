import { CheckGlyph, focusRing, HStack, LinkElement, MailGlyph, Pill, SparkleGlyph } from "@ws/ui";
import type { ComponentProps } from "react";
import { TERMS_HREF, type TermNature, termMarks } from "../../lib/studio";
import { CreditPill } from "./credit-pill";

/**
 * How each fact is drawn, by what it is: how a thing was made is quiet, a permission takes the
 * success ink, and what is asked in return stands outlined beside it.
 */
const TERMS: Record<
  Exclude<TermNature, "credit">,
  { words: string; tone: ComponentProps<typeof Pill>["tone"]; Glyph: typeof CheckGlyph }
> = {
  free: { words: "Free to use", tone: "success", Glyph: CheckGlyph },
  ask: { words: "Ask before using", tone: "outline", Glyph: MailGlyph },
};

/** Made with AI: two letters beside a name, or in full under a page's title. */
export const AiMark = ({ full = false }: { full?: boolean }) => (
  <Pill size={full ? "regular" : "small"}>
    <SparkleGlyph aria-hidden className="size-icon-sm" />
    {full ? (
      "Made with AI"
    ) : (
      <>
        <span aria-hidden>AI</span>
        <span className="sr-only">Made with AI</span>
      </>
    )}
  </Pill>
);

/**
 * What is said of a file or a collection at a glance, under its title: made with AI, and its terms,
 * which lead to the section that explains them, or, where credit is asked for, copy it. Nothing where there is nothing to say.
 */
export function StudioMarks({
  ai,
  of,
  credit,
}: {
  ai: boolean;
  /** Whose terms, or null where they are not one and the same. */
  of: { terms: string; rights?: string } | null;
  /** The line to give where credit is asked for. */
  credit: string;
}) {
  const terms = of ? (termMarks(of) ?? []) : [];
  if (!ai && !terms.length) return null;
  return (
    <HStack spacing="xs" wrap>
      {ai ? <AiMark full /> : null}
      {terms.map((nature) => {
        if (nature === "credit") return <CreditPill key={nature} words={credit} />;
        const { words, tone, Glyph } = TERMS[nature];
        return (
          <LinkElement key={nature} href={TERMS_HREF} className={`rounded-pill ${focusRing}`}>
            <Pill {...(tone ? { tone } : {})}>
              <Glyph aria-hidden className="size-icon-sm" />
              {words}
            </Pill>
          </LinkElement>
        );
      })}
    </HStack>
  );
}
