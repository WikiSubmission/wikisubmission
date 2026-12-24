import { STUDIO_PREVIEW_LENGTH, type StudioFill } from "@ws/db/contract";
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

/** A picture, or a clip's moments as one, small enough to send. Only its visible pixels go. */
async function preview(a: Asset, signal: AbortSignal) {
  const { data, error } = await browserAuth().storage.from(BUCKET).createSignedUrl(a.id, 120);
  if (error) throw new Error("This file could not be opened.");
  const { width, height, shots } = await look(data.signedUrl, a.mime ?? "", 768, signal);
  // Side by side, or one above another where the clip is wider than it is tall.
  const across = height > width;
  const n = shots.length;
  const [w, h] = across ? [width * n, height] : [width, height * n];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  for (const side of [768, 640, 448, 288]) {
    const scale = Math.min(1, side / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(scale * w));
    canvas.height = Math.max(1, Math.round(scale * h));
    if (!ctx) break;
    // What can be seen through is sent on white, as a page would show it, not as black.
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const [each, tall] = across
      ? [canvas.width / n, canvas.height]
      : [canvas.width, canvas.height / n];
    for (const [i, shot] of shots.entries())
      ctx.drawImage(shot, across ? each * i : 0, across ? 0 : tall * i, each, tall);
    const encoded = canvas.toDataURL("image/jpeg", 0.72).split(",")[1];
    if (encoded && encoded.length <= STUDIO_PREVIEW_LENGTH) return encoded;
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
