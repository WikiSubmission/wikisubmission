import {
  ArrowGlyph,
  Backdrop,
  ButtonLink,
  cn,
  focusRing,
  GridGlyph,
  HStack,
  Lede,
  LinkElement,
  Text,
} from "@ws/ui";
import { Mark } from "../../../components/mark";
import { GLYPHS, STUDIO_GLYPHS } from "../../../components/studio/shelf-glyphs";
import { StudioPicture } from "../../../components/studio/studio-picture";
import {
  BROWSE_HREF,
  fileHref,
  inTurns,
  isImage,
  isVideo,
  type StudioFile,
  TERMS_HREF,
} from "../../../lib/studio";
import { StudioSearchField } from "../studio-search";
import "./studio-opening.css";

/** How many the collage is composed of. */
const PIECES = 9;

/** Show a full collage or just the name. */
export function openingOf(newest: readonly StudioFile[]) {
  const mixed = inTurns(newest.filter((file) => file.src && (isImage(file) || isVideo(file))));
  return mixed.length >= PIECES ? mixed.slice(0, PIECES) : [];
}

/** How many the search's prompt types out, and the longest that fits it on a phone. */
const SAMPLES = 12;
const SAMPLE_LONGEST = 18;

/** Words the search finds something by: what the newest works show, one from each. */
export const samplesOf = (newest: readonly StudioFile[]) =>
  [...new Set(newest.flatMap((file) => file.subjects.slice(0, 1)))]
    .filter((s) => s.length <= SAMPLE_LONGEST)
    .slice(0, SAMPLES);

/** Studio's name with works around it, which come together as the page scrolls. */
export function StudioOpening({
  title,
  lede,
  samples,
  browse,
  pieces,
}: {
  title: string;
  lede: string;
  samples: readonly string[];
  /** There are cards beneath to go to. */
  browse: boolean;
  pieces: StudioFile[];
}) {
  const name = (
    <div className="studio-name">
      {STUDIO_GLYPHS.map((medium) => {
        const Glyph = GLYPHS[medium];
        return <Glyph key={medium} color="secondary" className="studio-glyph" aria-hidden />;
      })}
      <Mark size={112} priority />
      <Text as="h1" font="display">
        {title}
      </Text>
      <Lede>{lede}</Lede>
      <StudioSearchField samples={samples} />
      <HStack spacing="sm" wrap className="justify-center">
        {browse ? (
          <ButtonLink href={BROWSE_HREF} variant="primary" size="large">
            <GridGlyph aria-hidden />
            Explore
            <ArrowGlyph direction="down" />
          </ButtonLink>
        ) : null}
        <ButtonLink href={TERMS_HREF} variant="glass" size="large">
          Terms of use
          <ArrowGlyph />
        </ButtonLink>
      </HStack>
    </div>
  );
  if (!pieces.length)
    return (
      <div className="studio-hold">
        <Backdrop kind="canopy" />
        {name}
      </div>
    );
  return (
    <div className="studio-opening">
      <div className="studio-hold">
        <Backdrop kind="canopy" />
        {name}
        <div className="studio-stage">
          {pieces.map((file) => (
            <LinkElement
              key={file.id}
              href={fileHref(file)}
              aria-label={file.title}
              className={cn("studio-piece", focusRing)}
            >
              <StudioPicture file={file} shape="cover" eager />
            </LinkElement>
          ))}
        </div>
      </div>
    </div>
  );
}
