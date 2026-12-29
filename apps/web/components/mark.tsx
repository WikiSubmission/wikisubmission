import { cn } from "@ws/ui";
import light from "@ws/ui/assets/logo.png";
import dark from "@ws/ui/assets/logo-dark.png";
import Image, { type StaticImageData } from "next/image";

/**
 * The mark, in the page's appearance: the pencil drawing on a light ground, its light redrawing
 * on a dark one. Both are in the page and the `dark:` variant shows one, so the switch follows the
 * chosen theme, or the system's, with no script and no flash on first paint. `on` names a ground
 * that is not the page's, and draws the one drawing made for it whatever the theme.
 *
 * The sources are the PNG exports rather than the SVGs beside them. Those SVGs are not vectors:
 * each wraps the same drawing as embedded PNGs, base64 and a third larger, which the image
 * optimizer cannot resize. From the PNGs, a 24 pixel mark in the navbar costs a few kilobytes
 * instead of the whole drawing.
 */
export function Mark({
  size,
  alt = "",
  priority,
  on,
  className,
}: {
  /** Width in pixels; the height follows the drawing. */
  size: number;
  /** Empty beside the name, which already says it; a description where the mark stands alone. */
  alt?: string;
  priority?: boolean;
  /** The ground it stands on, where that is a surface of its own and not the page. */
  on?: "light" | "dark";
  className?: string;
}) {
  const one = (src: StaticImageData, shown: string, label: string) => (
    <Image
      src={src}
      alt={label}
      width={size}
      height={Math.round((size * src.height) / src.width)}
      className={cn("shrink-0 select-none", shown, className)}
      {...(priority ? { priority: true } : {})}
    />
  );
  if (on) return one(on === "dark" ? dark : light, "", alt);
  // Only the visible one is named, so a screen reader hears the mark once.
  return (
    <>
      {one(light, "dark:hidden", alt)}
      {one(dark, "hidden dark:block", "")}
    </>
  );
}
