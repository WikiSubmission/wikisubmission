import type { ComponentProps, ElementType, ReactNode } from "react";
import { cn, focusRing } from "./cn.ts";
import { Geometry } from "./geometry.tsx";
import type { GeometryKind, GeometryTone } from "./geometry-seed.ts";
import { LinkElement } from "./link.tsx";
import { Shell, type ShellWidth } from "./shell.tsx";

export type CoverLinkProps<T extends ElementType = "a"> = {
  as?: T;
  /**
   * The cover, as the app draws it (Next's `Image` filling its host): a painting with no words
   * (`docs/Design/COVERS.md`). The card frames and crops it. Without one, the page's tile stands
   * in its place (`tone`, `kind`, `seed`), so a cover added later changes nothing else.
   */
  picture?: ReactNode;
  tone?: GeometryTone | undefined;
  kind?: GeometryKind | undefined;
  seed?: string;
  /** The large figure at the bottom trailing corner, as a rank on a poster row: a sura's number. */
  figure?: string | undefined;
  /** The name at the top leading corner, where a long one has room to wrap. */
  title: ReactNode;
  /** A line beneath the name, held back: the transliterated name. */
  subtitle?: ReactNode;
  /**
   * How many lines the name may take: four, or five for the appendices' longer titles. A tile
   * takes three whatever is asked, which is what its shape holds.
   */
  titleLines?: 4 | 5;
  /**
   * What stands at the foot in place of a figure: the Quran front's Continue card puts the verse
   * reached and a bar of how far through there.
   */
  foot?: ReactNode;
  /** The tile's tone alone, without its geometry: a subject's card. */
  plain?: boolean;
  /**
   * The card's shape: a poster at the cover's own portrait shape, in a row of them; or a card that
   * takes the height of the row it stands in (the Continue card beside the day's verse).
   */
  shape?: "poster" | "card";
  /**
   * A poster's proportion: the cover's own, or `chapter`, a little shorter, for a sura's poster,
   * so a row of them fits a phone better; or `tile`, landscape, for a subject's card, which holds
   * a name alone.
   */
  aspect?: "cover" | "chapter" | "tile";
  className?: string;
} & Omit<ComponentProps<T>, "as" | "className" | "title">;

const ASPECT = { cover: "aspect-cover", chapter: "aspect-chapter", tile: "aspect-tile" } as const;

/**
 * A poster card that is one link, as a row of Apple TV's titles is: the cover fills a portrait
 * card at the card radius, darkened at its head and foot (a tile standing in is not), its name,
 * up to four lines (five for an appendix), at the top leading corner with
 * a line beneath (a long name wraps there, whatever the language) and its figure large at the
 * bottom trailing corner, all laid over by the card in the reader's language rather than painted
 * in. Hover changes nothing but the cursor; neither scales.
 */
export function CoverLink<T extends ElementType = "a">({
  as,
  picture,
  tone,
  kind,
  seed = "",
  plain = false,
  figure,
  title,
  subtitle,
  titleLines = 4,
  foot,
  shape = "poster",
  aspect = "cover",
  className,
  ...rest
}: CoverLinkProps<T>) {
  const Tag = (as ?? LinkElement) as ElementType;
  return (
    <Tag
      className={cn(
        "cover on-tile group swell relative isolate flex min-w-0 flex-col justify-between rounded-card p-md",
        shape === "poster" && ASPECT[aspect],
        // A tile keeps its shape under a name on three lines, which runs a little into the foot's
        // padding on the smallest, where it would otherwise stand taller than its neighbors.
        shape === "poster" && aspect === "tile" && "min-h-0",
        focusRing,
        className,
      )}
      {...rest}
    >
      <span aria-hidden className={cn("cover-picture", !picture && "cover-picture-tile")}>
        {picture ?? (
          <Geometry
            seed={seed}
            intensity="fill"
            plain={plain}
            {...(tone ? { tone } : {})}
            {...(kind ? { kind } : {})}
          />
        )}
      </span>
      <span className="flex flex-col items-start gap-xs">
        <span
          className={cn(
            // A poster is half a phone's width: its name at the label's size there, so a long
            // word (Introduction) stands whole, and at the heading's from the medium width. A
            // card at the row's width, or a tile, wider than a poster, takes the heading's
            // throughout.
            "cover-title",
            shape === "poster" && aspect !== "tile" ? "text-label md:text-heading" : "text-heading",
            shape === "poster" && aspect === "tile"
              ? "line-clamp-3"
              : titleLines === 5
                ? "line-clamp-5"
                : "line-clamp-4",
          )}
        >
          {title}
        </span>
        {subtitle ? (
          <span className="cover-subtitle text-subhead line-clamp-1">{subtitle}</span>
        ) : null}
      </span>
      {foot ??
        (figure ? (
          <span className="text-numeral self-end leading-none tabular-nums">{figure}</span>
        ) : null)}
    </Tag>
  );
}

export interface CoverHeadProps {
  /**
   * The cover, as the app draws it (Next's `Image` filling its host). Without one, the page's tile
   * stands in its place (`tone`, `kind`, `seed`), faded the same way, so a cover added later
   * changes nothing else.
   */
  picture?: ReactNode;
  tone?: GeometryTone | undefined;
  kind?: GeometryKind | undefined;
  seed?: string;
  /** The page's name, at the title's size. */
  title: ReactNode;
  /** The heading's level: the page's own `h1`, or `h2` in a sheet over another page. */
  as?: "h1" | "h2";
  /** A line beneath the name in the secondary ink: a sura's transliteration. */
  subtitle?: ReactNode;
  /** Facts in the third ink, as Apple TV lists a title's: "Sura 2 · 286 verses · Revealed 87th". */
  facts?: ReactNode;
  /** The column the words keep to, the page's own. */
  width?: ShellWidth;
  /**
   * Whether the tile stands in for a painting not yet made. Without (a document), such a page
   * opens on its words alone until its painting is made.
   */
  tile?: boolean;
}

/**
 * The head of a page that opens on its cover, as Apple TV opens a title: the painting the width
 * of what holds it (a sheet, a page), whole at its own shape where the screen allows and never past
 * nine twentieths of its height, fading at its foot into black, and the page named well up over
 * its fading stretch at the column's leading edge: the name, a line beneath, and its facts. A head
 * with a painting is dark whatever the appearance, so the painting never washes out into a white
 * page.
 */
export function CoverHead({
  picture,
  tone,
  kind,
  seed = "",
  title,
  as: Heading = "h1",
  subtitle,
  facts,
  width = "narrow",
  tile = true,
}: CoverHeadProps) {
  const art = Boolean(picture) || tile;
  return (
    <header className={cn("cover-head", art && "appearance-dark")}>
      {art ? (
        <div aria-hidden className="cover-head-art">
          {picture ?? (
            <Geometry
              seed={seed}
              intensity="fill"
              {...(tone ? { tone } : {})}
              {...(kind ? { kind } : {})}
            />
          )}
        </div>
      ) : null}
      <Shell
        width={width}
        className={cn(
          art ? "cover-head-words" : "cover-head-bare",
          "flex flex-col items-start gap-xs",
        )}
      >
        <Heading className="text-title text-balance text-ink-1">{title}</Heading>
        {subtitle ? <p className="text-lead text-ink-2">{subtitle}</p> : null}
        {facts ? <p className="text-subhead text-ink-3">{facts}</p> : null}
      </Shell>
    </header>
  );
}
