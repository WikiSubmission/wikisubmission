"use client";

import { Geometry, type GeometryKind, type GeometryTone } from "@ws/ui";
import { type Cover, cover } from "@ws/ui/covers";
import Image, { type ImageProps } from "next/image";
import { DOCUMENT_TILE, documentTone } from "../lib/quran/chapter-tile";

/**
 * A painting (`CoverLink`'s `picture`, a row's or a card's thumb), marked as one (`data-painting`)
 * and marked again once it has loaded (`data-loaded`), so its surface stays the plain fill until
 * then, with no shade and no number over nothing, and they fade in with the painting (`.cover`,
 * `.artwork-edge`). A painting that fails is marked too, so the words still show. It fills its
 * box unless it is given a `width`, the size a thumb is asked for.
 */
export function CoverImage(props: Omit<ImageProps, "alt" | "fill" | "onLoad" | "onError">) {
  return (
    <Image
      {...props}
      {...(props.width === undefined ? { fill: true } : {})}
      alt=""
      data-painting=""
      onLoad={(e) => {
        e.currentTarget.dataset.loaded = "";
      }}
      onError={(e) => {
        e.currentTarget.dataset.loaded = "";
      }}
    />
  );
}

/**
 * How wide a row's painting is asked for. A thumb has one size on every screen, so it asks for
 * that size and its double and nothing else: listing every width the site can draw, as a painting
 * that fills a fluid box must, made each of the book's rows two kilobytes of addresses, a quarter
 * of the home page. A step over the square's 44, so a phone at three pixels to the point still
 * gets a sharp one.
 */
const ROW_WIDTH = 64; // tokens-allow: how many pixels of a picture the browser asks for, not a visual value

/**
 * A painting at a thumb's size (`Thumb`), cropped to its middle, or the page's tile where the
 * painting is not yet made, so a list keeps the posters' look at a row's height: a sura's, the
 * introduction's or an appendix's.
 */
export function RowArtwork({
  art,
  seed,
  kind,
  tone,
  width = ROW_WIDTH,
}: {
  art: Cover | undefined;
  seed: string;
  kind?: GeometryKind | undefined;
  tone?: GeometryTone | undefined;
  /** How wide the painting is asked for, for a thumb larger than a row's square. */
  width?: number;
}) {
  return art ? (
    <CoverImage
      src={art}
      width={width}
      height={Math.round((width * art.height) / art.width)}
      className="size-full object-cover"
    />
  ) : (
    <Geometry
      seed={seed}
      intensity="fill"
      {...(kind ? { kind } : {})}
      {...(tone ? { tone } : {})}
    />
  );
}

/** A sura's painting at a row's size. */
export const SuraArtwork = ({ number }: { number: number }) => (
  <RowArtwork art={cover("sura", number)} seed={`sura-${number}`} />
);

/** The introduction's or an appendix's painting, at a row's size unless `width` says, on its tile until it is made. */
export const DocumentArtwork = ({
  id,
  number,
  width,
}: {
  id: string;
  number?: number | undefined;
  width?: number;
}) => (
  <RowArtwork
    {...(width ? { width } : {})}
    art={cover(id)}
    seed={DOCUMENT_TILE.seed}
    kind={DOCUMENT_TILE.pattern}
    tone={documentTone(number)}
  />
);
