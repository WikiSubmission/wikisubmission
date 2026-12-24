"use client";

import { Artwork, cn } from "@ws/ui";
import { useEffect, useRef } from "react";
import { isAudio, isImage, isVideo, type StudioFile } from "../../lib/studio";

const SHAPE = {
  square: "aspect-artwork w-full rounded-card",
  wide: "aspect-video w-full rounded-card",
  /** All of what holds it, which cuts its corners. */
  cover: "h-full w-full",
  /** At the head of a row. */
  row: "size-hit shrink-0 rounded-control",
} as const;
export type PictureShape = keyof typeof SHAPE;

/**
 * What a file in Studio looks like on a tile, a card or a row: its picture, a clip's first frame,
 * or a stand-in. A clip plays, silent, while the pointer or the focus is on what holds it, so it is seen
 * moving before it is opened; it holds still under Reduce Motion.
 */
export function StudioPicture({
  file,
  shape = "square",
}: {
  file: StudioFile;
  shape?: PictureShape;
}) {
  if (file.src && isVideo(file)) return <Clip src={file.src} shape={shape} />;
  return (
    <Artwork
      src={isImage(file) ? file.src : null}
      seed={file.id}
      size={shape === "row" ? "regular" : "fill"}
      glyph={isAudio(file) && shape !== "cover"}
      className={SHAPE[shape]}
    />
  );
}

/** Where a clip rests: a first frame is often black. */
const REST = 0.1;

function Clip({ src, shape }: { src: string; shape: PictureShape }) {
  const clip = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = clip.current;
    const host = el?.closest("a, button, article");
    if (!el || !host) return;
    const play = (e: Event) => {
      // A finger scrolling past is not a wish to see it move.
      if (e instanceof PointerEvent && e.pointerType !== "mouse") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      // Leaving before it began is not a failure.
      el.play().catch(() => {});
    };
    const rest = () => {
      el.pause();
      el.currentTime = REST;
    };
    host.addEventListener("pointerenter", play);
    host.addEventListener("pointerleave", rest);
    host.addEventListener("focusin", play);
    host.addEventListener("focusout", rest);
    return () => {
      host.removeEventListener("pointerenter", play);
      host.removeEventListener("pointerleave", rest);
      host.removeEventListener("focusin", play);
      host.removeEventListener("focusout", rest);
    };
  }, []);
  return (
    <video
      ref={clip}
      muted
      loop
      playsInline
      preload="metadata"
      aria-hidden
      tabIndex={-1}
      className={cn("bg-fill object-cover", SHAPE[shape])}
      src={`${src}#t=${REST}`}
    />
  );
}
