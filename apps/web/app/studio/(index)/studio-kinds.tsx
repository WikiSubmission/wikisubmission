import { MediaTile, Shelf as Row } from "@ws/ui";
import { GLYPHS } from "../../../components/studio/shelf-glyphs";
import { type Shelf, shelfHref, shelves } from "../../../lib/studio";

/**
 * Each category as a tile the shape of a subject's, its glyph alone on the one card surface in place
 * of a picture, so what is read is the words.
 */
export function StudioKinds({ shelves: held }: { shelves: Shelf[] }) {
  return (
    <Row label="Categories">
      {held.map((shelf) => {
        const Glyph = GLYPHS[shelf];
        return (
          <MediaTile
            key={shelf}
            href={shelfHref(shelf)}
            artwork={
              <span className="card-surface flex aspect-video w-full items-center justify-center rounded-card">
                <Glyph className="size-xl" aria-hidden />
              </span>
            }
            title={shelves[shelf]}
          />
        );
      })}
    </Row>
  );
}
