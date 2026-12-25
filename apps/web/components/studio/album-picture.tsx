import { Artwork } from "@ws/ui";
import type { StudioAlbum } from "../../lib/studio";
import { StudioPicture } from "./studio-picture";
import { type PictureShape, SHAPE } from "./studio-shape";
import "./album-picture.css";

/** An album as its card shows it: its own picture, or its first four together, or its first where it has fewer. */
export function AlbumPicture({
  album,
  shape = "square",
  marked = false,
}: {
  album: Pick<StudioAlbum, "id" | "firsts" | "picture">;
  shape?: PictureShape;
  /** Its tile says what it holds (`natureMark`). */
  marked?: boolean;
}) {
  const [first] = album.firsts;
  if (album.picture)
    return <Artwork src={album.picture} seed={album.id} size="fill" className={SHAPE[shape]} />;
  if (!first) return null;
  // Four in a row's small picture would be specks.
  if (album.firsts.length < 4 || shape === "row")
    return <StudioPicture file={first} shape={shape} marked={marked} />;
  return (
    <span className="album-picture" data-shape={shape}>
      {album.firsts.slice(0, 4).map((file) => (
        <StudioPicture key={file.id} file={file} shape="cover" />
      ))}
    </span>
  );
}
