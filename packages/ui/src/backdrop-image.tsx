"use client";

import { useState } from "react";
import { cn } from "./cn.ts";
import { markFailed, markIn, settleMounted } from "./laid-picture.tsx";
import { BAND, bandShade, meanLight } from "./picture-light.ts";
import { tileImage } from "./tile-image.ts";

/** Each picture's head and foot light, by address, so a tile drawn again does not measure again. */
const measured = new Map<string, readonly [head: number, foot: number]>();

/**
 * The shade over the tile's head and foot, set on the tile from how light the picture is there
 * (`bandShade`), as the tile crops it. Only a picture without CORS needs a separate copy
 * (`crossOrigin`), so a host that refuses leaves the picture shown and the shade at its middle
 * strength. A letterboxed picture is read in the middle three quarters it shows.
 */
function shade(img: HTMLImageElement, width: number, height: number) {
  const tile = img.parentElement;
  const src = img.currentSrc || img.src;
  if (!tile || !src) return;
  const set = ([head, foot]: readonly [number, number]) => {
    tile.style.setProperty("--backdrop-head", String(bandShade(head)));
    tile.style.setProperty("--backdrop-foot", String(bandShade(foot)));
  };
  const known = measured.get(src);
  if (known) return set(known);
  const letterboxed = img.classList.contains("geometry-image-letterboxed");
  const sample = (copy: HTMLImageElement) => {
    if ((img.currentSrc || img.src) !== src) return;
    try {
      // The part of the picture the tile shows, as object-fit: cover crops it.
      const scale =
        Math.max(width / copy.naturalWidth, height / copy.naturalHeight) *
        (letterboxed ? 4 / 3 : 1);
      const sw = width / scale;
      const sh = height / scale;
      const sx = (copy.naturalWidth - sw) / 2;
      const sy = (copy.naturalHeight - sh) / 2;
      const canvas = document.createElement("canvas");
      canvas.width = 48;
      canvas.height = 12;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return;
      const band = (top: number) => {
        context.clearRect(0, 0, 48, 12);
        context.drawImage(copy, sx, sy + top * sh, sw, BAND * sh, 0, 0, 48, 12);
        return meanLight(context.getImageData(0, 0, 48, 12).data);
      };
      const light = [band(0), band(1 - BAND)] as const;
      measured.set(src, light);
      set(light);
    } catch {
      // A picture the page may not read keeps the shade at its middle strength.
    }
  };
  if (img.crossOrigin === "anonymous") return sample(img);
  const copy = new Image();
  copy.crossOrigin = "anonymous";
  copy.onload = () => sample(copy);
  copy.src = src;
}

// A row of cached images can arrive together. Read the tile sizes after the load marks
// have settled, before writing any shades, to avoid laying out the row for each picture.
const pending = new Set<HTMLImageElement>();
const shown = (img: HTMLImageElement) => {
  markIn(img);
  if (!pending.size)
    requestAnimationFrame(() => {
      const tiles = Array.from(pending)
        .filter((image) => image.isConnected)
        .map((image) => ({
          image,
          width: image.parentElement?.clientWidth,
          height: image.parentElement?.clientHeight,
        }));
      pending.clear();
      for (const { image, width, height } of tiles)
        if (width && height) shade(image, width, height);
    });
  pending.add(img);
};

/**
 * A tile's backdrop picture (`Geometry`'s `backdrop`), marked once it has loaded, so the tile stays
 * the plain system fill until then and its tone and words fade in with the picture, as a poster
 * waits on its painting (`.geometry-waiting` in styles.css). A picture that fails is marked failed
 * as well as settled: its words show, on the plain fill in the page's inks, with no tone and no
 * shade, as the app sets a card whose picture did not come. One the browser had before the page
 * woke is marked as it mounts (`settleMounted`).
 */
export function BackdropImage({
  src,
  letterboxed,
  soften,
}: {
  src: string;
  letterboxed: boolean;
  soften: boolean;
}) {
  const [original, setOriginal] = useState(false);
  const picture = original ? { src } : tileImage(src);
  return (
    <>
      <img
        {...picture}
        alt=""
        loading="lazy"
        decoding="async"
        ref={(img) => settleMounted(img, shown, markFailed)}
        onLoad={(e) => shown(e.currentTarget)}
        onError={(e) => {
          // A resized variant or its CORS headers may be missing. Retry the original once.
          if ("srcSet" in picture) setOriginal(true);
          else markFailed(e.currentTarget);
        }}
        className={cn("geometry-image", letterboxed && "geometry-image-letterboxed")}
      />
      {soften ? (
        <img {...picture} alt="" loading="lazy" decoding="async" className="geometry-blur" />
      ) : null}
    </>
  );
}

/**
 * A page header's picture (`Page`'s `picture`), marked once it has loaded: until then, and if it
 * never comes, the header is the plain band with no shade and its words in the page's inks
 * (`.header-picture` in styles.css).
 */
export function HeaderPicture({ src }: { src: string }) {
  return (
    <img
      src={src}
      alt=""
      loading="eager"
      decoding="async"
      ref={(img) => {
        if (img?.complete && img.naturalWidth > 0) markIn(img);
      }}
      onLoad={(e) => markIn(e.currentTarget)}
      onError={(e) => {
        e.currentTarget.dataset.failed = "";
      }}
      className="geometry-image"
    />
  );
}
