"use client";

import { ChevronGlyph, GlyphLink, List, PauseGlyph, PlayGlyph, TrackRow, useToast } from "@ws/ui";
import { RecordingProvider, useRecording } from "../../components/recording";
import { StudioPicture } from "../../components/studio/studio-picture";
import { fileHref, type StudioFile, typeOf } from "../../lib/studio";

/** Sounds as rows: a press hears one where it stands, and the chevron opens its page. */
export function StudioSounds({
  files,
  cover = null,
}: {
  files: StudioFile[];
  cover?: string | null;
}) {
  const { toast, show } = useToast();
  return (
    <RecordingProvider onFail={show}>
      <List as="ul">
        {files.map((file) => (
          <li key={file.id}>
            <Sound file={file} cover={cover} />
          </li>
        ))}
      </List>
      {toast}
    </RecordingProvider>
  );
}

function Sound({ file, cover }: { file: StudioFile; cover: string | null }) {
  const { on, toggle } = useRecording(file.src ? { id: file.id, src: file.src } : null);
  return (
    <TrackRow
      artwork={<StudioPicture file={file} cover={cover} shape="row" />}
      title={file.title}
      subtitle={[typeOf(file), ...file.subjects.slice(0, 2)].join(", ")}
      trailing={on ? <PauseGlyph aria-hidden /> : <PlayGlyph aria-hidden />}
      live={on}
      onPlay={toggle}
      actions={
        <GlyphLink href={fileHref(file.id)} aria-label={`Open ${file.title}`}>
          <ChevronGlyph aria-hidden />
        </GlyphLink>
      }
    />
  );
}
