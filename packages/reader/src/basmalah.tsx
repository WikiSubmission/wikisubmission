import { cn } from "@ws/ui";
import type { ComponentProps, ReactNode } from "react";

/** The Basmalah as one character: the whole line in a single glyph the Arabic face draws. */
export const BASMALAH = "﷽";

/**
 * The Basmalah opening a sura, the same in every mode and as the app sets it: ﷽ in the Arabic
 * face, then its translation as an epigraph is set, in the voice in small caps with their capitals
 * whole, in the secondary ink, held in from the sides. It opens the sura rather than being one of
 * its verses, so it is never numbered. `words` sets it word by word between the two, in Words.
 * While it is recited the player marks it (`data-recited`), and both breathe in the accent.
 */
export function Basmalah({
  text,
  words,
  className,
  ...rest
}: {
  text: string;
  words?: ReactNode;
} & Omit<ComponentProps<"div">, "children">) {
  return (
    <div className={cn("basmalah", className)} {...rest}>
      <div className="text-arabic text-ink-1" lang="ar" dir="rtl" aria-hidden>
        {BASMALAH}
      </div>
      {words}
      {/* Without a line (the book in Arabic), the ligature says it alone. */}
      {text ? <p className="basmalah-line text-subhead text-ink-2">{text}</p> : null}
    </div>
  );
}
