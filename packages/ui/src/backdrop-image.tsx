"use client";

import { cn } from "./cn.ts";
import { BAND, bandShade, meanLight } from "./picture-light.ts";

/**
 * A tile's backdrop picture (`Geometry`'s `backdrop`), marked once it has loaded, so the tile stays
 * the plain system fill until then and its tone and words fade in with the picture, as a poster
 * waits on its painting (`.geometry-waiting` in styles.css). A picture that fails is marked failed
 * as well as settled: its words show, on the plain fill in the page's inks, with no tone and no
 * shade, as the app sets a card whose picture did not come. One the browser had before the page
 * woke is marked as it mounts. Safari calls a lazy picture it has not fetched yet complete, so
 * complete alone is not loaded: a picture with no pixels is decoded first, which waits for it.
 */
const mark = (img: HTMLImageElement) => {
  img.dataset.loaded = "";
};
const fail = (img: HTMLImageElement) => {
  img.dataset.failed = "";
  mark(img);
};
/** Each picture's head and foot light, by address, so a tile drawn again does not measure again. */
const measured = new Map<string, readonly [head: number, foot: number]>();

/**
 * The shade over the tile's head and foot, set on the tile from how light the picture is there
 * (`bandShade`), as the tile crops it. The picture is read again as a copy the page may read
 * (`crossOrigin`), so a host that refuses leaves the picture shown and the shade at its middle
 * strength. A letterboxed picture is read in the middle three quarters it shows.
 */
function shade(img: HTMLImageElement) {
  const tile = img.parentElement;
  const src = img.currentSrc || img.src;
  if (!tile || !src) return;
  const set = ([head, foot]: readonly [number, number]) => {
    tile.style.setProperty("--backdrop-head", String(bandShade(head)));
    tile.style.setProperty("--backdrop-foot", String(bandShade(foot)));
  };
  const known = measured.get(src);
  if (known) return set(known);
  const width = tile.clientWidth;
  const height = tile.clientHeight;
  if (!width || !height) return;
  const letterboxed = img.classList.contains("geometry-image-letterboxed");
  const copy = new Image();
  copy.crossOrigin = "anonymous";
  copy.onload = () => {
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
  copy.src = src;
}

/**
 * The picture is in: shown, whatever came before. A lazy picture the browser has not fetched yet
 * can fail its first decode, which settles the tile as failed, and then arrive.
 */
const shown = (img: HTMLImageElement) => {
  delete img.dataset.failed;
  mark(img);
  shade(img);
};

export function BackdropImage({ src, letterboxed }: { src: string; letterboxed: boolean }) {
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      ref={(img) => {
        if (!img?.complete || "loaded" in img.dataset) return;
        if (img.naturalWidth > 0) shown(img);
        else
          img.decode().then(
            () => shown(img),
            () => fail(img),
          );
      }}
      onLoad={(e) => shown(e.currentTarget)}
      onError={(e) => fail(e.currentTarget)}
      className={cn("geometry-image", letterboxed && "geometry-image-letterboxed")}
    />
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
        if (img?.complete && img.naturalWidth > 0) mark(img);
      }}
      onLoad={(e) => {
        delete e.currentTarget.dataset.failed;
        mark(e.currentTarget);
      }}
      onError={(e) => {
        e.currentTarget.dataset.failed = "";
      }}
      className="geometry-image"
    />
  );
}
