"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { generateImage } from "../../../../lib/ai";
import { browserAuth } from "../../../../lib/auth/client";
import type { GraphicRun } from "./reads";

/** The picture on show: a run just drawn, or one taken from the history. */
export interface Shown {
  id: string;
  topic: string;
  /** The kind it was drawn as, which decides how it is previewed. */
  kind: string;
  transparent: boolean;
  /** What the picture is shown from: its own bytes just after it is drawn, else its public link. */
  src: string;
  /** Its public link, or null if it could not be stored and so has none. */
  link: string | null;
  /** The composed prompt, used to preserve the display of older single-ink work. */
  prompt: string;
}

/**
 * The tool's draw and show. Drawing asks the `ai` service as the signed-in person; the service
 * stores the picture and gives its path, so a picture has its public link the moment it is drawn
 * and the browser saves nothing. A picture from the history is shown the same way as a new one. The
 * draw refreshes the page so the history has the new run.
 */
export function useStudio({
  variant,
  tone,
  transparent,
  canva = false,
}: {
  /** The kind to draw, an `graphics_prompts` id. */
  variant: string;
  tone: string;
  /** The subject on a transparent ground rather than a scene that fills the frame. */
  transparent: boolean;
  /** Canva's image model draws it, on the connected Canva account's allowance, rather than OpenAI's. */
  canva?: boolean;
}) {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [direction, setDirection] = useState("");
  const [shown, setShown] = useState<Shown | null>(null);
  const [error, setError] = useState("");
  const [drawing, startDrawing] = useTransition();

  const draw = () => {
    const t = topic.trim();
    const brief = direction.trim();
    if (!t || !brief || drawing) return;
    setError("");
    startDrawing(async () => {
      try {
        const client = browserAuth();
        const { data } = await client.auth.getSession();
        const token = data.session?.access_token;
        if (!token) throw new Error("Sign in again to generate images.");
        const image = await generateImage(
          {
            prompt: variant,
            topic: t,
            tone,
            context: brief,
            ...(transparent ? { transparent: true } : {}),
            ...(canva ? { engine: "canva" as const } : {}),
          },
          token,
        );
        setShown({
          id: image.id,
          topic: t,
          kind: variant,
          transparent: image.transparent,
          src: `data:${image.mime};base64,${image.image}`,
          link: image.path
            ? client.storage.from("artwork").getPublicUrl(image.path).data.publicUrl
            : null,
          prompt: image.prompt,
        });
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "The image did not come back. Try again.");
      }
    });
  };

  /** Puts a run from the history on show. */
  const show = (run: GraphicRun) => {
    if (!run.picture) return;
    setError("");
    setShown({
      id: run.id,
      topic: run.topic,
      kind: run.prompt_id,
      transparent: run.transparent,
      src: run.picture,
      link: run.link,
      prompt: run.prompt,
    });
  };

  /** Clears the picture on show, once it is removed. */
  const clear = () => setShown(null);

  return {
    topic,
    setTopic,
    direction,
    setDirection,
    shown,
    error,
    drawing,
    draw,
    show,
    clear,
  };
}

export type Studio = ReturnType<typeof useStudio>;
