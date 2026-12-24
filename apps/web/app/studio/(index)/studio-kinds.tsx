import { CardLink, CardTitle, HistoryGlyph } from "@ws/ui";
import { GLYPHS } from "../../../components/studio/shelf-glyphs";
import { RECENT, recentHref, type Shelf, shelfHref, shelves } from "../../../lib/studio";
import { CardsNav } from "../cards-past";
import "./studio-kinds.css";

/**
 * The newest and each shelf as compact cards, a glyph and a name on the one card surface, so what is
 * read is the words: three across on a phone, and all in one row where there is room. The newest is
 * there once there are shelves to be newest of.
 */
export function StudioKinds({ shelves: held }: { shelves: Shelf[] }) {
  const kinds = [
    ...(held.length > 1
      ? [{ key: "recent", name: RECENT, href: recentHref(), Glyph: HistoryGlyph }]
      : []),
    ...held.map((shelf) => ({
      key: shelf,
      name: shelves[shelf],
      href: shelfHref(shelf),
      Glyph: GLYPHS[shelf],
    })),
  ];
  return (
    <CardsNav label="Studio by kind" className="studio-kinds">
      {kinds.map(({ key, name, href, Glyph }) => (
        <CardLink key={key} href={href} className="flex flex-col gap-xs p-sm">
          <Glyph className="size-icon-lg" aria-hidden />
          <CardTitle>{name}</CardTitle>
        </CardLink>
      ))}
    </CardsNav>
  );
}
