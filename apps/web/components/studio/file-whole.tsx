"use client";

import { Card, clock, cn, PlayButton, Text, Waveform } from "@ws/ui";
import { type Ref, useEffect, useState } from "react";
import { isVideo, type StudioFile } from "../../lib/studio";
import { useRecording } from "../recording";

/** What a picture shows, as its contributor described it, or its name. */
function altOf({ details, title }: StudioFile) {
  const alt = details && typeof details === "object" && !Array.isArray(details) && details.alt;
  return typeof alt === "string" && alt ? alt : title;
}

/** The picture or the clip itself, uncropped, in its own shape before any of it has arrived. */
export function FileWhole({
  file,
  videoRef,
}: {
  file: StudioFile;
  videoRef?: Ref<HTMLVideoElement>;
}) {
  if (!file.src) return null;
  const shape = file.width && file.height ? { width: file.width, height: file.height } : {};
  return isVideo(file) ? (
    <video
      ref={videoRef}
      crossOrigin={videoRef ? "anonymous" : undefined}
      controls
      playsInline
      preload="metadata"
      aria-label={file.title}
      className={cn("rounded-card bg-fill", file.width ? "" : "aspect-video")}
      poster={file.poster ?? undefined}
      {...shape}
      src={file.src}
    />
  ) : (
    // biome-ignore lint/performance/noImgElement: an original in private Storage, which the image service cannot read
    <img className="rounded-card" {...shape} src={file.src} alt={altOf(file)} />
  );
}

/** A recording heard from any place in it. */
export function FileHeard({ file, src }: { file: StudioFile; src: string }) {
  const { on, at, toggle, seek } = useRecording({ id: file.id, src });
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => Number.isFinite(audio.duration) && setSeconds(audio.duration);
    audio.src = src;
    return () => {
      audio.onloadedmetadata = null;
      audio.removeAttribute("src");
    };
  }, [src]);
  return (
    <Card>
      <div className="flex min-w-0 items-center gap-md">
        <PlayButton playing={on} onClick={toggle} label={file.title} size="large" variant="ink" />
        <Waveform
          peaks={[]}
          duration={seconds}
          at={at}
          onSeek={seconds ? seek : undefined}
          label={`Position in ${file.title}`}
          size="small"
          className="flex-1"
        />
        <Text as="span" font="subhead" color="tertiary" className="shrink-0 tabular-nums">
          {seconds ? clock(at || seconds) : ""}
        </Text>
      </div>
    </Card>
  );
}
