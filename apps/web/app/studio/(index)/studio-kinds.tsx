import { CardLink, CardTitle } from "@ws/ui";
import { GLYPHS } from "../../../components/studio/shelf-glyphs";
import { type Shelf, shelfHref, shelves } from "../../../lib/studio";
import { CardsNav } from "../cards-past";
import "./studio-kinds.css";

/**
 * Each shelf as a compact card, a glyph and a name on the one card surface, so what is read is the
 * words: three across on a phone, and all in one row where there is room.
 */
export function StudioKinds({ shelves: held }: { shelves: Shelf[] }) {
  return (
    <CardsNav label="Studio by kind" className="studio-kinds">
      {held.map((shelf) => {
        const Glyph = GLYPHS[shelf];
        return (
          <CardLink key={shelf} href={shelfHref(shelf)} className="flex flex-col gap-xs p-sm">
            <Glyph className="size-icon-lg" aria-hidden />
            <CardTitle>{shelves[shelf]}</CardTitle>
          </CardLink>
        );
      })}
    </CardsNav>
  );
}
