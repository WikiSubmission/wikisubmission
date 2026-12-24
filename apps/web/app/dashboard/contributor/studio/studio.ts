import type { Row } from "@ws/db";

export type Asset = Row<"studio_assets">;
export const BUCKET = "studio";
export const media: Record<string, string> = {
  footage: "Footage",
  photo: "Photos",
  graphic: "Graphics",
  music: "Music",
  sound: "Sounds",
  template: "Templates",
};
/** A file's medium as its sentence says it, of one and of several. */
export const nouns: Record<string, readonly [one: string, many: string]> = {
  footage: ["clip", "clips"],
  photo: ["photo", "photos"],
  graphic: ["graphic", "graphics"],
  music: ["piece of music", "pieces of music"],
  sound: ["sound", "sounds"],
  template: ["template", "templates"],
};
/** Where a file stands, as the home groups them. "Put away" keeps it apart from the archives. */
export const states = {
  draft: "Drafts",
  review: "Ready",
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
export const offeredTerms = ["Free to use with credit", "Free to use", "Ask before using"];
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
    style: ["Style", "What is its style and its colors?"],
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
