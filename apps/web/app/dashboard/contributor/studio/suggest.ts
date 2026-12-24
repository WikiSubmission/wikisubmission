import { STUDIO_MOMENTS, STUDIO_PREVIEW_LENGTH, type StudioFill } from "@ws/db/contract";
import { browserAuth } from "../../../../lib/auth/client";
import { type Asset, BUCKET } from "../../../../lib/studio";
import { visual } from "./filing";
import { look } from "./look";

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

/** Separate frames keep the layout of a contact sheet out of the scene. Only its visible pixels go. */
async function preview(a: Asset, signal: AbortSignal) {
  const { data, error } = await browserAuth().storage.from(BUCKET).createSignedUrl(a.id, 120);
  if (error) throw new Error("This file could not be opened.");
  const { shots } = await look(data.signedUrl, a.mime ?? "", 768, signal, STUDIO_MOMENTS);
  const limit = Math.floor(STUDIO_PREVIEW_LENGTH / shots.length);
  const images = shots.map((shot) => jpeg(shot, limit));
  return images.length === 1 ? images[0] : images;
}

function jpeg(shot: HTMLCanvasElement, limit: number) {
  const { width: w, height: h } = shot;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  for (const side of [768, 640, 512, 416, 320, 240, 160]) {
    const scale = Math.min(1, side / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(scale * w));
    canvas.height = Math.max(1, Math.round(scale * h));
    if (!ctx) break;
    // What can be seen through is sent on white, as a page would show it, not as black.
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(shot, 0, 0, canvas.width, canvas.height);
    const encoded = canvas.toDataURL("image/jpeg", 0.72).split(",")[1];
    if (encoded && encoded.length <= limit) return encoded;
  }
  throw new Error("No small picture of it could be made.");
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
