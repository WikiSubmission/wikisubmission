import type { Row } from "@ws/db";
import { STUDIO_KINDS } from "@ws/db/contract";
import { site } from "@ws/site";

export type Asset = Row<"studio_assets">;
export const BUCKET = "studio";
/** Where a file's still is kept there: beside it, under its name. */
export const stillOf = (id: string) => `${id}/still`;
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
export type StudioFile = Omit<Asset, "uploaded_by"> &
  Seen & {
    /** The collection it is in, with a picture of its own where it has one. */
    collection?: { title: string; picture: string | null };
  };
/** The same as the team sees it. */
export type TeamFile = Asset &
  Seen & {
    /** The recitation it is a sura of, which alone says whether it is in Studio. */
    recitation?: string;
  };
/** The addresses a browser opens: the file's, and its small still's where one is kept. */
export interface Seen {
  src: string | null;
  poster: string | null;
}

/**
 * A collection: files kept together by one person, such as a cover for every chapter. Every file is
 * in one, and every one in a category. `album` is the stored word for it.
 */
export interface StudioAlbum<F = StudioFile> {
  id: string;
  code: string;
  title: string;
  /** Whom it is by, as its keeper says it. */
  credit: string;
  /** Whether its keeper has it carry the AI label. */
  ai_label: boolean;
  /** The language it is in, where it is in one ("english"), and a picture of its own. */
  language: string;
  picture: string | null;
  /** How many of its files this place shows. */
  pieces: number;
  /** The first of them, for its card. */
  firsts: F[];
}
/** One thing in a list of all kinds: a file, or a collection seen as one, as a recitation always is. */
export type StudioThing =
  { file: StudioFile; album?: never } | { album: StudioAlbum; file?: never };

/** A recitation's collection by name: its language first, since the voices of several stand together. */
export const recitedTitle = (language: string, reciter: string) =>
  `The Quran in ${language}, recited by ${reciter}`;
/** That name on a card, where the voice stands in the line beneath, or null for any other. */
export function recitedParts(title: string) {
  const m = /^(.+), recited by (.+)$/u.exec(title);
  return m?.[1] && m[2] ? { title: m[1], reciter: m[2] } : null;
}
/** Whether a title says its language, so that no mark need say it again. */
export const saysLanguage = (title: string, language: string) =>
  new RegExp(`(^|\\P{L})${language}($|\\P{L})`, "iu").test(title);
/** A sura's title in its own collection, which has said the language. */
export const suraTitle = (title: string) => title.replace(/ \([^()]+\)$/u, "");
/** The row the team chooses, on the front and where it is set. */
export const FEATURED = "Featured";
/**
 * Where a file is looked for: its medium, and beside those what is from the archives, whatever its
 * medium. Their starting order before the team moves them.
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

/** The front's Explore, the way in to everything here. */
export const BROWSE_ID = "browse";
export const BROWSE_HREF = `${site.studio}#${BROWSE_ID}`;

/** A shelf's page is named as people read it: /studio/photos. */
export const shelfHref = (shelf: Shelf, about?: string) =>
  `${site.studio}/${shelves[shelf].toLowerCase()}${about ? `?about=${encodeURIComponent(about)}` : ""}`;
/** The newest of every shelf, first among them and at an address as theirs are. */
export const RECENT = "Recent";
export const recentHref = (about?: string) =>
  `${site.studio}/recent${about ? `?about=${encodeURIComponent(about)}` : ""}`;
export const shelfAt = (slug: string): Shelf | null =>
  (Object.keys(shelves) as Shelf[]).find((s) => shelves[s].toLowerCase() === slug) ?? null;
/**
 * A file's or a collection's short public code (`studio_code` in the database), such as M4X7QT, as it
 * is stored however it was typed, or null for anything else.
 */
export function codeOf(v: string) {
  const code = v.toUpperCase();
  return /^[B-DF-HJ-NP-TV-Z][2-9B-DF-HJ-NP-TV-Z]{5}$/.test(code) ? code : null;
}
/** Pages are addressed by the code. They answer the id and small letters too, and send them on to it. */
export const albumHref = (a: { code: string }, style?: string) =>
  `${site.studio}/collection/${a.code}${style ? `?style=${encodeURIComponent(style)}` : ""}`;
export const fileHref = (a: { code: string }) => `${site.studio}/file/${a.code}`;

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
/** The same on a tile. A community share has no type of its own, so it says which collection it is in. */
export const lineOf = (a: StudioFile) =>
  (a.medium === "community" && a.collection?.title) || typeOf(a);
export const isVideo = (a: Pick<Asset, "mime">) => !!a.mime?.startsWith("video/");
/** Whether a file is shown across its page, its words beneath: a clip not measured yet is taken to be. */
export const isWide = (a: Pick<Asset, "mime" | "width" | "height">) =>
  a.width && a.height ? a.width / a.height >= 1.49 : isVideo(a);
