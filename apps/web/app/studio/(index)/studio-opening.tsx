import { ArrowGlyph, ButtonLink, cn, focusRing, LinkElement, Text } from "@ws/ui";
import { Mark } from "../../../components/mark";
import { StudioPicture } from "../../../components/studio/studio-picture";
import {
  albumHref,
  fileHref,
  isImage,
  isShare,
  isVideo,
  OPENING_ID,
  type StudioItem,
  TERMS_HREF,
} from "../../../lib/studio";
import { GLYPHS } from "./studio-kinds";
import "./studio-opening.css";

/** How many the collage is composed of, and the shapes after it. */
const PIECES = 9;
const SHAPES = 7;

/**
 * The works the front opens with, taken in turn from each medium so no one kind fills it. A share
 * is never among them, since nothing is asked of how it looks. With too few for a collage there
 * is none, and with too few left for the shapes there are none.
 */
export function openingOf(newest: readonly StudioItem[]) {
  const seen = newest.filter(({ file }) => file.src && (isImage(file) || isVideo(file)));
  const kinds = new Map<string, StudioItem[]>();
  for (const item of seen)
    if (!isShare(item.file))
      kinds.set(item.file.medium, [...(kinds.get(item.file.medium) ?? []), item]);
  const most = Math.max(0, ...[...kinds.values()].map((k) => k.length));
  const mixed = Array.from({ length: most }, (_, i) =>
    [...kinds.values()].flatMap((k) => k[i] ?? []),
  ).flat();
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
  pieces: StudioItem[];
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
  if (!pieces.length) return <div id={OPENING_ID}>{name}</div>;
  return (
    <div id={OPENING_ID} className="studio-opening">
      <div className="studio-hold">
        {name}
        <div className="studio-stage">
          {pieces.map((item) => (
            <Piece key={item.file.id} item={item} className="studio-piece" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function StudioShapes({ items }: { items: StudioItem[] }) {
  return (
    <div className="studio-shapes">
      {items.map((item) => (
        <Piece key={item.file.id} item={item} className="studio-shape" />
      ))}
    </div>
  );
}

function Piece({ item: { file, album }, className }: { item: StudioItem; className: string }) {
  return (
    <LinkElement
      href={album ? albumHref(album.id) : fileHref(file.id)}
      aria-label={album?.title ?? file.title}
      className={cn(className, focusRing)}
    >
      <StudioPicture file={file} shape="cover" />
    </LinkElement>
  );
}
