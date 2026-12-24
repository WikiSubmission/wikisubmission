"use client";

import { FileHeard, FileWhole } from "../../../../components/studio/file-whole";
import { StudioPicture } from "../../../../components/studio/studio-picture";
import { isAudio, isImage, isVideo, type StudioFile } from "../../../../lib/studio";

/** The file itself: its picture or clip whole, or its sound to play, under its collection's picture. `StudioPlayer` plays it. */
export function StudioStage({ file, cover }: { file: StudioFile; cover: string | null }) {
  if (file.src && (isVideo(file) || isImage(file))) return <FileWhole file={file} />;
  if (file.src && isAudio(file))
    return (
      <div className="w-full">
        {cover ? (
          <div className="mb-lg w-figure-section max-w-full">
            <StudioPicture file={file} cover={cover} />
          </div>
        ) : null}
        <FileHeard file={file} src={file.src} />
      </div>
    );
  return (
    <div className="w-figure-hero max-w-full">
      <StudioPicture file={file} cover={cover} />
    </div>
  );
}
