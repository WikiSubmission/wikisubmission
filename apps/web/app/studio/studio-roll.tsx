import { focusRing, LinkElement, MusicGlyph, Shelf, Text } from "@ws/ui";
import { DayCover } from "../../components/day-cover";
import { StudioPicture } from "../../components/studio/studio-picture";
import { fileHref, isAudio, isImage, isVideo, lineOf, type StudioFile } from "../../lib/studio";
import "./studio.css";

/**
 * Works in large cards that roll past, each its picture filling the card in the frame the day's
 * card stands in (`DayCover`). A clip moves under the pointer. What has no picture stands on its tone.
 */
export function StudioRoll({ files, label }: { files: StudioFile[]; label: string }) {
  return (
    <Shelf label={label} size="extraLarge" className="studio-roll">
      {files.map((file) => {
        const pictured = !!file.src && (isImage(file) || isVideo(file));
        return (
          <DayCover
            key={file.id}
            chapter={null}
            art={<StudioPicture file={file} shape="cover" />}
            size="fill"
            sizes="(min-width: 768px) 50vw, 85vw" // tokens-allow: a responsive image hint for the browser, not a visual value
            label={file.title}
            shade={pictured}
            mark={isAudio(file) ? <MusicGlyph className="size-icon-lg" /> : null}
          >
            <Text as="h2" font="title">
              {/* The title is the card's press; it covers the card. */}
              <LinkElement href={fileHref(file.id)} className={`day-cover-link ${focusRing}`}>
                {file.title}
              </LinkElement>
            </Text>
            <Text font="subhead" color="secondary">
              {lineOf(file)}
            </Text>
          </DayCover>
        );
      })}
    </Shelf>
  );
}
