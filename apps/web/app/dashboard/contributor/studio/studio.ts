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
export const states: Record<string, string> = {
  draft: "Draft",
  review: "Ready for review",
  archived: "Archived",
};
export const origins = {
  captured: "Captured",
  drawn: "Drawn",
  composed: "Composed",
  generated: "AI generated",
  mixed: "Mixed",
  unknown: "Unknown",
};
export const rights = {
  pending: "Pending",
  reference: "Reference only",
  original: "Original work",
  permission: "Permission received",
  licensed: "Licensed",
  public_domain: "Public domain",
};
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
export const fields: Record<string, Record<string, string>> = {
  footage: {
    framing: "Framing",
    movement: "Camera movement",
    light: "Light and weather",
    sound: "Sound and loop points",
  },
  photo: { framing: "Composition", light: "Lighting", place: "Location", alt: "Alternative text" },
  graphic: {
    style: "Style and palette",
    layers: "Layers and transparency",
    alt: "Alternative text",
  },
  music: {
    genre: "Genre",
    instruments: "Instruments and vocals",
    tempo: "Tempo and key",
    loop: "Loop points",
  },
  sound: { action: "Source and action", setting: "Setting and distance", loop: "Loop points" },
  template: {
    editor: "Editor and version",
    dependencies: "Fonts and linked files",
    instructions: "Instructions",
  },
};
export const archiveFields = {
  series: "Series or original work",
  speaker: "Speaker or author",
  date: "Date",
  location: "Time range, page or frame",
};
export const tags = {
  subjects: "Subjects",
  themes: "Themes",
  moods: "Moods",
  uses: "Creative uses",
} as const;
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
export function missing(a: Asset) {
  return [
    !a.mime && "file",
    !a.title.trim() && "title",
    !a.kind && "type",
    !a.description.trim() && "description",
    !a.subjects.length && "subject",
    !a.credit.trim() && "credit",
    !a.source.trim() && "source",
    !a.origin && "origin",
    a.rights === "pending" && "rights",
    !a.terms.trim() && "terms",
  ]
    .filter(Boolean)
    .join(", ");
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
  if (name.length > 255) return { error: "Shorten the filename to 255 characters or less." };
  if (!mime || !title) return { error: "Choose a supported file format." };
  if (!bytes || bytes > 4 * 1024 ** 3) return { error: "Choose a nonempty file up to 4 GiB." };
  const medium = mime.startsWith("video/")
    ? "footage"
    : mime.startsWith("audio/")
      ? "sound"
      : mime.startsWith("image/")
        ? "photo"
        : "template";
  return { mime, medium, title };
}
