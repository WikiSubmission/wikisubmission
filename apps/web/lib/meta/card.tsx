import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { designTokens } from "@ws/tokens";
import { BAND, backdropSvg, bandShade, meanLight } from "@ws/ui";
import sharp from "sharp";
import { RENDERS, type Sizes, suite } from "../devices";
import { CARD_SIZE } from "./card-spec";
import { publicBytes } from "./public-fetch";
import { NOTE_PATH, standInArtwork } from "./track-art";

/*
 * The link preview's picture, every card in color so it stands out in a feed, light or dark: the
 * mark with the site's name beside it at the leading top, and the words large at the leading foot,
 * the name semibold and tracked tight with its line under it in the regular weight, read at a
 * glance in a feed's small preview.
 *
 * - A page with a painted cover (the Quran, a sura, a verse of it, an appendix, the introduction)
 *   takes the painting's own light as its ground, the painting melted out of focus and dimmed, with
 *   the painting itself on the trailing side, cut cleanly at a poster's rounded edge, its number at
 *   the foot.
 * - A track or an artist is set the same way, its artwork square on the trailing side: its cover, or
 *   the note on its tone that stands in for one where it plays. Music itself is a wall of them.
 * - A file in Studio is set so too, a poster where it stands taller than it is wide. Studio, each of
 *   its shelves and a collection are walls of their own works.
 * - Any other page is plain: the page's deepest tone with the meridians across it, and its words
 *   alone, the area named above the title where the title does not say it.
 * - The site's own card is a wall of the book's paintings leaning off the trailing edge, its
 *   tagline before them.
 * - The Apps card is the app's devices over the meridians, on the page's deepest tone.
 * - A community with a photograph is the photograph itself, filling the card, its name at the foot
 *   in white.
 *
 * Satori takes inline styles in pixels and cannot reach the system faces, so the sizes are the
 * card's own grid and the face is Inter (the design system's written exception for the card). A
 * verse sets in it at the regular weight, as the reader's Verses mode sets the translation. The card carries no Arabic: Satori's shaper recurses without
 * end on Arabic ligatures (Amiri Quran, Amiri and Noto Naskh alike, next 16.3) and the request
 * dies.
 */

/** The card's colors, from the dark appearance: a preview stands out on a feed's light or dark. */
const color = (name: keyof typeof designTokens.color) => designTokens.color[name].dark;

export interface CardContent {
  /**
   * The place above the title: "Sura 2", or the book a document is part of. None for the site's
   * own card.
   */
  kicker?: string;
  title: string;
  /** A verse, an opening sentence, a summary, or a sura's count ("286 verses"). */
  line?: string;
  /** The site's own card: its tagline before a wall of the book's paintings (`wall`). */
  site?: boolean;
  /** The book's paintings the site's own card leans against its trailing edge (`wallPictures`). */
  wall?: Wall | undefined;
  /** The page's cover as the card draws it (`coverPicture`): the poster and the light it casts. */
  picture?: Cover | undefined;
  /** The picture lies on others: a collection's, where they are too few for a wall. */
  piled?: boolean;
  /** The number on the painting's foot: a sura's, a verse's key, an appendix's. */
  figure?: string | undefined;
  /** The app's devices as the card draws them (`devicesPicture`), on the trailing side, larger. */
  devices?: string | undefined;
  /** The title is scripture, set at the regular weight as the verse it is rather than as a heading. */
  quote?: boolean;
  /**
   * A photograph of the place (a community's, `photoPicture`) that fills the whole card, its
   * title and line in white at its foot over a shade, as the place's own page heads itself.
   */
  photo?: Photo | undefined;
  /** What a photographed place is, as a pill above its name: "Community". */
  badge?: string | undefined;
  /** One of Music's cards: a note at the top trailing corner, across from the mark. */
  note?: boolean;
}

/** The subsets the card's languages need (CARD_TRANSLATIONS). */
const SUBSETS = ["latin", "latin-ext", "cyrillic"] as const;
const FACES = SUBSETS.flatMap((subset) =>
  ([300, 400, 500, 600, 700] as const).map((weight) => ({ subset, weight })),
);
const file = (f: (typeof FACES)[number]) =>
  `node_modules/@fontsource/inter/files/inter-${f.subset}-${f.weight}-normal.woff`;

/**
 * The files the card needs, read once per server process. They are traced into the standalone
 * build by `outputFileTracingIncludes` in next.config.ts, which names the same files.
 */
/** The size the card draws the mark at, the drawing's own proportion (638 by 668). */
const MARK_SIZE = { width: 44, height: 46 };

export const CARD_FILES = {
  faces: FACES.map(file),
  /** The mark for a dark ground, which every card is. */
  mark: "../../packages/ui/assets/logo-dark.png",
};

