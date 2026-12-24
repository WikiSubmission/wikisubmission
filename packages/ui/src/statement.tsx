import type { ReactNode } from "react";
import { cn, focusRing } from "./cn.ts";
import { ChevronGlyph, EditGlyph } from "./icons.tsx";

/** A word of a statement that can be changed: pressed, it opens its choices or asks in the Line. */
export interface StatementWord {
  key: string;
  text: string;
  /** What the thing still needs, said as a question in its place: "who is it by". */
  missing?: boolean | undefined;
  /** Leads somewhere rather than changes ("12 artists"), so it carries a chevron, not a pencil. */
  leads?: boolean | undefined;
  /** Only read here: it stands in the first ink and is not pressed. */
  still?: boolean | undefined;
}

export interface StatementProps {
  /** The sentence in order: plain words as strings, and the words that can be pressed. */
  parts: ReadonlyArray<string | StatementWord>;
  /** The word whose choices are open beneath. */
  open?: string | null | undefined;
  /** Without it every word is plain, for someone who may only read. */
  onPress?: ((key: string) => void) | undefined;
  className?: string;
}

/**
 * What a thing is, as one sentence, in place of a table of its fields: "By Yusuf, in Deep desert,
 * from Sura 12:4-20, without words." The words that can change stand in the first ink on a wash,
 * each with a pencil after it, and are pressed to change them; what is still needed is a word in
 * the accent, asking. A value that is not given and not needed is left out rather than said as
 * none. Two or three short sentences at most: more is a sign the thing should be two.
 */
export function Statement({ parts, open, onPress, className }: StatementProps) {
  return (
    <p className={cn("text-statement text-pretty text-ink-3", className)}>
      {parts.map((part) =>
        typeof part === "string" ? (
          part
        ) : !onPress || part.still ? (
          <span key={part.key} className={part.missing ? undefined : "text-ink-1"}>
            {part.text}
          </span>
        ) : (
          // A span, since a browser sets a button as one box: a long value would drop to a line of
          // its own and leave the comma after it alone on the next.
          // biome-ignore lint/a11y/useSemanticElements: a button cannot wrap as words of a sentence.
          <span
            key={part.key}
            role="button"
            tabIndex={0}
            aria-expanded={open === part.key}
            onClick={() => onPress(part.key)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              onPress(part.key);
            }}
            data-missing={part.missing || undefined}
            className={cn(
              "statement-word cursor-pointer font-medium",
              part.missing ? "text-accent" : "text-ink-1",
              focusRing,
            )}
          >
            <WordWithMark text={part.text}>
              {part.leads ? (
                <ChevronGlyph aria-hidden className="edit-mark rotate-90" />
              ) : (
                <EditGlyph aria-hidden className={cn("edit-mark", part.missing && "text-accent")} />
              )}
            </WordWithMark>
          </span>
        ),
      )}
    </p>
  );
}

/** The value with its mark held to its last word, so a line never opens with a pencil alone. */
function WordWithMark({ text, children }: { text: string; children: ReactNode }) {
  const at = text.lastIndexOf(" ") + 1;
  return (
    <>
      {text.slice(0, at)}
      <span className="whitespace-nowrap">
        {text.slice(at)}
        {children}
      </span>
    </>
  );
}
