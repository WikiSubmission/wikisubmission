import type { ComponentProps, CSSProperties, ElementType, ReactNode } from "react";
import { BackdropImage } from "./backdrop-image.tsx";
import { cn, focusRing } from "./cn.ts";
import {
  GEOMETRY_FLIPS,
  type GeometryKind,
  type GeometryTone,
  geometryFor,
} from "./geometry-seed.ts";
import { LinkElement } from "./link.tsx";
import { FootedLink } from "./surfaces.tsx";
import { TileField } from "./tile-field.tsx";

/*
 * Geometry: a small family of line patterns drawn from nineteen, the number the Quran's structure
 * is built on, each laid over a card in one of six tile tones. A seed (a title, a number) picks
 * the pattern, the tone, and the corner it sits in (geometry-seed.ts), so every card on a page reads as its own
 * while the same card always looks the same, on the server and the client alike.
 *
 * Each pattern is one SVG used as a mask, so a card costs one element, and the tone is a custom
 * property painted through it. The drawings are in geometry-drawings.ts; the masks reach a card
 * through its pattern's class, set once in the stylesheet, so no card carries a drawing inline.
 */

export { geometrySvg, star } from "./geometry-drawings.ts";

export interface GeometryProps {
  /** Picks the pattern, tone and corner. Any of the three can be named instead. */
  seed?: string;
  kind?: GeometryKind;
  tone?: GeometryTone;
  /**
   * "fill" paints the tone across the whole host with the lines in white over it, for a tile
   * whose words are white. "line" draws the lines alone in the tone, over the card surface.
   */
  intensity?: "fill" | "line";
  /**
   * A field of dots from the top leading corner that fades out, in place of the lines, for a tile
   * whose mark is its picture.
   */
  dots?: boolean;
  /** The tone alone, with its sheen and no lines: a tile whose words are the whole of it. */
  plain?: boolean;
  /**
   * A picture in place of the pattern: the address of an image (a public link from the artwork
   * bucket). It covers the host, with the tone washed down from the top so white words set there
   * stay legible. Until it loads the tile is the plain system fill, its words hidden, as a poster
   * waits on its painting.
   */
  backdrop?: string | undefined;
  /**
   * The backdrop is a 4:3 frame with a 16:9 picture letterboxed in it, as a YouTube thumbnail is:
   * drawn a third larger, so the bars fall outside the tile.
   */
  letterboxed?: boolean;
  /**
   * The backdrop melts out of focus under the tile's head, for a tile whose words stand at its top,
   * so they sit on soft color rather than on detail (`.geometry-blur`).
   */
  soften?: boolean;
  /** The drifting pixels on the tone (`TileField`), beneath a backdrop until it loads, or alone. */
  field?: boolean;
  className?: string;
}

/**
 * The pattern behind a card's content: it fills its host, which carries `relative isolate` and the
 * corner radius, clips itself to that radius, and takes no pointer events. The host stays unclipped
 * so it can grow with its words and keep its focus ring.
 */
export function Geometry({
  seed = "",
  kind,
  tone,
  intensity = "line",
  dots = false,
  plain = false,
  backdrop,
  letterboxed = false,
  soften = false,
  field = false,
  className,
}: GeometryProps) {
  const pick = geometryFor(seed);
  const k = kind ?? pick.kind;
  const t = tone ?? pick.tone;
  return (
    <span
      aria-hidden
      className={cn("geometry", `geometry-${intensity}`, className)}
      style={{ "--geometry-tone": `var(--color-tile-${t})` } as CSSProperties}
    >
      {field ? <TileField tone={t} seed={seed} /> : null}
      {backdrop ? (
        <>
          {/* A backdrop is decoration: the words over it say what the tile is. */}
          <BackdropImage key={backdrop} src={backdrop} letterboxed={letterboxed} soften={soften} />
          {soften ? <span className="geometry-vignette" /> : null}
          <span className="geometry-scrim" />
        </>
      ) : plain ? null : dots ? (
        <span className="geometry-dots" />
      ) : (
        <span
          className={`geometry-art geometry-art-${k}`}
          style={{ transform: GEOMETRY_FLIPS[pick.flip] }}
        />
      )}
    </span>
  );
}

