/** Where in a clip its moments are taken, so one frame does not speak for all of it. */
const MOMENTS = [0.15, 0.5, 0.85];
/** The most a look may take: a clip whose index stands at its end is slow to begin. */
const WITHIN = 45_000;

export interface Look {
  width: number;
  height: number;
  /** The picture, or a clip's moments in their order, each no larger than was asked. */
  shots: HTMLCanvasElement[];
}

/** Waits for a picture or a clip to say it is ready, or to fail, within the time there is. */
const until = (el: HTMLElement, ready: string, begin: () => void, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const once = { once: true };
    signal.addEventListener("abort", () => reject(new Error("The file took too long.")), once);
    el.addEventListener("error", () => reject(new Error("This browser cannot open it.")), once);
    el.addEventListener(ready, () => resolve(), once);
    begin();
  });

export function drawn(from: CanvasImageSource, width: number, height: number, side: number) {
  if (!width || !height) throw new Error("This browser cannot open it.");
  const scale = Math.min(1, side / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(scale * width));
  canvas.height = Math.max(1, Math.round(scale * height));
  canvas.getContext("2d")?.drawImage(from, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** A shot's points, few enough to weigh. */
function points(shot: HTMLCanvasElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx?.drawImage(shot, 0, 0, 32, 32);
  return ctx?.getImageData(0, 0, 32, 32).data ?? new Uint8ClampedArray();
}
/** Whether every point of it is there: a frame not decoded yet draws nothing at all. */
export function whole(shot: HTMLCanvasElement) {
  const data = points(shot);
  for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) < 250) return false;
  return data.length > 0;
}
/** How much there is to see in it: a black or a blank frame says least. */
export function telling(shot: HTMLCanvasElement) {
  const data = points(shot);
  let sum = 0;
  let squares = 0;
  for (let i = 0; i < data.length; i += 4) {
    const light = 0.3 * (data[i] ?? 0) + 0.59 * (data[i + 1] ?? 0) + 0.11 * (data[i + 2] ?? 0);
    sum += light;
    squares += light * light;
  }
  const n = data.length / 4 || 1;
  return squares / n - (sum / n) ** 2;
}

/** A moment of a clip. Safari says it has moved there before it can draw it, so it is asked again. */
async function moment(video: HTMLVideoElement, side: number, signal: AbortSignal) {
  for (let tries = 0; ; tries++) {
    signal.throwIfAborted();
    const shot = drawn(video, video.videoWidth, video.videoHeight, side);
    if (whole(shot)) return shot;
    if (tries === 10) {
      // Playing makes it decode what stands under the head.
      await video.play().catch(() => {});
      video.pause();
    }
    await new Promise((go) => setTimeout(go, 150));
  }
}

/** Opens a picture or a clip out of sight and draws what is in it. Only its pixels come of it. */
export async function look(
  src: string,
  mime: string,
  side: number,
  stop: AbortSignal,
  moments: readonly number[] = MOMENTS,
): Promise<Look> {
  const signal = AbortSignal.any([stop, AbortSignal.timeout(WITHIN)]);
  if (mime.startsWith("image/")) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    await until(image, "load", () => (image.src = src), signal);
    const { naturalWidth: width, naturalHeight: height } = image;
    return { width, height, shots: [drawn(image, width, height, side)] };
  }
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    await until(video, "loadeddata", () => (video.src = src), signal);
    const { duration, videoWidth: width, videoHeight: height } = video;
    if (!Number.isFinite(duration) || duration <= 0)
      throw new Error("This browser cannot open it.");
    const shots: HTMLCanvasElement[] = [];
    for (const at of moments) {
      await until(video, "seeked", () => (video.currentTime = duration * at), signal);
      shots.push(await moment(video, side, signal));
    }
    return { width, height, shots };
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}
