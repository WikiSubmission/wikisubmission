import { cn } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import type { ReactNode } from "react";
import { CoverImage } from "./cover-image";
import "./day-cover.css";

/**
 * The day's card, led by its cover, as the Daily reading and the Quran front show it: the
 * painting of the sura that stands for the day fills a card at the card radius, its colors held
 * back and its foot out of focus and darkened, whatever the painting, and the words and actions stand over that foot in the dark appearance's inks, glass
 * over it turning clear (`on-media`). A day without a painting stands on the dark card alone.
 * Music's featured cards stand in the same frame, a track's artwork in the painting's place
 * (`art`); one without artwork of its own stands unshaded (`shade`), a note at its top trailing
 * corner (`mark`).
 */
export function DayCover({
  chapter,
  art,
  size = "large",
  enter = false,
  sizes,
  label,
  shade = true,
  mark,
  kind,
  corner,
  children,
}: {
  /** The sura whose cover stands for the day. */
  chapter: number | null;
  /** A picture of its own where no sura's cover stands, filling the card (a track's artwork). */
  art?: ReactNode;
  /** The Daily reading's card, a full row height or a square for album artwork. */
  size?: "large" | "fill" | "square";
  /** It fades in as it is drawn: a card that stands only once its day is read. */
  enter?: boolean;
  /** How wide the card stands, as an image hint for the browser. */
  sizes: string;
  label?: string;
  /** Whether the picture is darkened toward its foot for the words; off over a plain tone. */
  shade?: boolean;
  /** A glyph at its top trailing corner. */
  mark?: ReactNode;
  /** What it is, as a small glyph at its bottom trailing corner, where a tile has it. */
  kind?: ReactNode;
  /** A control at its top trailing corner (the day, opening the calendar). */
  corner?: ReactNode;
  children: ReactNode;
}) {
  const picture = chapter ? cover("sura", chapter) : undefined;
  return (
    <article
      // The one that fills its row opens something, so it swells as every such card does.
      className={cn("day-cover on-media appearance-dark", size !== "large" && "swell")}
      data-size={size}
      data-enter={enter || undefined}
      data-shade={shade ? undefined : "none"}
      aria-label={label}
    >
      {picture || art ? (
        <span className="day-cover-picture" data-painting={picture ? "" : undefined} aria-hidden>
          {picture ? <CoverImage src={picture} sizes={sizes} /> : art}
        </span>
      ) : null}
      {mark ? (
        <span className="day-cover-mark" aria-hidden>
          {mark}
        </span>
      ) : null}
      {kind ? (
        <span className="day-cover-kind bar-float inline-flex h-hit-xs min-w-hit-xs items-center justify-center gap-xs rounded-pill px-xs">
          {kind}
        </span>
      ) : null}
      {corner ? <div className="day-cover-corner">{corner}</div> : null}
      <div className="day-cover-body">{children}</div>
    </article>
  );
}
