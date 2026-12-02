/*
 * The drawn backdrops by name (drawing.tsx draws them). Kept apart from the drawing itself, which
 * is a client module: a server component can read a list, not a client module's export. The order
 * is the scene's number in the shader, on the site and in the app.
 */
export const DRAWINGS = [
  "flourish",
  "canopy",
  "window",
  "shelves",
  "town",
  "lantern",
  "echo",
  "dawn",
] as const;
export type DrawingKind = (typeof DRAWINGS)[number];