/**
 * The mark at the very pixels the card draws it at, scaled down once here with a proper filter:
 * drawn from the whole drawing, the card's renderer sampled it to grain. The tree's strokes are
 * half clear, so on a colored card they took its hue; their cover is firmed (a curve on the alpha)
 * so the tree reads white on any ground, and a touch of sharpening keeps the pencil's lines.
 */
async function cardMark(drawing: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(drawing)
    .resize(MARK_SIZE.width, MARK_SIZE.height, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: "lanczos3",
    })
    .sharpen({ sigma: 0.5 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += 4) {
    data[i] = Math.round(255 * ((data[i] ?? 0) / 255) ** MARK_FIRMING);
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png()
    .toBuffer();
}

/** How far the mark's half-clear strokes are firmed: the power on their cover, under 1. */
const MARK_FIRMING = 0.55;

let assets: ReturnType<typeof load> | null = null;
async function load() {
  // The paths are listed for tracing in next.config.ts, so the bundler need not follow this one.
  const read = (path: string) => readFile(join(/*turbopackIgnore: true*/ process.cwd(), path));
  const [mark, ...faces] = await Promise.all([
    read(CARD_FILES.mark),
    ...CARD_FILES.faces.map(read),
  ]);
  return {
    // One family per subset: Satori takes a glyph from the next family on the list when the
    // first lacks it, which is how a Turkish or Russian title finds its letters.
    fonts: FACES.map((f, i) => ({
      name: `Sans ${f.subset}`,
      data: faces[i] as Buffer,
      weight: f.weight,
      style: "normal" as const,
    })),
    mark: `data:image/png;base64,${(await cardMark(mark as Buffer)).toString("base64")}`,
  };
}
const SANS = SUBSETS.map((s) => `"Sans ${s}"`).join(", ");

const jpegUri = (jpeg: Buffer) => `data:image/jpeg;base64,${jpeg.toString("base64")}`;
const coverFile = (visual: string) =>
  readFile(
    join(
      /*turbopackIgnore: true*/ process.cwd(),
      `../../packages/ui/assets/covers/cover-${visual}-1200x1600.webp`,
    ),
  );
/**
 * A painting melted into light, for a card's ground: the painting across the card, far out of
 * focus and dimmed, so the card takes the painting's own colors and white words read on them.
 * Drawn small, since nothing in it is finer than its blur, and stretched by the card.
 */
const castLight = (webp: Buffer) =>
  sharp(webp)
    .resize(CARD_SIZE.width / 2, CARD_SIZE.height / 2, { fit: "cover" })
    .blur(55)
    .modulate({ brightness: 0.46, saturation: 1.15 })
    .jpeg({ quality: 80 })
    .toBuffer();

/**
 * A page's cover as the card draws it: the poster, and the light it casts across the card. A
 * track's is square, as artwork is.
 */
export type Cover = { src: string; light: string; square?: boolean };
const pictures = new Map<string, Promise<Cover | undefined>>();
/**
 * A page's cover (`cover-<visual>-1200x1600.webp`, as `@ws/ui/covers` maps them) as JPEGs the card
 * can draw, for Satori draws no WebP; undefined where none has been made. Read once per process.
 * The files are traced into the build by next.config.ts.
 */
export function coverPicture(visual: string): Promise<Cover | undefined> {
  let kept = pictures.get(visual);
  if (!kept) {
    kept = coverFile(visual)
      .then(async (webp) => {
        const [poster, light] = await Promise.all([
          sharp(webp)
            .resize(TILE.width * 2, TILE.height * 2, { fit: "cover" })
            .jpeg({ quality: 82 })
            .toBuffer(),
          castLight(webp),
        ]);
        return { src: jpegUri(poster), light: jpegUri(light) };
      })
      .catch(() => undefined);
    pictures.set(visual, kept);
  }
  return kept;
}

/** How long a cover may take to come from Storage before what stands in for it is drawn. */
const ARTWORK_MS = 6_000;
const artworks = new Map<string, Promise<Buffer>>();
/**
 * A track's or an artist's artwork, as large as a card draws it: the picture at its address in the
 * site's own bucket, else what stands in for one, picked by the seed (`standInArtwork`). Kept per
 * address, whose name is new each time a file is replaced, or per `kept`; one that could not be had
 * is asked for again next time.
 */
function artwork({ picture, seed, kept: name, heard, upright }: Artwork): Promise<Buffer> {
  // What stands in for a picture is kept apart, so it is let go of once there is one.
  const key = picture ? name || picture : `none:${seed}:${heard}`;
  const kept = artworks.get(key);
  if (kept) return kept;
  const side = TILE.height * 2;
  const standIn = () => standInArtwork(seed, side, heard);
  const drawn = picture
    ? fetch(picture, { signal: AbortSignal.timeout(ARTWORK_MS) })
        .then(async (answer) => {
          if (!answer.ok) throw new Error(`the artwork answered ${answer.status}`);
          const file = Buffer.from(await answer.arrayBuffer());
          const poster = upright && (await isUpright(file));
          // Turned as a camera says it was held, which is how a browser shows it.
          return sharp(file)
            .rotate()
            .resize(poster ? TILE.width * 2 : side, side, { fit: "cover" })
            .jpeg({ quality: 88 })
            .toBuffer();
        })
        .catch(() => {
          artworks.delete(key);
          return standIn();
        })
    : standIn();
  artworks.set(key, drawn);
  return drawn;
}

/** What a card shows of a track or an artist: its picture, where it has one, and its id. */
export interface Artwork {
  picture: string | null;
  seed: string;
  /** What it is kept under, where its address changes though the picture does not (a signed one). */
  kept?: string;
  /** False where it is seen rather than heard, so what stands in for it carries no note. */
  heard?: boolean;
  /** Let it stand as a poster where the picture is taller than it is wide, rather than cut square. */
  upright?: boolean;
}

/** How much taller than wide a picture is before it stands as a poster. */
const UPRIGHT = 1.15;
async function isUpright(file: Buffer): Promise<boolean> {
  const { width = 1, height = 1, orientation = 1 } = await sharp(file).metadata();
  // Past the fourth orientation the camera was held on its side.
  return (orientation > 4 ? width / height : height / width) > UPRIGHT;
}

/** A work's artwork as a page's cover: the square or the poster, and the light it casts. */
export async function artworkPicture(of: Artwork): Promise<Cover> {
  const file = await artwork(of);
  const [cover, light, poster] = await Promise.all([
    sharp(file).jpeg({ quality: 86 }).toBuffer(),
    castLight(file),
    isUpright(file),
  ]);
  return { src: jpegUri(cover), light: jpegUri(light), ...(poster ? {} : { square: true }) };
}

/*
 * The site's own card's wall: twelve of the book's paintings in four columns, every other column
 * set lower, the whole leaning and running off the trailing edge. Its ground is the light of its
 * first painting.
 */
const WALL = {
  suras: [12, 19, 2, 55, 24, 18, 36, 97, 1, 67, 16, 27],
  columns: 4,
  tile: { width: 190, height: 254, radius: 22 },
  gap: 18,
  /** How far every other column drops. */
  drop: 70,
  left: 560,
  top: -150,
  lean: -8,
} as const;
/** A wall of squares, set as the paintings are: the newest tracks' artwork, or Studio's works. */
const SQUARE_WALL = { ...WALL, tile: { width: 212, height: 212, radius: 22 }, top: -110 } as const;
/** The wall's places, those in clear view first: the leading ones fade and the outer ones are cut. */
const SEEN = [5, 6, 9, 10, 1, 2, 13, 14, 4, 8, 7, 11, 3, 0, 12, 15] as const;
/** How many works fill a wall of squares. */
export const WALL_COUNT = SEEN.length;
/** A wall's pictures, in order, the light behind them, and how they are set. */
export type Wall = { tiles: string[]; light: string; set: typeof WALL | typeof SQUARE_WALL };
let wall: Promise<Wall | undefined> | null = null;
/** The wall's paintings as JPEGs the card can draw. Read once per process. */
export function wallPictures(): Promise<Wall | undefined> {
  wall ??= (async () => {
    const files = await Promise.all(WALL.suras.map((n) => coverFile(`sura-${n}`)));
    const [light, ...tiles] = await Promise.all([
      castLight(files[0] as Buffer),
      ...files.map((webp) =>
        sharp(webp)
          .resize(WALL.tile.width * 2, WALL.tile.height * 2, { fit: "cover" })
          .jpeg({ quality: 82 })
          .toBuffer(),
      ),
    ]);
    return { tiles: tiles.map(jpegUri), light: jpegUri(light), set: WALL };
  })().catch(() => {
    wall = null;
    return undefined;
  });
  return wall;
}

/**
 * A wall of works' artwork, the first of them where they are seen best: Music's tracks, or a shelf
 * or a collection of Studio's. They are squares, or posters where most of them stand upright, which
 * takes fewer to fill. Undefined with too few.
 */
export async function artworkWall(works: readonly Artwork[]): Promise<Wall | undefined> {
  if (works.length < WALL.suras.length) return undefined;
  const all = await Promise.all(works.slice(0, WALL_COUNT).map(artwork));
  const upright = await Promise.all(all.map(isUpright));
  const posters = upright.filter(Boolean).length > all.length / 2;
  const places = posters ? SEEN.filter((place) => place < WALL.suras.length) : SEEN;
  if (all.length < places.length) return undefined;
  const files = all.slice(0, places.length);
  const set = posters ? WALL : SQUARE_WALL;
  const { width, height } = set.tile;
  const [light, ...tiles] = await Promise.all([
    castLight(files[0] as Buffer),
    ...files.map((file) =>
      sharp(file)
        .resize(width * 2, height * 2)
        .jpeg({ quality: 82 })
        .toBuffer(),
    ),
  ]);
  const placed: string[] = [];
  for (const [i, place] of places.entries()) placed[place] = jpegUri(tiles[i] as Buffer);
  return { tiles: placed, light: jpegUri(light), set };
}

/**
 * A place's photograph as the card draws it, with how light it is where the mark stands at its head
 * and where its words stand at its foot, which set how deep its shade is there.
 */
export type Photo = { src: string; head: number; foot: number };
/** Where the words stand on the card, as shares of its width and height: the pill, name and region. */
const WORDS = { x: [0, 0.65], y: [0.4, 1] } as const;
/** Where the mark stands at its head. */
const MARK = { x: [0, 0.2], y: [0, BAND] } as const;

/**
 * How light a part of a photograph is where words cross it: the mean of its lightest tenth, since a
 * name over dark water and a bright patch of sky is lost on the sky, which an average hides.
 */
function lightUnder(
  rgba: Uint8Array,
  width: number,
  height: number,
  { x, y }: { x: readonly [number, number]; y: readonly [number, number] },
): number {
  const lights: number[] = [];
  for (let row = Math.floor(y[0] * height); row < Math.ceil(y[1] * height); row++)
    for (let col = Math.floor(x[0] * width); col < Math.ceil(x[1] * width); col++) {
      const at = (row * width + col) * 4;
      lights.push(meanLight(rgba.subarray(at, at + 4)));
    }
  lights.sort((a, b) => b - a);
  const lightest = lights.slice(0, Math.max(1, Math.round(lights.length / 10)));
  return lightest.reduce((sum, l) => sum + l, 0) / lightest.length;
}

const photos = new Map<string, Promise<Photo | undefined>>();
/** How long a place's photograph may take, and how large it may be, before the card goes without. */
const PHOTO_MS = 6_000;
const PHOTO_BYTES = 12 * 1024 * 1024;
/**
 * A place's photograph (a community's `image_url`) as a JPEG the card can draw, filling the card at
 * twice its scale, for Satori draws no WebP and a link may be any format; undefined where it cannot
 * be had in time or is past the size a photograph should be. The address is one a contributor
 * typed, so it is read as a public file alone (`publicBytes`): a name over https, never an address
 * inside the host's network, and no redirect followed.
 * Kept per address for the process, so a card asked again is drawn from memory.
 */
export function photoPicture(address: string): Promise<Photo | undefined> {
  let kept = photos.get(address);
  if (!kept) {
    kept = (async () => {
      const bytes = await publicBytes(address, { ms: PHOTO_MS, bytes: PHOTO_BYTES });
      if (!bytes) return undefined;
      const [jpeg, small] = await Promise.all([
        sharp(bytes)
          .resize(CARD_SIZE.width * 2, CARD_SIZE.height * 2, { fit: "cover" })
          .jpeg({ quality: 82 })
          .toBuffer(),
        // The card's crop, small, read pixel by pixel for its light, as the site's tile reads its own.
        sharp(bytes)
          .resize(48, Math.round((48 * CARD_SIZE.height) / CARD_SIZE.width), { fit: "cover" })
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true }),
      ]);
      const { width, height } = small.info;
      return {
        src: jpegUri(jpeg),
        head: lightUnder(small.data, width, height, MARK),
        foot: lightUnder(small.data, width, height, WORDS),
      };
    })().catch(() => undefined);
    // A photograph that could not be had is asked for again next time, not kept as missing.
    void kept.then((photo) => {
      if (!photo) photos.delete(address);
    });
    photos.set(address, kept);
  }
  return kept;
}

