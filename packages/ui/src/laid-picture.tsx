"use client";

import { type ComponentProps, useState } from "react";
import { tileImage } from "./tile-image.ts";

/** The picture is in, whatever came before. */
export const markIn = (img: HTMLImageElement) => {
  delete img.dataset.failed;
  img.dataset.loaded = "";
};

/** The picture did not come: settled as well as failed, so what waited on it shows. */
export const markFailed = (img: HTMLImageElement) => {
  img.dataset.failed = "";
  img.dataset.loaded = "";
};

/**
 * A picture the browser had before the page woke, settled as it mounts, since its load was over
 * before anything listened. Safari calls a lazy picture it has not fetched yet complete, so
 * complete alone is not loaded: a picture with no pixels is decoded first, which waits for it.
 */
export function settleMounted(
  img: HTMLImageElement | null,
  shown: (img: HTMLImageElement) => void,
  failed: (img: HTMLImageElement) => void,
) {
  if (!img?.complete || "loaded" in img.dataset) return;
  if (img.naturalWidth > 0) shown(img);
  else
    img.decode().then(
      () => shown(img),
      () => failed(img),
    );
}

/**
 * A picture laid over what stands in for it (an `Artwork`, an `Avatar`), marked once it has loaded
 * (`data-loaded`) and if it failed (`data-failed`), so what holds it is the plain fill until the
 * picture fades in, and its stand-in is drawn only where no picture came (`.laid-picture`). A new
 * address is a new picture, never the last one left standing until it arrives. An Unsplash photo
 * comes at the width it is drawn (`tileImage`), as a tile's does, the original if that fails.
 */
export function LaidPicture({
  src,
  className,
  ...rest
}: { src: string } & Pick<ComponentProps<"img">, "className" | "referrerPolicy">) {
  const [original, setOriginal] = useState<string | null>(null);
  const picture = original === src ? { src } : tileImage(src);
  return (
    <img
      key={src}
      {...picture}
      alt=""
      loading="lazy"
      decoding="async"
      ref={(img) => settleMounted(img, markIn, markFailed)}
      onLoad={(e) => markIn(e.currentTarget)}
      onError={(e) => {
        if ("srcSet" in picture) setOriginal(src);
        else markFailed(e.currentTarget);
      }}
      className={className ? `laid-picture ${className}` : "laid-picture"}
      {...rest}
    />
  );
}
