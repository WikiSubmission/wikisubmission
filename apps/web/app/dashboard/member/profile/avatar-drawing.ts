import { AVATAR_SIDE, type Crop, cropRect, sheenLine } from "../../../../lib/avatars";

/*
 * The editor's pictures, drawn on a canvas so the preview and the file sent are one drawing. A
 * picture made in the editor is the monogram's look (`.avatar` in packages/ui/src/styles.css): a
 * circle in a tile tone under a white sheen at 160 degrees, 22 percent at its start and gone by 70
 * percent of its run, with the person's letters in white at its center. The iOS app draws the
 * same, so a picture looks alike whichever made it.
 */
const SHEEN_START = 0.22;
const SHEEN_END = 0.7;
/** The letters' size against the circle: two letters, and one, a little larger. */
const LETTERS_SHARE = { two: 0.4, one: 0.46 } as const;
/** The weight the monogram's letters are set in (`font-semibold`). */
const LETTERS_WEIGHT = 600;

/** What a picture made in the editor looks like, read from the page it is drawn on. */
export interface MadeLook {
  /** The tone, as a CSS color. */
  tone: string;
  /** The ink of the letters and the sheen, as a CSS color. */
  ink: string;
  /** The interface face, as CSS names it. */
  font: string;
  /** The letters at the center: one, or two. */
  letters: string;
}

/**
 * A color as `#rrggbb` with an alpha, from any color the canvas reads: the canvas writes an opaque
 * color back in that form, so a token's value in any notation fades the same way.
 */
function faded(ctx: CanvasRenderingContext2D, color: string, alpha: number) {
  ctx.fillStyle = color;
  const hex = String(ctx.fillStyle);
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  return `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")}`;
}

/** The circle every picture is drawn inside. */
function circle(ctx: CanvasRenderingContext2D, side: number) {
  ctx.beginPath();
  ctx.arc(side / 2, side / 2, side / 2, 0, Math.PI * 2);
  ctx.closePath();
}

/** A picture made in the editor, filling the canvas; the corners outside the circle stay clear. */
export function drawMade(canvas: HTMLCanvasElement, look: MadeLook) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const side = canvas.width;
  ctx.clearRect(0, 0, side, side);
  ctx.save();
  circle(ctx, side);
  ctx.clip();
  ctx.fillStyle = look.tone;
  ctx.fillRect(0, 0, side, side);
  const line = sheenLine(side);
  const sheen = ctx.createLinearGradient(line.x0, line.y0, line.x1, line.y1);
  sheen.addColorStop(0, faded(ctx, look.ink, SHEEN_START));
  sheen.addColorStop(SHEEN_END, faded(ctx, look.ink, 0));
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, side, side);
  if (look.letters) {
    const share = [...look.letters].length > 1 ? LETTERS_SHARE.two : LETTERS_SHARE.one;
    ctx.fillStyle = look.ink;
    ctx.font = `${LETTERS_WEIGHT} ${side * share}px ${look.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const m = ctx.measureText(look.letters);
    // Centered on the letters' own ink, not the face's line box, as the monogram reads.
    const y = side / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    ctx.fillText(look.letters, side / 2, y);
  }
  ctx.restore();
}

/** A square picture (a photo's crop, a picture already chosen) inside the circle. */
export function drawPicture(canvas: HTMLCanvasElement, picture: CanvasImageSource) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const side = canvas.width;
  ctx.save();
  circle(ctx, side);
  ctx.clip();
  ctx.drawImage(picture, 0, 0, side, side);
  ctx.restore();
}

/** A file this browser can decode, as a picture, its camera's turn applied. */
async function decode(
  file: File,
): Promise<{ image: CanvasImageSource; width: number; height: number; done: () => void }> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return {
      image: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      done: () => bitmap.close(),
    };
  } catch {
    // Safari reads HEIC as an image element, not as a bitmap.
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
    return {
      image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      done: () => URL.revokeObjectURL(url),
    };
  }
}

/** The longest side a photo is held at while it is adjusted: past four times the sent side. */
const PHOTO_HELD = 4096;

/**
 * A photo read from its file into a canvas of its own, its camera's turn applied and its longest
 * side at most `PHOTO_HELD`, for the adjust step to draw from. Only its pixels come through: what
 * is sent is drawn anew from them, so no camera data and no place goes on. Throws where this
 * browser cannot read the file.
 */
export async function readPhoto(file: File): Promise<HTMLCanvasElement> {
  const photo = await decode(file);
  try {
    if (!photo.width || !photo.height) throw new Error("an empty picture");
    const scale = Math.min(1, PHOTO_HELD / Math.max(photo.width, photo.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(photo.width * scale);
    canvas.height = Math.round(photo.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(photo.image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    photo.done();
  }
}

/**
 * The square a crop keeps, as it is sent: drawn at the picture's side on `ground`, which shows
 * only where the photo itself is clear.
 */
export function photoSquare(photo: HTMLCanvasElement, crop: Crop, ground: string) {
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIDE;
  canvas.height = AVATAR_SIDE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  const rect = cropRect(photo.width, photo.height, crop);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, AVATAR_SIDE, AVATAR_SIDE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, rect.x, rect.y, rect.side, rect.side, 0, 0, AVATAR_SIDE, AVATAR_SIDE);
  return canvas;
}

/**
 * The adjust step's frame: the square a crop keeps, filling the canvas, the corners outside the
 * circle under `dim` and a hairline circle `line` wide in `ink` round what the circle shows.
 */
export function drawFrame(
  canvas: HTMLCanvasElement,
  photo: HTMLCanvasElement,
  crop: Crop,
  look: { dim: string; ink: string; line: number },
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const side = canvas.width;
  const rect = cropRect(photo.width, photo.height, crop);
  ctx.clearRect(0, 0, side, side);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, rect.x, rect.y, rect.side, rect.side, 0, 0, side, side);
  ctx.beginPath();
  ctx.rect(0, 0, side, side);
  ctx.arc(side / 2, side / 2, side / 2, 0, Math.PI * 2);
  ctx.fillStyle = look.dim;
  ctx.fill("evenodd");
  ctx.beginPath();
  ctx.arc(side / 2, side / 2, side / 2 - look.line / 2, 0, Math.PI * 2);
  ctx.strokeStyle = look.ink;
  ctx.lineWidth = look.line;
  ctx.stroke();
}

/** A canvas as a file of the type asked, or a failure where the browser will not encode it. */
export function encoded(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("not encoded"))),
      type,
      quality,
    ),
  );
}

/**
 * A picture by its address, for the preview, or null where it does not load. Asked without CORS,
 * so a provider's picture shows whatever its host allows; the preview it marks is never sent, as a
 * picture sent is drawn on a canvas of its own.
 */
export function loadPicture(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.referrerPolicy = "no-referrer";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}