/*
 * The app's devices on the card: the hero's suite, at the trailing side and wider than a poster,
 * centered on the card's height. Drawn at twice the card's scale.
 */
const DEVICES = { left: 560, width: 600 };

let devices: Promise<string | undefined> | null = null;
/**
 * The suite (`lib/devices.ts`) composed from its renders into one PNG the card can draw, for
 * Satori draws no WebP. Read once per process; the files are traced into the build by
 * next.config.ts.
 */
export function devicesPicture(): Promise<string | undefined> {
  devices ??= (async () => {
    const files = Object.fromEntries(
      await Promise.all(
        RENDERS.map(async (r) => {
          const file = await readFile(
            join(/*turbopackIgnore: true*/ process.cwd(), `components/renders/${r}.webp`),
          );
          const { width = 1, height = 1 } = await sharp(file).metadata();
          return [r, { file, width, height }] as const;
        }),
      ),
    ) as Record<keyof Sizes, { file: Buffer; width: number; height: number }>;
    const { grid, items } = suite(files);
    const scale = (DEVICES.width * 2) / grid.w;
    const layers = await Promise.all(
      items.map(async (item) => ({
        input: await sharp(files[item.render].file)
          .resize(Math.round(item.w * scale))
          .png()
          .toBuffer(),
        left: Math.round(item.x * scale),
        top: Math.max(0, Math.round(item.y * scale)),
      })),
    );
    const png = await sharp({
      create: {
        width: Math.round(grid.w * scale),
        height: Math.round(grid.h * scale),
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite(layers)
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  })().catch(() => {
    devices = null;
    return undefined;
  });
  return devices;
}

/** The devices at the trailing side, as wide as `DEVICES`, centered on the card's height. */
function Devices({ src }: { src: string }) {
  const { width, height } = pictureSize(src);
  const shown = { width: DEVICES.width, height: Math.round((DEVICES.width * height) / width) };
  return (
    // biome-ignore lint/performance/noImgElement: Satori draws a plain img, not next/image
    <img
      src={src}
      width={shown.width}
      height={shown.height}
      alt=""
      style={{
        position: "absolute",
        left: DEVICES.left,
        top: Math.round((CARD_SIZE.height - shown.height) / 2),
      }}
    />
  );
}

/** A PNG data address's size, from its header. */
function pictureSize(src: string) {
  const head = Buffer.from(src.slice(src.indexOf(",") + 1, src.indexOf(",") + 45), "base64");
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

/**
 * A drawn card as the JPEG the route sends. Satori draws a PNG, and a card of paintings is close to
 * a megabyte as one, past what some chat apps will fetch for a preview; as a JPEG it is a fraction
 * of that. Every card goes the same way, so a page's head names one type. The color is kept at
 * full resolution, so the words' edges stay clean on a tone.
 */
export const cardJpeg = (png: ArrayBuffer) =>
  sharp(Buffer.from(png))
    .jpeg({ quality: 90, chromaSubsampling: "4:4:4", mozjpeg: true })
    .toBuffer();

export const cardAssets = () => {
  assets ??= load().catch((error: unknown) => {
    assets = null;
    throw error;
  });
  return assets;
};

/*
 * The card's grid, in Satori's pixels on the 1200 by 630 card. The painting's corner is the card
 * radius (20) at the scale the painting is drawn, as the site's posters round theirs.
 */
const EDGE = 64;
const TILE = { width: 400, height: CARD_SIZE.height - EDGE * 2, radius: 44, pad: 36 };
const WHITE = designTokens.color["accent-ink"].light;
/** Every card's name: semibold, tracked tight. */
const TIGHT = "-0.03em";

/** Shorter titles set larger, so a sura's name fills its room and a long one keeps to three lines. */
const titleSize = (title: string, quote: boolean) => {
  if (quote) return title.length > 150 ? 34 : title.length > 90 ? 40 : 46;
  return title.length > 40 ? 64 : title.length > 22 ? 76 : 88;
};

/** The words' room beside a square: narrower than beside a poster. */
const BESIDE_SQUARE = CARD_SIZE.width - EDGE * 3 - TILE.height;
/** A letter's width in the title's face, as a share of its size, on the wide side. */
const LETTER = 0.56;
/**
 * A title beside a square, a step smaller, and never so large that its longest word is wider than
 * the room: a word does not break, so it would run under the artwork.
 */
const titleBesideSquare = (title: string) =>
  fitted(title, title.length > 36 ? 52 : title.length > 22 ? 64 : 80, BESIDE_SQUARE);
/** A size for a title, or less where its longest word is wider than its room at that size. */
function fitted(title: string, size: number, room: number) {
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  return Math.min(size, Math.floor(room / (longest * LETTER)));
}

/** The line under a title, and the kicker over it, at the size a feed's preview still reads. */
const LINE = 32;
const KICKER = 28;
/** The line beside a square, where a track's artist, year and genre keep to one. */
const LINE_BESIDE_SQUARE = 28;

/** The mark with the site's name beside it, at the leading top of every card. */
function Brand({ mark, ink }: { mark: string; ink: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      {/* biome-ignore lint/performance/noImgElement: Satori draws a plain img, not next/image */}
      <img src={mark} width={MARK_SIZE.width} height={MARK_SIZE.height} alt="" />
      <div style={{ fontSize: 30, fontWeight: 600, letterSpacing: "-0.02em", color: ink }}>
        WikiSubmission
      </div>
    </div>
  );
}

/** Music's note, the drawing the site's `MusicGlyph` shows, as tall as the mark. */
function Note({ ink }: { ink: string }) {
  return (
    <svg
      width={MARK_SIZE.height}
      height={MARK_SIZE.height}
      viewBox="0 0 24 24"
      fill="none"
      stroke={ink}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      // Level with the mark, at the card's own trailing edge: the words stop short of it.
      style={{ position: "absolute", top: EDGE, right: EDGE }}
    >
      <path d={NOTE_PATH} />
    </svg>
  );
}

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const line = color("veil-line");

/** The meridians across the whole card, behind the app's devices. */
function Backdrop() {
  return (
    // biome-ignore lint/performance/noImgElement: Satori draws a plain img, not next/image
    <img
      src={svgUri(backdropSvg("meridians", line, CARD_SIZE.width, CARD_SIZE.height))}
      width={CARD_SIZE.width}
      height={CARD_SIZE.height}
      alt=""
      style={{ position: "absolute", top: 0, left: 0 }}
    />
  );
}

/** A layer over the whole card. */
const COVER = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

/** The words of a card on a colored ground: white, the lines about the name a step softer. */
const SOFT = { line: 0.88, kicker: 0.8 } as const;

/**
 * What a card says, at the leading foot: what it is above, small, then its name, then its line.
 * On the page's black the lines about the name take the second and third inks; on a colored
 * ground (`onColor`) they are the name's white, a step softer.
 */
function Words({ content, onColor }: { content: CardContent; onColor: boolean }) {
  const { kicker, title, line: text, quote = false } = content;
  const besideSquare = content.picture?.square;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {kicker ? (
        <div
          style={{
            fontSize: KICKER,
            fontWeight: 400,
            marginBottom: 2,
            ...(onColor ? { opacity: SOFT.kicker } : { color: color("ink-3") }),
          }}
        >
          {kicker}
        </div>
      ) : null}
      <div
        style={{
          display: "block",
          fontSize: besideSquare
            ? titleBesideSquare(title)
            : content.wall
              ? fitted(title, titleSize(title, quote), BESIDE_WALL.words)
              : titleSize(title, quote),
          fontWeight: quote ? 400 : 600,
          letterSpacing: quote ? "0" : TIGHT,
          lineHeight: quote ? 1.4 : 1.05,
          lineClamp: quote ? 7 : 3,
        }}
      >
        {title}
      </div>
      {text ? (
        <div
          style={{
            display: "block",
            fontSize: besideSquare ? LINE_BESIDE_SQUARE : LINE,
            fontWeight: 400,
            lineHeight: 1.35,
            lineClamp: 3,
            ...(onColor ? { opacity: SOFT.line } : { color: color("ink-2") }),
          }}
        >
          {text}
        </div>
      ) : null}
    </div>
  );
}

/** The mark at the leading top and the words at the leading foot, as every card sets them. */
function Column({
  content,
  mark,
  onColor,
  width,
}: {
  content: CardContent;
  mark: string;
  onColor: boolean;
  /** How wide the words may run, where a figure stands beside them; the room left otherwise. */
  width?: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        ...(width ? { width } : { flex: 1 }),
      }}
    >
      <Brand mark={mark} ink={onColor ? WHITE : color("ink-1")} />
      <Words content={content} onColor={onColor} />
    </div>
  );
}

/** A card's own frame: the whole card, padded to its edge, its words in white. */
const frame = (ground: string) =>
  ({
    width: "100%",
    height: "100%",
    display: "flex",
    position: "relative",
    padding: EDGE,
    backgroundColor: ground,
    color: WHITE,
    fontFamily: SANS,
  }) as const;

/** A black ramp over the card at a strength, to seat white words on a colored ground. */
function Shade({ ramp, strength }: { ramp: string; strength: number }) {
  return <div style={{ ...COVER, opacity: strength, backgroundImage: ramp }} />;
}

/** A picture across the whole card, behind everything. */
function Ground({ src }: { src: string }) {
  return (
    // biome-ignore lint/performance/noImgElement: Satori draws a plain img, not next/image
    <img
      src={src}
      width={CARD_SIZE.width}
      height={CARD_SIZE.height}
      alt=""
      style={{ position: "absolute", top: 0, left: 0 }}
    />
  );
}

/**
 * A painted page's poster (the Quran, a sura, a verse of it, an appendix, the introduction): the
 * painting stops at its rounded edge, as the site's posters do, with no rim about it; its number,
 * where it has one, large in white at the trailing foot over a short shade.
 */
function Painting({
  src,
  square = false,
  figure = "",
}: {
  src: string;
  square?: boolean | undefined;
  figure?: string | undefined;
}) {
  const size = square ? { ...TILE, width: TILE.height } : TILE;
  const shade = designTokens.color["sheet-scrim"].dark;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "flex-end",
        position: "relative",
        overflow: "hidden",
        width: size.width,
        height: size.height,
        borderRadius: size.radius,
        padding: size.pad,
        backgroundColor: color("ink-1"),
        color: WHITE,
      }}
    >
      {/* biome-ignore lint/performance/noImgElement: Satori draws a plain img, not next/image */}
      <img
        src={src}
        width={size.width}
        height={size.height}
        alt=""
        style={{ position: "absolute", top: 0, left: 0 }}
      />
      {figure ? (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: size.height / 2,
            backgroundImage: `linear-gradient(to bottom, transparent, ${shade})`,
          }}
        />
      ) : null}
      {figure ? (
        <div
          style={{
            fontSize: figure.length > 3 ? 116 : 180,
            fontWeight: 700,
            letterSpacing: "-0.04em",
            lineHeight: 1,
          }}
        >
          {figure}
        </div>
      ) : null}
    </div>
  );
}

