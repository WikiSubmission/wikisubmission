import type { Row } from "@ws/db";
import { site } from "@ws/site";

export type Asset = Row<"studio_assets">;
export const BUCKET = "studio";
export const media: Record<string, string> = {
  footage: "Footage",
  photo: "Photos",
  graphic: "Graphics",
  music: "Music",
  sound: "Sounds",
  template: "Templates",
  community: "Community",
};
/** A file as anyone may see it, with an address for what it holds: all but who uploaded it. */
export type StudioFile = Omit<Asset, "uploaded_by"> & { src: string | null };
/** The same as the team sees it. */
export type TeamFile = Asset & { src: string | null };

/** A set of files that is one thing: a cover for every chapter. It folds to one card. */
export interface StudioAlbum<F = StudioFile> {
  id: string;
  title: string;
  /** How many of its files this place shows. */
  pieces: number;
  /** The first of them, for its card. */
  firsts: F[];
}
/** What stands in one place on a page: a file, or the first of an album folded there. */
export interface StudioItem<F = StudioFile> {
  file: F;
  album: StudioAlbum<F> | null;
}

/**
 * Where a file is looked for: its medium, and beside those what is from the archives, whatever its
 * medium. Every page shows them in this order.
 */
export const shelves = {
  footage: "Footage",
  photo: "Photos",
  graphic: "Graphics",
  music: "Music",
  sound: "Sounds",
  template: "Templates",
  community: "Community",
  archives: "Archives",
} as const;
export type Shelf = keyof typeof shelves;
export const isShelf = (v: unknown): v is Shelf =>
  typeof v === "string" && Object.hasOwn(shelves, v);

/** Studio's terms, a short section at the foot of its front. */
export const TERMS_ID = "terms";
export const TERMS_HREF = `${site.studio}#${TERMS_ID}`;

/** The front's opening, which the bar waits for the end of. */
export const OPENING_ID = "studio-opening";

/** A shelf's page is named as people read it: /studio/photos. */
export const shelfHref = (shelf: Shelf, about?: string) =>
  `${site.studio}/${shelves[shelf].toLowerCase()}${about ? `?about=${encodeURIComponent(about)}` : ""}`;
/** The newest of every shelf, first among them and at an address as theirs are. */
export const RECENT = "Recent";
export const recentHref = (about?: string) =>
  `${site.studio}/recent${about ? `?about=${encodeURIComponent(about)}` : ""}`;
export const shelfAt = (slug: string): Shelf | null =>
  (Object.keys(shelves) as Shelf[]).find((s) => shelves[s].toLowerCase() === slug) ?? null;
export const albumHref = (id: string, style?: string) =>
  `${site.studio}/album/${id}${style ? `?style=${encodeURIComponent(style)}` : ""}`;
export const fileHref = (id: string) => `${site.studio}/file/${id}`;

/**
 * Whether a file is a community share: what people pass on that no other medium fits, or that says
 * little of itself. It needs a credit and no more.
 */
export const isShare = (a: Pick<Asset, "medium">) => a.medium === "community";

/** A file's medium as its sentence says it, of one and of several. */
export const nouns: Record<string, readonly [one: string, many: string]> = {
  footage: ["clip", "clips"],
  photo: ["photo", "photos"],
  graphic: ["graphic", "graphics"],
  music: ["piece of music", "pieces of music"],
  sound: ["sound", "sounds"],
  template: ["template", "templates"],
  community: ["community share", "community shares"],
};
/** So many of a thing: "114 graphics", or "114 files" where they are of several media. */
export function countOf(files: readonly Pick<Asset, "medium">[], n = files.length) {
  const [first] = files;
  const noun = files.every((a) => a.medium === first?.medium) ? nouns[first?.medium ?? ""] : null;
  return `${n.toLocaleString("en-US")} ${(noun ?? ["file", "files"])[n === 1 ? 0 : 1]}`;
}
/** What a file is, in a word or two: its type, or its medium until it has one. */
export function typeOf(a: Pick<Asset, "mime" | "kind" | "medium">) {
  if (!a.mime) return "Not finished";
  const noun = nouns[a.medium]?.[0] ?? a.medium;
  return a.kind || `${noun[0]?.toUpperCase()}${noun.slice(1)}`;
}
export const isVideo = (a: Pick<Asset, "mime">) => !!a.mime?.startsWith("video/");
export const isImage = (a: Pick<Asset, "mime">) => !!a.mime?.startsWith("image/");
export const isAudio = (a: Pick<Asset, "mime">) => !!a.mime?.startsWith("audio/");

export const sizeOf = (bytes: number) =>
  bytes >= 1e9
    ? `${(bytes / 1e9).toFixed(1)} GB`
    : bytes >= 1e6
      ? `${Math.round(bytes / 1e6)} MB`
      : `${Math.max(1, Math.round(bytes / 1e3))} KB`;

/** The address that saves a file under its own name. */
export const saveHref = (file: StudioFile) =>
  file.src ? `${file.src}&download=${encodeURIComponent(file.filename)}` : null;

/**
 * Where a file stands, as the home groups them. `review` is the stored word for live, open to
 * everyone. "Put away" keeps a file apart from the archives.
 */
export const states = {
  draft: "Drafts",
  review: "Live",
  archived: "Put away",
} as const;
export type State = keyof typeof states;
export const isState = (v: unknown): v is State =>
  typeof v === "string" && Object.hasOwn(states, v);
