import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { designTokens } from "@ws/tokens";
import { BAND, backdropSvg, bandShade, meanLight } from "@ws/ui";
import sharp from "sharp";
import { RENDERS, type Sizes, suite } from "../devices";
import { CARD_SIZE } from "./card-spec";
import { publicBytes } from "./public-fetch";

/*
 * The link preview's picture, every card set as the site's own in the dark appearance: the page's
 * deepest tone, the meridian globe faint behind, the mark with the site's name beside it at the
 * leading top, and the words large at the leading foot, the name semibold and tracked tight with
 * its line under it in the regular weight and the second ink, read at a glance in a feed's small
 * preview. The site's own card is the globe and the areas' glyphs above its tagline. A page's
 * card names what it is over its title (a topic's kind, the area a page belongs to), the globe
 * behind; a page with a painted cover (the Quran, a sura, a verse of it, an appendix) shows the
 * painting on the trailing side, cut cleanly at a poster's rounded edge, its number at the foot.
 * A page without one is its words alone, across the card. A community with a photograph is the
 * photograph itself, filling the card, its name at the foot in white.
 *
 * Satori takes inline styles in pixels and cannot reach the system faces, so the sizes are the
 * card's own grid and the face is Inter (the design system's written exception for the card). A
 * verse sets in it at the regular weight, as the reader's Verses mode sets the translation. The card carries no Arabic: Satori's shaper recurses without
 * end on Arabic ligatures (Amiri Quran, Amiri and Noto Naskh alike, next 16.3) and the request
 * dies.
 */

/** The card's colors, from the dark appearance: a preview stands out on a feed's light or dark. */
const color = (name: keyof typeof designTokens.color) => designTokens.color[name].dark;

/**
 * The areas' glyphs the site's own card scatters, as the site's own icons draw them (24 by 24,
 * stroked): the outlines `@ws/ui`'s glyphs take from Heroicons, the paths of an icon with more
 * than one run together.
 */
const GLYPHS = {
  book: "M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25",
  people:
    "M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z",
  sun: "M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z",
  library:
    "M12 21v-8.25M15.75 21v-8.25M8.25 21v-8.25M3 9l9-6 9 6m-1.5 12V10.332A48.36 48.36 0 0 0 12 9.75c-2.551 0-5.056.2-7.5.582V21M3 21h18M12 6.75h.008v.008H12V6.75Z",
  sparkle:
    "M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z",
  music:
    "m9 9 10.5-3m0 6.553v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 1 1-.99-3.467l2.31-.66a2.25 2.25 0 0 0 1.632-2.163Zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 0 1-.99-3.467l2.31-.66A2.25 2.25 0 0 0 9 15.553Z",
} as const;

export interface CardContent {
  /**
   * The place above the title: "Sura 2", or the book a document is part of. None for the site's
   * own card.
   */
  kicker?: string;
  title: string;
  /** A verse, an opening sentence, a summary, or a sura's count ("286 verses"). */
  line?: string;
  /** The site's own card: its tagline under the globe with the areas' glyphs about it. */
  site?: boolean;
  /** The page's cover as a picture the card can draw (`coverPicture`), on the trailing side. */
  picture?: string | undefined;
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
export const CARD_FILES = {
  faces: FACES.map(file),
  /** The mark for a dark ground, which every card is. */
  mark: "../../packages/ui/assets/logo-dark.png",
};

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
    mark: `data:image/png;base64,${(mark as Buffer).toString("base64")}`,
  };
}
const SANS = SUBSETS.map((s) => `"Sans ${s}"`).join(", ");

const pictures = new Map<string, Promise<string | undefined>>();
/**
 * A page's cover (`cover-<visual>-1200x1600.webp`, as `@ws/ui/covers` maps them) as a JPEG the card
 * can draw, for Satori draws no WebP; undefined where none has been made. Read once per process.
 * The files are traced into the build by next.config.ts.
 */
