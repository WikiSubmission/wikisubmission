import { ButtonLink, ChevronGlyph, cn, Text, UI_COPY } from "@ws/ui";

/** Where a step at a page's foot goes: its address, the line above its name, and the name. */
export interface FootStep {
  href: string;
  /** Small above the name: "Sura 77", or "Previous" where the name says the place itself. */
  over: string;
  /** "The Messengers", "Appendix 28". */
  name: string;
  /** Read out with the step where the name leaves it out: an appendix's title. */
  label?: string | undefined;
}

/** The line above a name that already says which way the step goes, left out of what is read out. */
const STEP_WORDS = new Set<string>([UI_COPY.previous, UI_COPY.next]);

/**
 * What follows a sura or a document at its foot, as a book's next chapter and the app's reader set
 * it (`SuraSteps`, `DocumentSteps`): a step to the one before at the leading end and the one after
 * at the trailing end, each up to half the row, in the floating glass, the chevron on the side it
 * leads and the line above the name in the third ink. A name that runs long wraps rather than
 * being cut. Draws nothing where there is nowhere to go.
 */
export function FootSteps({
  label,
  previous,
  next,
}: {
  /** Names the row: "Suras". */
  label: string;
  previous?: FootStep | null | undefined;
  next?: FootStep | null | undefined;
}) {
  if (!previous && !next) return null;
  const step = (s: FootStep, back: boolean) => (
    <ButtonLink
      href={s.href}
      variant="glass"
      size="large"
      aria-label={[back ? UI_COPY.previous : UI_COPY.next, s.over, s.name, s.label]
        .filter((part, i) => part && (i !== 1 || !STEP_WORDS.has(part)))
        .join(", ")}
      className={cn(
        "h-auto min-h-hit max-w-full whitespace-normal py-xs",
        back ? "col-start-1 justify-self-start" : "col-start-2 justify-self-end",
      )}
    >
      {back ? <ChevronGlyph direction="back" aria-hidden /> : null}
      <span
        className={cn(
          "flex min-w-0 flex-col",
          back ? "items-start text-left" : "items-end text-right",
        )}
      >
        <Text as="span" font="caption" color="tertiary">
          {s.over}
        </Text>
        <Text as="span" font="label-sm">
          {s.name}
        </Text>
      </span>
      {back ? null : <ChevronGlyph aria-hidden />}
    </ButtonLink>
  );
  return (
    <nav aria-label={label} className="grid w-full grid-cols-2 items-center gap-sm pt-lg">
      {previous ? step(previous, true) : null}
      {next ? step(next, false) : null}
    </nav>
  );
}
