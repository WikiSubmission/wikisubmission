"use client";

import { Geometry, type GeometryKind, type GeometryTone } from "@ws/ui";
import { type Cover, cover } from "@ws/ui/covers";
import Image, { type ImageProps } from "next/image";
import { DOCUMENT_TILE, documentTone } from "../lib/quran/chapter-tile";

/**
 * A poster's painting (`CoverLink`'s `picture`), marked once it has loaded, so the card stays the
 * plain fill until then and its shade and words fade in with the painting (`.cover`). A painting
 * that fails is marked too, so the words still show.
 */
export function CoverImage(props: Omit<ImageProps, "alt" | "fill" | "onLoad" | "onError">) {
  return (
    <Image
      {...props}
      alt=""
      fill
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
 * A painting at a row's size (`Row`'s `artwork`), cropped to its middle, or the page's tile where
 * the painting is not yet made, so a list keeps the posters' look at a row's height: a sura's,
 * the introduction's or an appendix's.
 */
export function RowArtwork({
  art,
  seed,
  kind,
  tone,
  sizes = "auto, 44px", // tokens-allow: a responsive image hint for the browser, not a visual value
}: {
  art: Cover | undefined;
  seed: string;
  kind?: GeometryKind | undefined;
  tone?: GeometryTone | undefined;
  /** How wide the painting is drawn, for the browser's choice of file; a row's square by default. */
  sizes?: string;
}) {
  return art ? (
    <CoverImage src={art} className="object-cover" sizes={sizes} />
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

/** The introduction's or an appendix's painting, at a row's size unless `sizes` says, on its tile until it is made. */
export const DocumentArtwork = ({
  id,
  number,
  sizes,
}: {
  id: string;
  number?: number | undefined;
  sizes?: string;
}) => (
  <RowArtwork
    {...(sizes ? { sizes } : {})}
    art={cover(id)}
    seed={DOCUMENT_TILE.seed}
    kind={DOCUMENT_TILE.pattern}
    tone={documentTone(number)}
  />
);