/** The edges of the pictures beneath a collection's first, each a little further out and fainter. */
function Pile({ square = false }: { square?: boolean | undefined }) {
  const width = square ? TILE.height : TILE.width;
  return (
    <div style={{ position: "absolute", top: 0, left: 0, ...CARD_SIZE, display: "flex" }}>
      {[2, 1].map((under) => (
        <div
          key={under}
          style={{
            position: "absolute",
            right: EDGE,
            top: EDGE,
            width,
            height: TILE.height,
            borderRadius: TILE.radius,
            transform: `rotate(${-under * 5}deg)`,
            backgroundColor: WHITE,
            opacity: under === 1 ? 0.38 : 0.2,
          }}
        />
      ))}
    </div>
  );
}

/**
 * A painted page's card: the painting's light across the card, deeper toward the words, and the
 * painting itself on the trailing side.
 */
function PaintedCard({
  content,
  mark,
  picture,
}: {
  content: CardContent;
  mark: string;
  picture: Cover;
}) {
  return (
    <div style={{ ...frame(color("page")), gap: EDGE }}>
      <Ground src={picture.light} />
      <Shade ramp="linear-gradient(to right, black, transparent 80%)" strength={0.42} />
      <Column content={content} mark={mark} onColor />
      {content.piled ? <Pile square={picture.square} /> : null}
      <Painting src={picture.src} square={picture.square} figure={content.figure} />
    </div>
  );
}

