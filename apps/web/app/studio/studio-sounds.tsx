"use client";

import { ChevronGlyph, List, TrackRow } from "@ws/ui";
import { useMusic } from "../../components/music/music";
import { StudioPicture } from "../../components/studio/studio-picture";
import { fileHref, type StudioFile, typeOf } from "../../lib/studio";

/** Sounds as rows, each opening its page, where it is heard. The one in the site's player is lit. */
export function StudioSounds({ files }: { files: StudioFile[] }) {
  const playing = useMusic()?.current?.file?.id;
  return (
    <List as="ul">
      {files.map((file) => (
        <li key={file.id}>
          <TrackRow
            href={fileHref(file)}
            artwork={<StudioPicture file={file} shape="row" />}
            title={file.title}
            subtitle={[
              typeOf(file),
              // A language its title already names is not said again under it.
              ...file.subjects.slice(0, 2).filter((s) => !file.title.endsWith(`(${s})`)),
            ].join(", ")}
            trailing={<ChevronGlyph aria-hidden />}
            live={file.id === playing}
          />
        </li>
      ))}
    </List>
  );
}