export const isImage = (a: Pick<Asset, "mime">) => !!a.mime?.startsWith("image/");
export const isAudio = (a: Pick<Asset, "mime">) => !!a.mime?.startsWith("audio/");

/** What a file is to someone about to open it: seen moving, seen, heard, or read. */
export type Nature = "video" | "picture" | "music" | "sound" | "document";
const natureOf = (a: Pick<Asset, "mime" | "medium">): Nature =>
  isVideo(a)
    ? "video"
    : isImage(a)
      ? "picture"
      : isAudio(a)
        ? a.medium === "sound"
          ? "sound"
          : "music"
        : "document";
/** Each nature some files have, once, in the order they come. */
export const naturesOf = (files: readonly Pick<Asset, "mime" | "medium">[]) => [
  ...new Set(files.filter((a) => a.mime).map(natureOf)),
];
/** Whether a category holds files of several natures, so each says which it is even in its own collection. */
export const mixes = (shelf: Shelf | null) =>
  shelf === null || shelf === "community" || shelf === "archives" || shelf === "template";

export const sizeOf = (bytes: number) =>
  bytes >= 1e9
    ? `${(bytes / 1e9).toFixed(1)} GB`
    : bytes >= 1e6
      ? `${Math.round(bytes / 1e6)} MB`
      : `${Math.max(1, Math.round(bytes / 1e3))} KB`;

/**
 * That address, which stays the same for as long as the file is live: the code and the extension,
 * which the edge needs to keep what it serves. The route reads only the code, or the long id an
 * address copied before codes carries, and sends a longer spelling on to this one.
 */
export const rawHref = (a: Pick<Asset, "code" | "filename">) =>
  `${site.studio}/raw/${a.code}${/\.[a-z0-9]{1,8}$/i.exec(a.filename)?.[0].toLowerCase() ?? ""}`;

/** One verse of a recitation's sura, at an address beside the sura's own that lasts as long. */
export const verseRawHref = (code: string, chapter: number, verse: number) =>
  `${site.studio}/raw/${code}/${chapter}-${verse}.mp3`;
/** The verse a name under a sura's address asks for, or null where it is the sura's own. */
export function verseAsked(name: string | undefined): { chapter: number; verse: number } | null {
  const m = /^([1-9]\d{0,2})-(0|[1-9]\d{0,2})\.mp3$/.exec(name ?? "");
  return m ? { chapter: Number(m[1]), verse: Number(m[2]) } : null;
}

/** The address that saves every file of a collection as one ZIP, a recitation's by the verse if asked. */
export const albumSaveHref = (id: string, verses = false) =>
  `${site.studio}/collection/${id}/download${verses ? "?by=verse" : ""}`;
/** The address that saves every verse of a recitation's sura as one ZIP. */
export const versesSaveHref = (id: string) => `${site.studio}/file/${id}/verses`;

/**
 * What each file is called inside that ZIP, in their order: its own name, in a folder for its style
 * where there are several, and numbered where another already has the name, whatever its case.
 */
