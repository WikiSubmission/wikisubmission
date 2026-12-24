/** The types each medium offers. Community has none. */
export const STUDIO_KINDS: Record<string, string[]> = {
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
  sound: [
    "Recitation",
    "Signature",
    "Ambience",
    "Foley",
    "Effect",
    "Transition",
    "Interface sound",
  ],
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

/**
 * What a model may offer to say of a Studio file, each with the most characters it may take. Never
 * here: its rights, credit, source, how it was made, its themes, and who or where is shown. Those
 * are a person's to say.
 */
export const STUDIO_WORDS = {
  title: 80,
  description: 400,
  kind: 60,
  framing: 120,
  light: 120,
  style: 120,
  alt: 250,
} as const;
export const STUDIO_LISTS = ["subjects", "moods", "uses"] as const;
export type StudioWord = keyof typeof STUDIO_WORDS;
export type StudioList = (typeof STUDIO_LISTS)[number];
export type StudioFill = Partial<Record<StudioWord, string> & Record<StudioList, string[]>>;

/** What a look can tell of each medium's own details. A still says nothing of movement. */
const LOOKS: Record<string, readonly StudioWord[]> = {
  footage: ["framing", "light"],
  photo: ["framing", "light", "alt"],
  graphic: ["style", "alt"],
};
export const STUDIO_LOOK_KEYS: readonly StudioWord[] = ["framing", "light", "style", "alt"];

export interface StudioFacts {
  title: string;
  filename: string;
  mime: string | null;
  medium: string;
  kind: string;
  description: string;
  subjects: string[];
  moods: string[];
  uses: string[];
  details: unknown;
}

export const studioSeen = (mime: string | null) => /^(image|video)\//.test(mime ?? "");

/**
 * What of a file is still empty and can be offered, so nothing a person wrote is ever written
 * over. A name counts while it is only the file's own. What cannot be seen is known by its name
 * alone, which says little, so less is offered for it.
 */
export function studioGaps(a: StudioFacts): Array<StudioWord | StudioList> {
  const seen = studioSeen(a.mime);
  const details = (a.details ?? {}) as Record<string, unknown>;
  const stem = a.filename.replace(/\.[^.]*$/u, "").trim();
  return [
    ...(a.title.trim() === stem.slice(0, 200) ? (["title"] as const) : []),
    ...(seen && !a.description.trim() ? (["description"] as const) : []),
    ...(seen && STUDIO_KINDS[a.medium] && !a.kind.trim() ? (["kind"] as const) : []),
    ...STUDIO_LISTS.filter((key) => !a[key].length && (seen || key !== "moods")),
    ...(seen ? (LOOKS[a.medium] ?? []).filter((key) => !details[key]) : []),
  ];
}

/** Video samples in playback order, sharing the same request budget as one photo. */
export const STUDIO_MOMENTS = [0.06, 0.27, 0.5, 0.73, 0.94] as const;
export const STUDIO_PREVIEW_LENGTH = 96000;
