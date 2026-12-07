import { cn, Geometry, Text } from "@ws/ui";
import { day } from "../../_frame/when";
import type { GraphicRun } from "./reads";

/**
 * A run as a tile, wherever the history is shown:
 * the picture alone in the proportion a graphic stands in, so nothing but the picture competes with
 * it. What the run was is its label and tooltip. A tile stands in a `group` frame beside a remove
 * badge (`DeleteImage`), which it reveals when hovered; the tile itself is a `CardLink`, the card
 * and its focus ring, and these are the places it takes inside it: the picture to the card's
 * edges. A run with no picture (one whose picture was never stored publicly) is a tone with its
 * topic, so it can still be told apart.
 */
export const tileClass = (run: GraphicRun) =>
  cn(
    "relative isolate flex aspect-gallery w-full min-w-0 flex-col overflow-hidden text-start",
    run.picture && "p-0",
  );

/** Whether a run's picture is an SVG: Claude drew it. */
const isSvg = (run: Pick<GraphicRun, "image_path">) => Boolean(run.image_path?.endsWith(".svg"));

/** What a run was, in words: its topic, what it was drawn as, by what, whether transparent, and the day. */
export const runLabel = (run: GraphicRun, kinds: Map<string, string>) =>
  `${run.topic}, ${kinds.get(run.prompt_id) ?? run.prompt_id}${isSvg(run) ? ", SVG by Claude" : ""}${
    run.transparent ? ", transparent" : ""
  }, ${day(run.created_at)}`;

/** Older encyclopedia-plate runs were neutral ink and still need inversion on a dark tile. */
export const isLegacyInk = (prompt: string) =>
  /encyclopedia plate|single ink|cross-hatching and stipple/i.test(prompt);

/** What a tile holds: the picture, or the tone and topic where there is none. */
export function TileFace({ run }: { run: GraphicRun }) {
  return run.picture ? (
    // biome-ignore lint/performance/noImgElement: a picture in the public artwork bucket, not a site asset
    <img
      src={run.picture}
      alt=""
      loading="lazy"
      decoding="async"
      className={cn(
        "size-full",
        run.transparent ? "object-contain" : "object-cover",
        isLegacyInk(run.prompt) && "dark:invert",
      )}
    />
  ) : (
    <>
      <Geometry seed={run.prompt_id} tone="plum" intensity="fill" plain />
      <Text as="span" font="label" color="on-tile">
        {run.topic}
      </Text>
    </>
  );
}
