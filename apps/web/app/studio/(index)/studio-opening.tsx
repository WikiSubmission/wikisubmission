import { ArrowGlyph, ButtonLink, Text } from "@ws/ui";
import { Mark } from "../../../components/mark";
import { GLYPHS } from "../../../components/studio/shelf-glyphs";
import { StudioPiece } from "../../../components/studio/studio-shapes";
import {
  inTurns,
  isImage,
  isVideo,
  SHAPES,
  type StudioFile,
  TERMS_HREF,
} from "../../../lib/studio";
import "./studio-opening.css";

/** How many the collage is composed of. */
const PIECES = 9;

/**
 * The works the front opens with, taken in turn from each medium so no one kind fills it, and the
 * shapes after them. With too few for a collage there is none, and with too few left for the
 * shapes there are none.
 */
export function openingOf(newest: readonly StudioFile[]) {
  const mixed = inTurns(newest.filter((file) => file.src && (isImage(file) || isVideo(file))));
  const pieces = mixed.length >= PIECES ? mixed.slice(0, PIECES) : [];
  const rest = mixed.slice(PIECES, PIECES + SHAPES);
  return { pieces, shapes: rest.length === SHAPES ? rest : [] };
}

/** What stands scattered about the name: a glyph for each medium. */
const HELD = ["music", "footage", "photo", "sound", "graphic", "template"] as const;

/** Studio's name with works around it, which come together as the page scrolls. */
export function StudioOpening({
  title,
  lede,
  pieces,
}: {
  title: string;
  lede: string;
  pieces: StudioFile[];
}) {
  const name = (
    <div className="studio-name">
      {HELD.map((medium) => {
        const Glyph = GLYPHS[medium];
        return <Glyph key={medium} color="secondary" className="studio-glyph" aria-hidden />;
      })}
      <Mark size={112} priority />
      <Text as="h1" font="display">
        {title}
      </Text>
      <Text font="heading" weight="light" color="secondary">
        {lede}
      </Text>
      <ButtonLink href={TERMS_HREF} variant="glass" size="large" className="mt-xs">
        Terms of use
        <ArrowGlyph />
      </ButtonLink>
    </div>
  );
  if (!pieces.length) return name;
  return (
    <div className="studio-opening">
      <div className="studio-hold">
        {name}
        <div className="studio-stage">
          {pieces.map((file) => (
            <StudioPiece key={file.id} file={file} className="studio-piece" />
          ))}
        </div>
      </div>
    </div>
  );
}