/** How a file was made: the choice, and the words its sentence uses. */
export const origins: Record<string, readonly [choice: string, said: string]> = {
  captured: ["Captured", "captured"],
  drawn: ["Drawn", "drawn"],
  composed: ["Composed", "composed"],
  generated: ["Made with AI", "made with AI"],
  mixed: ["More than one way", "made in more than one way"],
  unknown: ["Not known", "of unknown origin"],
};
/** What allows its use. `pending` is the database's word for not yet checked, and is no answer. */
export const rights: Record<string, string> = {
  original: "Original work",
  permission: "Used with permission",
  licensed: "Licensed",
  public_domain: "Public domain",
  reference: "For reference only",
};
/** What Studio's terms say of everything, and what a new file starts on (its column's default). */
export const DEFAULT_TERMS = "Free to use with credit";
/** What a file without terms of its own is held to. */
export const ASK_FIRST = "Ask before using";
export const offeredTerms = [DEFAULT_TERMS, "Free to use", ASK_FIRST];
export const kinds: Record<string, string[]> = {
  footage: ["Live action", "Time-lapse", "Slow motion", "Animation", "Motion background"],
  photo: ["Landscape", "Architecture", "Portrait", "Event", "Still life", "Documentary"],
  graphic: [
    "Illustration",
    "Icon",
    "Diagram",
    "Pattern",
    "Texture",
    "Background",
    "Overlay",
    "Poster",
  ],
  music: ["Full piece", "Cue", "Intro", "Outro", "Theme"],
  sound: ["Signature", "Ambience", "Foley", "Effect", "Transition", "Interface sound"],
  template: [
    "Social post",
    "Thumbnail",
    "Slide deck",
    "Print layout",
    "Video title",
    "Lower third",
    "Project file",
  ],
};
/** What else can be said of each medium: its name, and the question the Line asks for it. */
type Asked = Record<string, readonly [name: string, asks: string]>;
const ALT = [
  "Alternative text",
  "How would you describe it to someone who cannot see it?",
] as const;
export const fields: Record<string, Asked> = {
  footage: {
    framing: ["Framing", "How is it framed? Wide, close up, from above"],
    movement: ["Movement", "How does the camera move?"],
    light: ["Light", "What is the light and the weather?"],
    sound: ["Sound", "What is heard in it, and does it loop?"],
  },
  photo: {
    framing: ["Framing", "How is it framed, and where is there room for words?"],
    light: ["Light", "What is the light?"],
    place: ["Place", "Where was it taken?"],
    alt: ALT,
  },
  graphic: {
    style: ["Look", "How is it drawn, and in which colors?"],
    layers: ["Layers", "Does it have layers or a clear background?"],
    alt: ALT,
  },
  music: {
    genre: ["Genre", "What genre is it?"],
    instruments: ["Instruments", "Which instruments and voices are in it?"],
    tempo: ["Tempo", "What are its tempo and key?"],
    loop: ["Loop", "Where does it loop?"],
  },
  sound: {
    action: ["Source", "What makes the sound?"],
    setting: ["Setting", "Where is it heard, and how far away?"],
    loop: ["Loop", "Where does it loop?"],
  },
  template: {
    editor: ["Opens in", "Which app and version opens it?"],
    dependencies: ["Needs", "Which fonts and linked files does it need?"],
    instructions: ["Instructions", "How is it used?"],
  },
};
export const archiveFields: Asked = {
  series: ["Series", "Which series or work is it from?"],
  speaker: ["Speaker", "Who speaks, or who wrote it?"],
  date: ["Date", "When is it from?"],
  location: ["Found at", "At what time, page or frame?"],
};
export const tags = {
  subjects: ["Subjects", "What is in it? Put commas between several"],
  themes: ["Themes", "What is it about? Put commas between several"],
  moods: ["Moods", "How does it feel? Put commas between several"],
  uses: ["Uses", "What is it good for? Put commas between several"],
} as const;
export type TagKey = keyof typeof tags;
export const tagKeys = Object.keys(tags) as TagKey[];
export function terms(text: string) {
  const seen = new Set<string>();
  return text
    .split(",")
    .map((t) => t.trim().replace(/\s+/g, " "))
    .filter((t) => {
      const key = t.toLowerCase();
      if (!t || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
const formats: Record<string, string> = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  flac: "audio/flac",
  ogg: "audio/ogg",
  zip: "application/zip",
  pdf: "application/pdf",
};
export const accept = Object.keys(formats)
  .map((ext) => `.${ext}`)
  .join(",");
export function fileInfo(name: string, bytes: number) {
  const dot = name.lastIndexOf(".");
  const ext = name.slice(dot + 1).toLowerCase();
  const mime = dot > 0 && Object.hasOwn(formats, ext) ? formats[ext] : undefined;
  const title = name.slice(0, dot).trim().slice(0, 200);
  if (name.length > 255) return { error: "Its name is longer than 255 characters." };
  if (!mime || !title) return { error: "Studio does not take this kind of file." };
  if (!bytes || bytes > 4 * 1024 ** 3)
    return { error: bytes ? "It is over 4 GB." : "It is empty." };
  const medium = mime.startsWith("video/")
    ? "footage"
    : mime.startsWith("audio/")
      ? "sound"
      : mime.startsWith("image/")
        ? "photo"
        : "template";
  return { mime, medium, title };
}
