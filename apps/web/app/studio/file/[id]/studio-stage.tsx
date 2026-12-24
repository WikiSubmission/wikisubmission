"use client";

import { FileWhole } from "../../../../components/studio/file-whole";
import { StudioPicture } from "../../../../components/studio/studio-picture";
import { isImage, isVideo, type StudioFile } from "../../../../lib/studio";

/** The file itself: its picture or clip whole, or the picture that stands for a sound or a document. */
export function StudioStage({ file, cover }: { file: StudioFile; cover: string | null }) {
  if (file.src && (isVideo(file) || isImage(file))) return <FileWhole file={file} />;
  return (
    <div className="w-figure-hero max-w-full max-md:w-full">
      <StudioPicture file={file} cover={cover} />
    </div>
  );
}