/** How wide the site's own card's tagline runs before its wall, and a page's words before theirs. */
const BESIDE_WALL = { tagline: 620, words: 440 } as const;

/**
 * The site's own card: the wall of the book's paintings leaning off the trailing edge, fading
 * into the page toward the leading side, where the mark and the name stand at the top and the
 * tagline large at the foot. No domain: the name is the site's.
 */
function SiteCard({ content, mark }: { content: CardContent; mark: string }) {
  const { tile, gap, columns, drop, left, top, lean } = content.wall?.set ?? WALL;
  const tiles = content.wall?.tiles ?? [];
  const rows = Math.ceil(tiles.length / columns);
  return (
    <div style={frame(color("page"))}>
      {content.wall ? <Ground src={content.wall.light} /> : null}
      <div
        style={{
          display: "flex",
          position: "absolute",
          left,
          top,
          width: columns * (tile.width + gap),
          height: rows * (tile.height + gap) + drop,
          transform: `rotate(${lean}deg)`,
        }}
      >
        {tiles.map((src, i) => {
          const column = i % columns;
          return (
            // biome-ignore lint/performance/noImgElement: Satori draws a plain img, not next/image
            <img
              // biome-ignore lint/suspicious/noArrayIndexKey: drawn once, in this order
              key={i}
              src={src}
              width={tile.width}
              height={tile.height}
              alt=""
              style={{
                position: "absolute",
                left: column * (tile.width + gap),
                top: Math.floor(i / columns) * (tile.height + gap) + (column % 2 ? drop : 0),
                borderRadius: tile.radius,
              }}
            />
          );
        })}
      </div>
      <div
        style={{
          ...COVER,
          backgroundImage: `linear-gradient(to right, ${color("page")} 0%, ${color("page")} 30%, transparent 80%)`,
        }}
      />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: content.site ? BESIDE_WALL.tagline : BESIDE_WALL.words,
        }}
      >
        <Brand mark={mark} ink={color("ink-1")} />
        {content.site ? (
          <div style={{ fontSize: 80, fontWeight: 600, letterSpacing: TIGHT, lineHeight: 1.05 }}>
            {content.title}
          </div>
        ) : (
          <Words content={content} onColor />
        )}
      </div>
    </div>
  );
}