export function coverPicture(visual: string): Promise<string | undefined> {
  let kept = pictures.get(visual);
  if (!kept) {
    kept = readFile(
      join(
        /*turbopackIgnore: true*/ process.cwd(),
        `../../packages/ui/assets/covers/cover-${visual}-1200x1600.webp`,
      ),
    )
      .then((webp) =>
        sharp(webp)
          .resize(TILE.width * 2, TILE.height * 2, { fit: "cover" })
          .jpeg({ quality: 82 })
          .toBuffer(),
      )
      .then((jpeg) => `data:image/jpeg;base64,${jpeg.toString("base64")}`)
      .catch(() => undefined);
    pictures.set(visual, kept);
  }
  return kept;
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
        src: `data:image/jpeg;base64,${jpeg.toString("base64")}`,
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

/** The line under a title, and the kicker over it, at the size a feed's preview still reads. */
const LINE = 32;
const KICKER = 28;

/** The mark with the site's name beside it, at the leading top of every card. */
function Brand({ mark, ink }: { mark: string; ink: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      {/* biome-ignore lint/performance/noImgElement: Satori draws a plain img, not next/image */}
      <img src={mark} width={44} height={46} alt="" />
      <div style={{ fontSize: 30, fontWeight: 600, letterSpacing: "-0.02em", color: ink }}>
        WikiSubmission
      </div>
    </div>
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

/**
 * The site's card's globe: the meridians' crown drawn smaller than the card and set toward its
 * trailing top, fading out before the words at the leading foot, so the upper part of the card is
 * the globe and the areas' glyphs about it.
 */
const GLOBE_FRAMES = {
  /** The site's own card: toward the trailing top, the glyphs about it. */
  site: { width: 920, height: 483, left: 400, top: -8 },
  /** A painted page's card: behind its painting, the lines showing about its top and leading edges. */
  page: { width: 1100, height: 578, left: 250, top: -20 },
} as const;
function Globe({ place }: { place: keyof typeof GLOBE_FRAMES }) {
  const frame = GLOBE_FRAMES[place];
  return (
    // biome-ignore lint/performance/noImgElement: Satori draws a plain img, not next/image
    <img
      src={svgUri(backdropSvg("meridians", line, frame.width, frame.height))}
      width={frame.width}
      height={frame.height}
      alt=""
      style={{ position: "absolute", top: frame.top, left: frame.left, opacity: 0.6 }}
    />
  );
}

/**
 * The site's own card: the upper part the globe and the areas' glyphs about it (`Globe`,
 * `Scatter`); the mark and the name at the leading top; at the leading foot the tagline large,
 * semibold and tracked tight. No domain: the name is the site's.
 */
function Hero({ content, mark }: { content: CardContent; mark: string }) {
  return (
    <div
      style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between" }}
    >
      <Brand mark={mark} ink={color("ink-1")} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ fontSize: 80, fontWeight: 600, letterSpacing: TIGHT, lineHeight: 1.05 }}>
          {content.title}
        </div>
        {content.line ? (
          <div style={{ fontSize: LINE, fontWeight: 400, lineHeight: 1.35, color: color("ink-2") }}>
            {content.line}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Where the site's card scatters the areas' glyphs, across its upper part about the globe and
 * clear of the words at its foot, each turned a little, in Satori's pixels from inside the card's
 * edge (`EDGE`).
 */
const SCATTER = [
  { left: 156, top: 96, turn: -8 },
  { left: 520, top: -20, turn: 6 },
  { left: 366, top: 196, turn: -6 },
  { left: 646, top: 66, turn: 8 },
  { left: 946, top: 176, turn: -10 },
  { left: 776, top: 246, turn: 6 },
] as const;
const SCATTER_SIZE = 52;

/**
 * The areas' glyphs about the site's card, quiet in the third ink, stroked as the site's icons
 * are: the Quran, the Practices, Music, the Library, the communities and SubmissionAI.
 */
function Scatter() {
  const glyphs = ["book", "sun", "music", "library", "people", "sparkle"] as const;
  return (
    <>
      {glyphs.map((glyph, i) => {
        const at = SCATTER[i] ?? SCATTER[0];
        return (
          // biome-ignore lint/a11y/noSvgWithoutTitle: drawn into a picture by Satori; the card's words name the site
          <svg
            key={glyph}
            width={SCATTER_SIZE}
            height={SCATTER_SIZE}
            viewBox="0 0 24 24"
            fill="none"
            stroke={color("ink-3")}
            strokeOpacity={0.55}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              position: "absolute",
              left: at.left,
              top: at.top,
              transform: `rotate(${at.turn}deg)`,
            }}
          >
            <path d={GLYPHS[glyph]} />
          </svg>
        );
      })}
    </>
  );
}

/**
 * A painted page's poster (the Quran, a sura, a verse of it, an appendix, the introduction): the
 * painting stops at its rounded edge, as the site's posters do, rather than fading into the page;
 * its number, where it has one, large in white at the trailing foot over a short shade.
 */
function Painting({ src, figure = "" }: { src: string; figure?: string | undefined }) {
  const size = TILE;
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

function Page({ content, mark }: { content: CardContent; mark: string }) {
  const { kicker, title, line: text, picture, figure, devices, quote = false } = content;
  return (
    <div style={{ display: "flex", flex: 1, gap: EDGE }}>
      {/* The words at the leading foot, quiet, and the mark small at the leading top, as every
          card sets them. */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          justifyContent: "space-between",
        }}
      >
        <Brand mark={mark} ink={color("ink-1")} />
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {kicker ? (
            <div
              style={{ fontSize: KICKER, fontWeight: 400, color: color("ink-3"), marginBottom: 2 }}
            >
              {kicker}
            </div>
          ) : null}
          <div
            style={{
              display: "block",
              fontSize: titleSize(title, quote),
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
                fontSize: LINE,
                fontWeight: 400,
                lineHeight: 1.35,
                color: color("ink-2"),
                lineClamp: 3,
              }}
            >
              {text}
            </div>
          ) : null}
        </div>
      </div>
      {devices ? (
        <div style={{ width: CARD_SIZE.width - DEVICES.left - EDGE }} />
      ) : picture ? (
        <Painting src={picture} figure={figure} />
      ) : null}
    </div>
  );
}

export function Card({ content, mark }: { content: CardContent; mark: string }) {
  if (content.photo) return <PhotoCard content={content} mark={mark} photo={content.photo} />;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        padding: EDGE,
        backgroundColor: color("page"),
        color: color("ink-1"),
        fontFamily: SANS,
      }}
    >
      {content.devices ? <Backdrop /> : <Globe place={content.picture ? "page" : "site"} />}
      {content.devices ? <Devices src={content.devices} /> : null}
      {content.site ? <Scatter /> : null}
      {content.site ? (
        <Hero content={content} mark={mark} />
      ) : (
        <Page content={content} mark={mark} />
      )}
    </div>
  );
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
