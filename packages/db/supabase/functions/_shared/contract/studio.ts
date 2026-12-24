export interface StudioSuggestion {
  field: "subjects" | "moods" | "uses";
  label: string;
  reason: string;
}

export interface StudioQuote {
  model: string;
  /** Conservative reservations, in millionths of a dollar. */
  text: number;
  visual: number;
  remaining: number;
  available: number;
}

/** One flattened JPEG per request, with no original file metadata. */
export const STUDIO_PREVIEW_LENGTH = 96000;
