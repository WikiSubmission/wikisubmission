"use client";

import { ChevronGlyph, List, TrackRow } from "@ws/ui";
import { useMusic } from "../../components/music/music";
import { StudioPicture } from "../../components/studio/studio-picture";
import { fileHref, type StudioFile, suraTitle, typeOf } from "../../lib/studio";

const RECITATION = "Recitation";

/**
 * Sounds as rows, each opening its page, where it is heard. The one in the site's player is lit. A
 * recitation's suras in their own collection are their titles alone: its head has said the rest.
 */
export function StudioSounds({ files, own = false }: { files: StudioFile[]; own?: boolean }) {
  const playing = useMusic()?.current?.file?.id;
  return (
    <List as="ul">
      {files.map((file) => {
        const sura = own && file.kind === RECITATION;
        return (
          <li key={file.id}>
            <TrackRow
              href={fileHref(file)}
              artwork={<StudioPicture file={file} shape="row" />}
              title={sura ? suraTitle(file.title) : file.title}
              subtitle={sura ? null : [typeOf(file), ...file.subjects.slice(0, 2)].join(", ")}
              trailing={<ChevronGlyph aria-hidden />}
              live={file.id === playing}
            />
          </li>
        );
      })}
    </List>
  );
}
