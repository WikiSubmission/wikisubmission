import { STUDIO_PREVIEW_LENGTH, type StudioQuote, type StudioSuggestion } from "@ws/db/contract";
import { browserAuth } from "../../../../lib/auth/client";
import { type Asset, BUCKET } from "../../../../lib/studio";
import { visual } from "./filing";

async function ask(payload: unknown, signal: AbortSignal) {
  const endpoint = process.env.NEXT_PUBLIC_AI_URL;
  if (!endpoint) throw new Error("AI tagging is unavailable here.");
  const {
    data: { session },
  } = await browserAuth().auth.getSession();
  if (!session) throw new Error("Sign in to use Studio.");
  const response = await fetch(`${endpoint}?task=studio-tags`, {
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
          : "AI tagging is unavailable here."),
    );
  return answer;
}
export async function getQuote(signal: AbortSignal): Promise<StudioQuote> {
  const { quote } = await ask({ quote: true }, signal);
  if (!quote?.model || !(quote.visual > 0 && quote.text > 0))
    throw new Error("No estimate available.");
  return quote;
}

// Canvas exports only visible pixels. No source URL, EXIF fields or file bytes go to the model.
async function preview(a: Asset, signal: AbortSignal) {
  const { data, error } = await browserAuth().storage.from(BUCKET).createSignedUrl(a.id, 120);
  if (error) throw new Error("Could not access this file.");
  const image = a.mime?.startsWith("image/") ? new Image() : document.createElement("video");
  image.crossOrigin = "anonymous";
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
  try {
    await new Promise<void>((resolve, reject) => {
      timeout.throwIfAborted();
      timeout.addEventListener("abort", () => reject(new Error("Preview timed out.")), {
        once: true,
      });
      image.onerror = () => reject(new Error("This browser could not read a preview."));
      if (image instanceof HTMLVideoElement) {
        image.muted = true;
        image.playsInline = true;
        image.onloadedmetadata = () => {
          if (Number.isFinite(image.duration) && image.duration > 0)
            image.currentTime = image.duration / 2;
          else reject(new Error("Missing video duration."));
        };
        image.onseeked = () => resolve();
      } else image.onload = () => resolve();
      image.src = data.signedUrl;
    });
    const [w, h] =
      image instanceof HTMLVideoElement
        ? [image.videoWidth, image.videoHeight]
        : [image.naturalWidth, image.naturalHeight];
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx || !w || !h) throw new Error("Could not read this preview.");
    for (const side of [640, 448, 288]) {
      const scale = Math.min(1, side / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(scale * w));
      canvas.height = Math.max(1, Math.round(scale * h));
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL("image/jpeg", 0.72).split(",")[1];
      if (encoded && encoded.length <= STUDIO_PREVIEW_LENGTH) return encoded;
    }
    throw new Error("The preview is too large.");
  } finally {
    image.removeAttribute("src");
    if (image instanceof HTMLVideoElement) image.load();
  }
}
export async function suggest(
  a: Asset,
  quote: StudioQuote,
  signal: AbortSignal,
): Promise<StudioSuggestion[]> {
  const jpeg = visual(a) ? await preview(a, signal) : "";
  const result = await ask(
    {
      id: a.id,
      updated: a.updated_at,
      consent: true,
      preview: jpeg,
      model: quote.model,
      budget: jpeg ? quote.visual : quote.text,
    },
    signal,
  );
  if (!Array.isArray(result.suggestions)) throw new Error("Could not read the suggestions.");
  return result.suggestions;
}
