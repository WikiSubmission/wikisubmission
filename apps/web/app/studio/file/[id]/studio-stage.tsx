"use client";

import { useToast } from "@ws/ui";
import { RecordingProvider } from "../../../../components/recording";
import { FileHeard, FileWhole } from "../../../../components/studio/file-whole";
import { StudioPicture } from "../../../../components/studio/studio-picture";
import { isAudio, isImage, isVideo, type StudioFile } from "../../../../lib/studio";

/** The file itself: its picture or clip whole, or its sound to play. */
export function StudioStage({ file }: { file: StudioFile }) {
  const { toast, show } = useToast();
  if (file.src && (isVideo(file) || isImage(file))) return <FileWhole file={file} />;
  if (file.src && isAudio(file))
    return (
      <div className="w-full">
        <RecordingProvider onFail={show}>
          <FileHeard file={file} src={file.src} />
          {toast}
        </RecordingProvider>
      </div>
    );
  return (
    <div className="w-figure-hero max-w-full">
      <StudioPicture file={file} />
    </div>
  );
}
