import { STUDIO_PREVIEW_LENGTH, type StudioFill } from "@ws/db/contract";
import { browserAuth } from "../../../../lib/auth/client";
import { type Asset, BUCKET } from "../../../../lib/studio";
import { visual } from "./filing";

async function ask(payload: unknown, signal: AbortSignal) {
  const endpoint = process.env.NEXT_PUBLIC_AI_URL;
  if (!endpoint) throw new Error("AI is unavailable here.");
  const {
    data: { session },
  } = await browserAuth().auth.getSession();
  if (!session) throw new Error("Sign in to use Studio.");
  const response = await fetch(`${endpoint}?task=studio-details`, {
    method: "POST",
    signal,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(payload),
  });
  const answer = await response.json();
  if (!response.ok || !answer.ok)
    throw new Error(
      answer.message ??
        (response.status === 429
          ? "The AI limit was reached. Try again later."
          : "AI is unavailable here."),
    );
  return answer;
}
/** Where in a clip its three moments are taken, so one still does not speak for all of it. */
const MOMENTS = [0.15, 0.5, 0.85];

/** Waits for a picture or a clip to say it is ready, or to fail, within the time there is. */
const until = (el: HTMLElement, ready: string, begin: () => void, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    signal.addEventListener("abort", () => reject(new Error("Preview timed out.")), { once: true });
    el.addEventListener(
      "error",
      () => reject(new Error("This browser could not read a preview.")),
      {
        once: true,
      },
    );
    el.addEventListener(ready, () => resolve(), { once: true });
    begin();
  });

// Canvas exports only visible pixels. No source URL, EXIF fields or file bytes go to the model.
async function preview(a: Asset, signal: AbortSignal) {
  const { data, error } = await browserAuth().storage.from(BUCKET).createSignedUrl(a.id, 120);
  if (error) throw new Error("Could not access this file.");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const within = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
  if (!ctx) throw new Error("Could not read this preview.");

  if (a.mime?.startsWith("image/")) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    await until(image, "load", () => (image.src = data.signedUrl), within);
    return drawn(image.naturalWidth, image.naturalHeight, (w, h) => {
      ctx.drawImage(image, 0, 0, w, h);
    });
  }

  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    await until(video, "loadeddata", () => (video.src = data.signedUrl), within);
    if (!Number.isFinite(video.duration) || !(video.duration > 0))
      throw new Error("Missing video duration.");
    const { videoWidth, videoHeight, duration } = video;
    const shots: ImageBitmap[] = [];
    for (const at of MOMENTS) {
      await until(video, "seeked", () => (video.currentTime = duration * at), within);
      shots.push(await createImageBitmap(video));
    }
    // Side by side, or one above another where the clip is wider than it is tall.
    const across = videoHeight > videoWidth;
    const n = shots.length;
    return drawn(videoWidth * (across ? n : 1), videoHeight * (across ? 1 : n), (w, h) => {
      for (const [i, shot] of shots.entries())
        if (across) ctx.drawImage(shot, (w / n) * i, 0, w / n, h);
        else ctx.drawImage(shot, 0, (h / n) * i, w, h / n);
    });
  } finally {
    video.removeAttribute("src");
    video.load();
  }

  function drawn(width: number, height: number, draw: (w: number, h: number) => void) {
    if (!width || !height) throw new Error("Could not read this preview.");
    for (const side of [768, 640, 448, 288]) {
      const scale = Math.min(1, side / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(scale * width));
      canvas.height = Math.max(1, Math.round(scale * height));
      draw(canvas.width, canvas.height);
      const encoded = canvas.toDataURL("image/jpeg", 0.72).split(",")[1];
      if (encoded && encoded.length <= STUDIO_PREVIEW_LENGTH) return encoded;
    }
    throw new Error("The preview is too large.");
  }
}

/** What a model offers for what is still empty of a file. Nothing of it is saved. */
export async function fillIn(a: Asset, signal: AbortSignal): Promise<StudioFill> {
  const { details } = await ask(
    { id: a.id, updated: a.updated_at, preview: visual(a) ? await preview(a, signal) : "" },
    signal,
  );
  if (!details || typeof details !== "object") throw new Error("Could not read the details.");
  return details;
}
