"use client";

import { Artwork } from "@ws/ui";
import type { StudioFile } from "./reads";

/** What a file looks like in a tile or a row: its picture, a clip's first frame, or a stand-in. */
export function FilePicture({
  file,
  size = "fill",
}: {
  file: StudioFile;
  size?: "fill" | "regular";
}) {
  if (file.src && file.mime?.startsWith("video/"))
    return (
      <video
        muted
        playsInline
        preload="metadata"
        aria-hidden
        tabIndex={-1}
        className="aspect-artwork w-full rounded-card bg-fill object-cover"
        // A first frame is often black.
        src={`${file.src}#t=0.1`}
      />
    );
  return (
    <Artwork
      src={file.mime?.startsWith("image/") ? file.src : null}
      seed={file.id}
      size={size}
      glyph={!!file.mime?.startsWith("audio/")}
    />
  );
}
