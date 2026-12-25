/** The shapes a picture in Studio takes, apart from what draws it so a server component has them too. */
export const SHAPE = {
  square: "aspect-artwork w-full rounded-card",
  wide: "aspect-video w-full rounded-card",
  /** All of what holds it, which cuts its corners. */
  cover: "h-full w-full",
  /** At the head of a row. */
  row: "size-hit shrink-0 rounded-control",
} as const;
export type PictureShape = keyof typeof SHAPE;