export type TileLinkProps<T extends ElementType = "a"> = {
  as?: T;
  seed: string;
  /** Name the pattern to give a set of tiles one pattern; the seed picks otherwise. */
  kind?: GeometryKind;
  /** Name the tone to vary a set by color; the seed picks otherwise. */
  tone?: GeometryTone;
  /** "fill" is a colored tile with white words; "line" is the card surface with tinted lines. */
  intensity?: "fill" | "line";
  /** A fading field of dots from the top leading corner in place of the lines. */
  dots?: boolean;
  /** The tone alone, with no lines: strong words on a color, for a set of doors. */
  plain?: boolean;
  /**
   * An image address to set behind the words in place of the pattern, such as a public link from
   * the artwork bucket. A tile with a backdrop is a fill tile: its words are white.
   */
  backdrop?: string | undefined;
  /** The backdrop is letterboxed 16:9 in a 4:3 frame, as a YouTube thumbnail is. */
  letterboxed?: boolean;
  /** The backdrop softens under the head, where the tile's words stand (`Geometry`'s `soften`). */
  soften?: boolean;
  /** The drifting pixels on the tone, as the Library's cards have them, beneath any backdrop. */
  field?: boolean;
  /** Text below a separate artwork area, on a solid card surface. */
  caption?: ReactNode;
  /** Links or buttons of the tile's own at its foot, outside its link (`FootedLink`); never with a `caption`. */
  foot?: ReactNode;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "className">;

/**
 * A card that is one link, with its geometry behind the words and no edge: its shape alone. A fill
 * tile inks its words white; a line tile keeps the card's fill. A `backdrop` sets an image behind
 * the words in place of the pattern, so a card's picture is a link pasted in, not a build. Hover
 * brightens the lines, and it swells under the pointer and a press as every card that opens does.
 */
export function TileLink<T extends ElementType = "a">({
  as,
  seed,
  kind,
  tone,
  intensity = "line",
  dots = false,
  plain = false,
  backdrop,
  letterboxed = false,
  soften = false,
  field = false,
  caption,
  foot,
  className,
  children,
  ...rest
}: TileLinkProps<T>) {
  const Tag = (as ?? LinkElement) as ElementType;
  const geometry = (
    <Geometry
      seed={seed}
      intensity={backdrop ? "fill" : intensity}
      dots={dots}
      plain={plain}
      backdrop={backdrop}
      letterboxed={letterboxed}
      soften={soften}
      field={field}
      {...(kind ? { kind } : {})}
      {...(tone ? { tone } : {})}
    />
  );
  const ground = intensity === "fill" || backdrop ? "on-tile" : "tile-line";
  if (foot)
    return (
      <FootedLink
        as={Tag}
        link={rest}
        foot={foot}
        behind={geometry}
        className={cn("hyphens-auto break-words", ground, className)}
      >
        {children}
      </FootedLink>
    );
  const artwork = (
    <>
      {geometry}
      {children}
    </>
  );
  return (
    <Tag
      className={cn(
        // A long word wraps inside the tile rather than running past its edge: hyphenated where
        // the language allows, broken where it cannot be.
        "group swell relative isolate flex rounded-card hyphens-auto break-words",
        caption ? "flex-col overflow-hidden card-surface card-flat" : "p-md",
        !caption && ground,
        focusRing,
        className,
      )}
      {...rest}
    >
      {caption ? (
        <>
          <span className="on-tile relative isolate flex aspect-gallery p-sheet-margin">
            {artwork}
          </span>
          <span className="flex flex-1 flex-col gap-sm p-sheet-margin text-ink-1">{caption}</span>
        </>
      ) : (
        artwork
      )}
    </Tag>
  );
}
