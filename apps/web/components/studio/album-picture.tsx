import type { StudioAlbum } from "../../lib/studio";
import { type PictureShape, StudioPicture } from "./studio-picture";
import "./album-picture.css";

/** An album as its card shows it: its first four together, or its first where it has fewer. */
export function AlbumPicture({
  album,
  shape = "square",
}: {
  album: StudioAlbum;
  shape?: PictureShape;
}) {
  const [first] = album.firsts;
  if (!first) return null;
  if (album.firsts.length < 4) return <StudioPicture file={first} shape={shape} />;
  return (
    <span className="album-picture" data-shape={shape}>
      {album.firsts.slice(0, 4).map((file) => (
        <StudioPicture key={file.id} file={file} shape="cover" />
      ))}
    </span>
  );
}