/** How wide a plain card's words run. */
const PLAIN_WORDS = 880;

/**
 * A page with no picture of its own: the page's deepest tone with the meridians across it, as the
 * Apps card stands on, and its words alone.
 */
function PlainCard({ content, mark }: { content: CardContent; mark: string }) {
  return (
    <div style={{ ...frame(color("page")), color: color("ink-1") }}>
      <Backdrop />
      <Column content={content} mark={mark} onColor={false} width={PLAIN_WORDS} />
      {content.note ? <Note ink={color("ink-1")} /> : null}
    </div>
  );
}

/** The Apps card: the devices over the meridians on the page's deepest tone, its words beside them. */
function DevicesCard({ content, mark, src }: { content: CardContent; mark: string; src: string }) {
  return (
    <div style={{ ...frame(color("page")), color: color("ink-1") }}>
      <Backdrop />
      <Devices src={src} />
      <Column content={content} mark={mark} onColor={false} width={DEVICES.left - EDGE * 2} />
    </div>
  );
}

export function Card({ content, mark }: { content: CardContent; mark: string }) {
  if (content.photo) return <PhotoCard content={content} mark={mark} photo={content.photo} />;
  if (content.site || content.wall) return <SiteCard content={content} mark={mark} />;
  if (content.devices) return <DevicesCard content={content} mark={mark} src={content.devices} />;
  if (content.picture)
    return <PaintedCard content={content} mark={mark} picture={content.picture} />;
  return <PlainCard content={content} mark={mark} />;
}

