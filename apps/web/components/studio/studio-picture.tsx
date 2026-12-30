"use client";

import { Artwork, cn } from "@ws/ui";
import { useEffect, useRef } from "react";
import { isAudio, isImage, isVideo, type StudioFile } from "../../lib/studio";
import { type PictureShape, SHAPE } from "./studio-shape";

/**
 * What a file in Studio looks like on a tile, a card or a row: its picture, a clip's still or, until
 * it has one, its first frame, or a stand-in. A clip plays, silent, while the pointer or the focus is on what holds it, so it is seen
 * moving before it is opened; it holds still under Reduce Motion.
 */
export function StudioPicture({
  file,
  cover = file.collection?.picture ?? null,
  shape = "square",
  marked = false,
  eager = false,
}: {
  file: StudioFile;
  /** Its collection's own picture, which stands for a file that has none. */
  cover?: string | null;
  shape?: PictureShape;
  /** Its tile says what it is (`natureMark`), so its stand-in does not say so too. */
  marked?: boolean;
  /** Asked for with the page rather than as it nears the screen. */
  eager?: boolean;
}) {
  if (file.src && isVideo(file)) return <Clip src={file.src} poster={file.poster} shape={shape} />;
  return (
    <Artwork
      src={isImage(file) ? (file.poster ?? file.src) : cover}
      seed={file.id}
      size={shape === "row" ? "regular" : "fill"}
      glyph={isAudio(file) && shape !== "cover" && !marked}
      className={SHAPE[shape]}
      eager={eager}
    />
  );
}

/** Where a clip rests: a first frame is often black. */
const REST = 0.1;

function Clip({ src, poster, shape }: { src: string; poster: string | null; shape: PictureShape }) {
  const clip = useRef<HTMLVideoElement>(null);
  // Marked once it has something to show, as a laid picture is, for what waits on it. A video says
  // nothing of its poster, so the still is asked for once more to learn when it is in.
  useEffect(() => {
    const el = clip.current;
    if (!el) return;
    const settle = () => {
      el.dataset.loaded = "";
    };
    if (poster) {
      const still = new Image();
      still.src = poster;
      void still.decode().then(settle, settle);
      return;
    }
    if (el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return settle();
    el.addEventListener("loadeddata", settle);
    el.addEventListener("error", settle);
    return () => {
      el.removeEventListener("loadeddata", settle);
      el.removeEventListener("error", settle);
    };
  }, [poster]);
  useEffect(() => {
    const el = clip.current;
    const host = el?.closest("a, button, article");
    if (!el || !(host instanceof HTMLElement)) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let waiting: number | undefined;
    let active = false;
    const play = () => {
      if (motion.matches || document.hidden || active) return;
      active = true;
      // React may set only the muted attribute on a hydrated video. Set the property before play too.
      el.muted = true;
      void el.play().catch(() => {
        if (el.paused) active = false;
      });
    };
    const enter = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || motion.matches) return;
      // Pass over other cards without starting a download for every one.
      waiting = window.setTimeout(play, 180);
    };
    const focus = () => {
      if (host.matches(":focus-visible")) play();
    };
    const rest = () => {
      window.clearTimeout(waiting);
      if (!active) return;
      active = false;
      el.pause();
      if (el.poster) el.load();
      else el.currentTime = REST;
    };
    host.addEventListener("pointerenter", enter);
    host.addEventListener("pointerleave", rest);
    host.addEventListener("pointercancel", rest);
    host.addEventListener("focusin", focus);
    host.addEventListener("focusout", rest);
    document.addEventListener("visibilitychange", rest);
    motion.addEventListener("change", rest);
    return () => {
      rest();
      host.removeEventListener("pointerenter", enter);
      host.removeEventListener("pointerleave", rest);
      host.removeEventListener("pointercancel", rest);
      host.removeEventListener("focusin", focus);
      host.removeEventListener("focusout", rest);
      document.removeEventListener("visibilitychange", rest);
      motion.removeEventListener("change", rest);
    };
  }, []);
  return (
    <video
      ref={clip}
      muted
      loop
      playsInline
      preload={poster ? "none" : "metadata"}
      poster={poster ?? undefined}
      aria-hidden
      tabIndex={-1}
      className={cn("bg-fill object-cover", SHAPE[shape])}
      src={poster ? src : `${src}#t=${REST}`}
    />
  );
}