export function namesInZip(files: readonly Pick<Asset, "filename" | "style">[]): string[] {
  const plain = (s: string) =>
    [...s].map((c) => (c < " " || '\\/:*?"<>|'.includes(c) ? "_" : c)).join("");
  const styled = new Set(files.map((a) => a.style)).size > 1;
  const taken = new Set<string>();
  return files.map((a) => {
    const folder = styled ? `${plain(a.style || "Other").replace(/^\.+/, "_")}/` : "";
    const [, stem = "", ext = ""] = plain(a.filename).match(/^(.*?)(\.[^.]*)?$/) ?? [];
    let name = `${folder}${stem}${ext}`;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${folder}${stem} ${n}${ext}`;
    taken.add(name.toLowerCase());
    return name;
  });
}

/** The address that saves a file under its own name. */
export const saveHref = (file: StudioFile) =>
  file.src ? `${file.src}&download=${encodeURIComponent(file.filename)}` : null;

/**
 * Where a file stands, as the home groups them. `review` is the stored word for live, open to
 * everyone.
 */
export const states = {
  draft: "Unlisted",
  review: "Live",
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
/** The usual terms, which a new file starts on (its column's default). */
export const DEFAULT_TERMS = "Free to use with credit";
/** What a file without terms of its own is held to. */
export const ASK_FIRST = "Ask before using";
export const offeredTerms = [DEFAULT_TERMS, "Free to use", ASK_FIRST];
/** What names the list of them, wherever it is shown. */
export const TERMS_TYPES = "Types of terms";
/** What each type of terms asks of whoever uses the work. */
export const termsGuidance = [
  [
    DEFAULT_TERMS,
    "Use it and change it in your own projects, and give the credit beside your work.",
  ],
  ["Free to use", "Use it and change it. No credit is asked, though it is welcome."],
  [ASK_FIRST, "Get permission from whoever is credited before you publish, share or change it."],
  [
    "Other terms",
    "Follow them as written. Where they do not cover what you have in mind, ask first.",
  ],
] as const;
/** What someone gives beside a work that uses a file or a collection. */
export const creditLine = (a: { title: string; credit: string }) =>
  `${a.title}, ${a.credit}, WikiSubmission Studio`;
/** What a file or a collection is held to. Without terms, or for reference only, it says to ask. */
export const termsOf = (a: { terms: string; rights?: string }) =>
  a.rights === "reference" ? ASK_FIRST : a.terms.trim().replace(/\.$/u, "") || ASK_FIRST;
/**
 * What terms say, which decides how their mark is drawn: a permission is given, with credit or
 * without, or someone is to be asked first. Null for terms of its own, which are read in full.
 */
export type TermNature = "free" | "ask";
export const termNature = (terms: string): TermNature | null =>
  terms === ASK_FIRST ? "ask" : offeredTerms.includes(terms) ? "free" : null;
export const kinds = STUDIO_KINDS;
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
/** What a category holds, by the file's own type and in words. */
const ANY = [/./, "pictures, video, audio, PDF or ZIP"] as const;
const HOLDS: Record<Shelf, readonly [type: RegExp, says: string]> = {
  footage: [/^video/, "video"],
  photo: [/^image/, "pictures"],
  graphic: [/^image|pdf$/, "pictures or PDF"],
  music: [/^audio/, "audio"],
  sound: [/^audio/, "audio"],
  template: ANY,
  community: ANY,
  archives: ANY,
};
export const takes = (shelf: Shelf) => HOLDS[shelf][1];
export const holds = (shelf: Shelf, mime: string) => HOLDS[shelf][0].test(mime);
/** What the browser's own chooser offers for a category. */
export const acceptOf = (shelf: Shelf) =>
  Object.keys(formats)
    .filter((ext) => holds(shelf, formats[ext] ?? ""))
    .map((ext) => `.${ext}`)
    .join(",");
/** The medium a file starts as where it is added: its category's, where that holds such a file. */
export const mediumIn = (shelf: Shelf | null, info: { mime: string; medium: string }) =>
  shelf && shelf !== "archives" && holds(shelf, info.mime) ? shelf : info.medium;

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

/**
 * Works taken in turn from each medium, so no one kind fills what is drawn from them. A share is
 * never among them, since nothing is asked of how it looks.
 */
export function inTurns<F extends Pick<Asset, "medium">>(files: readonly F[]): F[] {
  const kinds = new Map<string, F[]>();
  for (const file of files)
    if (!isShare(file)) kinds.set(file.medium, [...(kinds.get(file.medium) ?? []), file]);
  const most = Math.max(0, ...[...kinds.values()].map((k) => k.length));
  return Array.from({ length: most }, (_, i) =>
    [...kinds.values()].flatMap((k) => k[i] ?? []),
  ).flat();
}

/** The most subjects the front's row holds. */
const SUBJECTS_MOST = 24;
/** Favor subjects with several works. Give each its own picture, looking past the opening first. */
export function subjectTiles<
  F extends Pick<StudioFile, "id" | "medium" | "mime" | "subjects" | "src">,
>(newest: readonly F[], opening: readonly F[]) {
  const groups = new Map<string, { name: string; files: F[] }>();
  for (const file of newest) {
    for (const name of file.subjects) {
      const key = name.toLowerCase();
      const group = groups.get(key) ?? { name, files: [] };
      if (!group.files.includes(file)) group.files.push(file);
      groups.set(key, group);
    }
  }
  const seen = new Set(opening.map((file) => file.id));
  const used = new Set<string>();
  const tiles: { name: string; cover: F }[] = [];
  for (const { name, files } of [...groups.values()].sort(
    (a, b) => b.files.length - a.files.length,
  )) {
    const pictures = files.filter(
      (f) => !used.has(f.id) && !isShare(f) && f.src && (isImage(f) || isVideo(f)),
    );
    const cover = pictures.find((f) => !seen.has(f.id)) ?? pictures[0];
    if (!cover) continue;
    tiles.push({ name, cover });
    used.add(cover.id);
    if (tiles.length === SUBJECTS_MOST) break;
  }
  return tiles;
}

export const collectionSorts = {
  name: "By name",
  newest: "Newest first",
  oldest: "Oldest first",
  custom: "By file number",
} as const;
export function orderedShelves(saved?: readonly string[]) {
  const all = Object.keys(shelves) as Shelf[];
  return [...new Set([...(saved ?? []).filter(isShelf), ...all])];
}

/** Move between two visible categories without losing the places of hidden ones. */
export function swapShelves(order: readonly Shelf[], a: Shelf, b: Shelf) {
  return order.map((key) => (key === a ? b : key === b ? a : key));
}