/**
 * A place's card: its photograph filling the card, shaded from the foot, and over the shade at the
 * leading foot its name large and heavy with its region beneath, in white, as the place's own page
 * heads itself, set as every card's words are; the mark small at the leading top.
 */
function PhotoCard({ content, mark, photo }: { content: CardContent; mark: string; photo: Photo }) {
  // Each end as deep as the photograph is light where the mark and the words cross it
  // (`bandShade`), as the site's tile shades its picture, so the white words reach 4.5:1 on a noon
  // sky. Under the large name it never falls below the tile's own unmeasured strength.
  const head = bandShade(photo.head) * 0.8;
  const foot = Math.max(bandShade(photo.foot), 0.45);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        backgroundColor: color("ink-1"),
        color: WHITE,
        fontFamily: SANS,
      }}
    >
      {/* biome-ignore lint/performance/noImgElement: Satori draws a plain img, not next/image */}
      <img
        src={photo.src}
        width={CARD_SIZE.width}
        height={CARD_SIZE.height}
        alt=""
        style={{ position: "absolute", top: 0, left: 0 }}
      />
      {/* The shade under the mark, then under the words, each a black ramp drawn at the depth the
          photograph asks for there, as the layer's opacity. */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          opacity: head,
          backgroundImage: "linear-gradient(to bottom, black 0%, transparent 30%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          opacity: foot,
          backgroundImage: "linear-gradient(to bottom, transparent 30%, black 62%)",
        }}
      />
      <div style={{ display: "flex", position: "absolute", top: EDGE, left: EDGE }}>
        <Brand mark={mark} ink={WHITE} />
      </div>
      <div
        style={{
          position: "absolute",
          left: EDGE,
          right: EDGE,
          bottom: EDGE,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          {content.badge ? (
            <div
              style={{
                display: "flex",
                fontSize: 26,
                fontWeight: 600,
                paddingTop: 8,
                paddingBottom: 8,
                paddingLeft: 20,
                paddingRight: 20,
                marginBottom: 16,
                borderRadius: 999,
                // A frosted capsule on the photograph, as the site's glass reads over a picture.
                backgroundColor: `${WHITE}33`, // tokens-allow: Satori has no color-mix or backdrop blur; a 20% white as hex alpha
                border: `1.5px solid ${WHITE}59`, // tokens-allow: the capsule's edge, a 35% white as hex alpha
              }}
            >
              {content.badge}
            </div>
          ) : null}
          <div
            style={{
              fontSize: content.title.length > 14 ? 64 : 76,
              fontWeight: 600,
              letterSpacing: TIGHT,
              lineHeight: 1.1,
            }}
          >
            {content.title}
          </div>
          {content.line ? (
            <div style={{ fontSize: LINE, fontWeight: 400, marginTop: 8, opacity: 0.85 }}>
              {content.line}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
