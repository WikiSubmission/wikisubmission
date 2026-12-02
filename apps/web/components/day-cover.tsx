import { cover } from "@ws/ui/covers";
import type { ReactNode } from "react";
import { CoverImage } from "./cover-image";
import "./day-cover.css";

/**
 * The day's card, led by its cover, as the Daily reading and the Quran front show it: the
 * painting of the sura that stands for the day fills a card at the card radius, darkened toward
 * its foot, and the words and actions stand over that foot in the dark appearance's inks, glass
 * over it turning clear (`on-media`). A day without a painting stands on the dark card alone.
 */
export function DayCover({
  chapter,
  size = "large",
  enter = false,
  sizes,
  label,
  children,
}: {
  /** The sura whose cover stands for the day. */
  chapter: number | null;
  /** The Daily reading's card, or one that fills the row it stands in (the Quran front's). */
  size?: "large" | "fill";
  /** It fades in as it is drawn: a card that stands only once its day is read. */
  enter?: boolean;
  /** How wide the card stands, as an image hint for the browser. */
  sizes: string;
  label?: string;
  children: ReactNode;
}) {
  const picture = chapter ? cover("sura", chapter) : undefined;
  return (
    <article
      className="day-cover on-media appearance-dark"
      data-size={size}
      data-enter={enter || undefined}
      aria-label={label}
    >
      {picture ? (
        <span className="day-cover-picture" aria-hidden>
          <CoverImage src={picture} sizes={sizes} />
        </span>
      ) : null}
      <div className="day-cover-body">{children}</div>
    </article>
  );
}
