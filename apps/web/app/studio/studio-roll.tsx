import { focusRing, LinkElement, Shelf, Text } from "@ws/ui";
import { DayCover } from "../../components/day-cover";
import { AlbumPicture } from "../../components/studio/album-picture";
import { natureMark } from "../../components/studio/nature-mark";
import { StudioPicture } from "../../components/studio/studio-picture";
import {
  albumHref,
  countOf,
  fileHref,
  isImage,
  isVideo,
  lineOf,
  type StudioThing,
} from "../../lib/studio";
import "./studio.css";

/**
 * Works in large cards that roll past, each its picture filling the card in the frame the day's
 * card stands in (`DayCover`). A clip moves under the pointer. What has no picture stands on its tone.
 */
export function StudioRoll({ things, label }: { things: StudioThing[]; label: string }) {
  return (
    <Shelf label={label} size="extraLarge" className="studio-roll">
      {things.map(({ file, album }) => {
        const { id, title } = file ?? album;
        const pictured = file ? !!file.src && (isImage(file) || isVideo(file)) : !!album.picture;
        return (
          <DayCover
            key={id}
            chapter={null}
            art={
              file ? (
                <StudioPicture file={file} shape="cover" />
              ) : (
                <AlbumPicture album={album} shape="cover" />
              )
            }
            size="fill"
            sizes="(min-width: 768px) 50vw, 85vw" // tokens-allow: a responsive image hint for the browser, not a visual value
            label={title}
            shade={pictured}
            kind={natureMark(file ? [file] : album.firsts)}
          >
            <Text as="h2" font="title">
              {/* The title is the card's press; it covers the card. */}
              <LinkElement
                href={file ? fileHref(file) : albumHref(album)}
                className={`day-cover-link ${focusRing}`}
              >
                {title}
              </LinkElement>
            </Text>
            <Text font="subhead" color="secondary">
              {file ? lineOf(file) : countOf(album.firsts, album.pieces)}
            </Text>
          </DayCover>
        );
      })}
    </Shelf>
  );
}
