import { cn, MediaTile, Shelf as Row } from "@ws/ui";
import type { ComponentType } from "react";
import { GLYPHS } from "../../../components/studio/shelf-glyphs";
import { SHAPE } from "../../../components/studio/studio-shape";
import { type Shelf, shelfHref, shelves } from "../../../lib/studio";

/**
 * Each category as a wide tile, its glyph alone on the one card surface in place
 * of a picture, so what is read is the words.
 */
export function StudioKinds({ shelves: held }: { shelves: Shelf[] }) {
  return (
    <Row label="Categories">
      {held.map((shelf) => (
        <KindTile
          key={shelf}
          href={shelfHref(shelf)}
          title={shelves[shelf]}
          Glyph={GLYPHS[shelf]}
        />
      ))}
    </Row>
  );
}

/** A tile that opens a list, by its glyph. */
export const KindTile = ({
  href,
  title,
  Glyph,
  shape = "wide",
}: {
  href: string;
  title: string;
  /** The shape of the pictures it stands among. */
  shape?: "wide" | "square";
  Glyph: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}) => (
  <MediaTile
    href={href}
    artwork={
      <span className={cn("card-surface flex items-center justify-center", SHAPE[shape])}>
        <Glyph className="size-xl" aria-hidden />
      </span>
    }
    title={title}
  />
);
