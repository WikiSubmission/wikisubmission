"use client";

import { Geometry } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import Image, { type ImageProps } from "next/image";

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
 * A sura's painting at a row's size (`Row`'s `artwork`), cropped to its middle, or its tile where
 * the painting is not yet made, so a list of suras keeps the posters' look at a row's height.
 */
export function SuraArtwork({ number }: { number: number }) {
  const art = cover("sura", number);
  return art ? (
    <CoverImage
      src={art}
      className="object-cover"
      sizes="44px" // tokens-allow: a responsive image hint for the browser, not a visual value
    />
  ) : (
    <Geometry seed={`sura-${number}`} intensity="fill" />
  );
}
