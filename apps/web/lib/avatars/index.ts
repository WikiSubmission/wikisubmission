import type { GeometryTone } from "@ws/ui";

/**
 * A picture a person chooses for themselves: a photo of their own, or one made in the editor (a
 * tile tone with their letters). It lives in the public `avatars` bucket as
 * `<user id>/<name>.<png|jpg|webp>`, named anew on each upload, and `profiles.avatar_path` names
 * it; `avatar_url` stays the sign-in provider's. The iOS app keeps the same rules
 * (docs/Features/accounts.md, Pictures).
 */
export const AVATAR_BUCKET = "avatars";

/** The side of every picture sent, in pixels: a square, as the circle crops it. */
export const AVATAR_SIDE = 512;

/** A photo past this is refused before it is read; the picture sent is far smaller. */
export const PHOTO_LARGEST = 10 * 1024 * 1024;

/** How a photo is encoded, which also leaves its camera data behind. */
export const PHOTO_TYPE = "image/jpeg";
export const PHOTO_QUALITY = 0.85;

/** How a picture made in the editor is encoded, its flat tone kept exact. */
export const MADE_TYPE = "image/png";

/** The files a person may choose, where this browser can read them (HEIC in Safari). */
export const PHOTO_ACCEPT = "image/png,image/jpeg,image/webp,image/heic,image/heif,.heic,.heif";

/** The tile tones, in the order the editor offers them; every tone, as the type holds it. */
const TONES = {
  indigo: true,
  teal: true,
  sage: true,
  amber: true,
  rose: true,
  plum: true,
} as const satisfies Record<GeometryTone, true>;
export const AVATAR_TONES = Object.keys(TONES) as GeometryTone[];

/**
 * The person's letters on the tone: the first letter of their name (the default, as the monogram
 * draws it), or the first letters of its first and last words.
 */
export const AVATAR_LETTERS = ["one", "two"] as const;
export type AvatarLetters = (typeof AVATAR_LETTERS)[number];

/** The editor's settings for a picture made in it, as `profiles.avatar_style` keeps them. */
export interface AvatarStyle {
  tone: GeometryTone;
  letters: AvatarLetters;
}

/**
 * A stored style read back, or null where it is none or not one the editor could have made: an
 * object of exactly `tone` and `letters`, each a value the editor offers, as the database checks it.
 */
export function avatarStyle(value: unknown): AvatarStyle | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (Object.keys(value).length !== 2) return null;
  const { tone, letters } = value as Record<string, unknown>;
  if (!(AVATAR_TONES as readonly unknown[]).includes(tone)) return null;
  if (!(AVATAR_LETTERS as readonly unknown[]).includes(letters)) return null;
  return { tone: tone as GeometryTone, letters: letters as AvatarLetters };
}

const words = (name: string) => name.trim().split(/\s+/).filter(Boolean);

/** Whether the name has a first and a last word to take two letters from. */
export const twoLetters = (name: string) => words(name).length >= 2;

/**
 * The letters a picture carries: the first letter of the name, or the first letters of its first
 * and last words. A name of one word gives one letter either way.
 */
export function lettersOf(name: string, letters: AvatarLetters): string {
  const all = words(name);
  const first = [...(all[0] ?? "")][0] ?? "";
  const last = all.length >= 2 ? ([...(all[all.length - 1] ?? "")][0] ?? "") : "";
  return (letters === "two" ? first + last : first).toUpperCase();
}

/** The address of a chosen picture: the bucket's public link, straight from Storage. */
export const avatarUrl = (backend: string, path: string) =>
  `${backend}/storage/v1/object/public/${AVATAR_BUCKET}/${path}`;

/**
 * The picture every surface shows for a profile: the one the person chose, else the provider's,
 * else none, and the monogram stands in. `backend` is the public Supabase address.
 */
export function avatarSrc(
  profile: { avatar_path?: string | null; avatar_url?: string | null },
  backend: string,
): string | null {
  if (profile.avatar_path) return avatarUrl(backend, profile.avatar_path);
  return profile.avatar_url || null;
}

/** A new object name in the person's own folder, so no cache keeps the picture it replaces. */
export function avatarName(
  userId: string,
  type: typeof PHOTO_TYPE | typeof MADE_TYPE,
  id: string = crypto.randomUUID(),
) {
  return `${userId}/${id}.${type === PHOTO_TYPE ? "jpg" : "png"}`;
}

/** How far a photo may be drawn in: four times the smallest, which fills the circle. */
export const ZOOM_MAX = 4;

/**
 * Where a photo is cut: how far it is drawn in (1 fills the circle with the photo's shorter side,
 * up to `ZOOM_MAX`) and the point of the photo at the circle's center, in the photo's own pixels.
 */
export interface Crop {
  zoom: number;
  cx: number;
  cy: number;
}

const between = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** The photo's middle, at the smallest zoom: what a photo shows until it is moved. */
export const initialCrop = (width: number, height: number): Crop => ({
  zoom: 1,
  cx: width / 2,
  cy: height / 2,
});

/**
 * A crop held inside the photo: the zoom between 1 and `ZOOM_MAX`, and the center where the
 * square it keeps stays wholly on the photo, so no empty edge ever shows.
 */
export function clampCrop(width: number, height: number, crop: Crop): Crop {
  const zoom = between(Number.isFinite(crop.zoom) ? crop.zoom : 1, 1, ZOOM_MAX);
  const half = Math.min(width, height) / zoom / 2;
  return {
    zoom,
    cx: between(crop.cx, half, width - half),
    cy: between(crop.cy, half, height - half),
  };
}

/** The square a crop keeps, in the photo's pixels: what is drawn into the picture sent. */
export function cropRect(width: number, height: number, crop: Crop) {
  const c = clampCrop(width, height, crop);
  const side = Math.min(width, height) / c.zoom;
  return { x: c.cx - side / 2, y: c.cy - side / 2, side };
}

/**
 * A crop after the photo is dragged by `dx` and `dy` across a frame `frame` wide, all in the
 * frame's pixels: the photo follows the pointer, so the center moves the other way.
 */
export function moveCrop(
  width: number,
  height: number,
  crop: Crop,
  dx: number,
  dy: number,
  frame: number,
): Crop {
  const c = clampCrop(width, height, crop);
  const perPixel = Math.min(width, height) / c.zoom / frame;
  return clampCrop(width, height, { ...c, cx: c.cx - dx * perPixel, cy: c.cy - dy * perPixel });
}

/** A crop drawn in or out to `zoom` about the circle's center, then held inside the photo. */
export const zoomCrop = (width: number, height: number, crop: Crop, zoom: number): Crop =>
  clampCrop(width, height, { ...crop, zoom });

/** A zoom as the slider holds it, 0 to 1 along the way from 1 to `ZOOM_MAX`, and back. */
export const zoomShare = (zoom: number) => (between(zoom, 1, ZOOM_MAX) - 1) / (ZOOM_MAX - 1);
export const shareZoom = (share: number) => 1 + between(share, 0, 1) * (ZOOM_MAX - 1);

/**
 * The line a sheen runs along across a square, as CSS draws `linear-gradient(160deg, ...)`: from
 * the corner side the angle points away from, through the center, long enough that the square's
 * corners sit on its two ends' perpendiculars. The `.avatar` sheen is at 160 degrees.
 */
export function sheenLine(side: number, degrees = 160) {
  const angle = (degrees * Math.PI) / 180;
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const half = (side * (Math.abs(dx) + Math.abs(dy))) / 2;
  const c = side / 2;
  return { x0: c - dx * half, y0: c - dy * half, x1: c + dx * half, y1: c + dy * half };
}
