"use client";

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
