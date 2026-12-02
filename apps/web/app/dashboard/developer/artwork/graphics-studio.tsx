"use client";

import {
  DisclosureGroup,
  DisclosureSwitch,
  GEOMETRY_TONES,
  Geometry,
  type GeometryTone,
  Grid,
  Text,
  VStack,
} from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import {
  canBeTransparent,
  DEFAULT_TONE,
  GRAPHICS,
  promptsOf,
} from "../../../../lib/dashboard/artwork";
import {
  GroundCheck,
  History,
  Outcome,
  PromptOption,
  ToneOption,
  TopicBar,
  VariantOption,
} from "./parts";
import type { ArtworkPrompt, GraphicRun } from "./reads";
import { isLegacyInk } from "./tiles";
import { useStudio } from "./use-studio";

/**
 * The Graphics studio. A short name identifies the run and its file; a substantial creative
 * direction drives the scene. The picture beneath shows the name until a result replaces it.
 * Variant, palette, transparency and the editable prompt stack sit alongside it. Transparent is
 * offered only where the variant has an override, and its full color is checked on light and dark
 * grounds. Below, every variant shares one filterable history.
 */
export function GraphicsStudio({
  prompts,
  tones,
  runs,
  more,
  opened,
}: {
  prompts: ArtworkPrompt[];
  tones: ArtworkPrompt[];
  /** The history's first page. */
  runs: GraphicRun[];
  /** Whether older runs remain beyond it. */
  more: boolean;
  /** A run to open on, from a link to its picture: put on show as the panel loads. */
  opened?: GraphicRun;
}) {
  const variants = GRAPHICS.variants.flatMap((id) => prompts.find((p) => p.id === id) ?? []);
  const [variant, setVariant] = useState<string>(GRAPHICS.default);
  const [tone, setTone] = useState(DEFAULT_TONE);
  const [wantsTransparent, setTransparent] = useState(false);
  // Canva's image model cannot leave the ground transparent, so the two exclude each other.
  const [canva, setCanva] = useState(false);
  const transparentOffered = canBeTransparent(prompts, variant) && !canva;
  const transparent = wantsTransparent && transparentOffered;
  const studio = useStudio({ variant, tone, transparent, canva });
  const { topic, shown, drawing } = studio;
  const on = shown && !drawing ? shown : null;
  const chosen = variants.find((v) => v.id === variant);
  const top = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: opens once, as the panel loads
  useEffect(() => {
    if (opened) {
      studio.show(opened);
      if (variants.some((v) => v.id === opened.prompt_id)) setVariant(opened.prompt_id);
      setTransparent(opened.transparent);
    }
  }, []);

  // The placeholder takes the palette's matching geometry tone where the UI has one.
  const tileTone: GeometryTone = (GEOMETRY_TONES as readonly string[]).includes(tone)
    ? (tone as GeometryTone)
    : "plum";
  const title = topic.trim();
  const kinds = new Map(variants.map((v) => [v.id, v.title]));

  return (
    <VStack spacing="lg">
      <Grid cols={3} spacing="lg" alignment="top">
        <VStack spacing="md" className="min-w-0 md:col-span-2">
          <VStack ref={top} spacing="xs">
            <Text as="h1" font="heading">
              Make a graphic
            </Text>
            <Text font="caption">
              Name the piece, then describe the image you want. The shared art direction keeps it in
              the same family as the rest.
            </Text>
          </VStack>
          <TopicBar studio={studio} placeholder="Mercy, Library backdrop, Community" />
          {on?.transparent ? (
            <GroundCheck src={on.src} invertDark={isLegacyInk(on.prompt)} />
          ) : (
            <div className="relative isolate flex aspect-gallery flex-col rounded-card p-md">
              <Geometry
                seed={on?.kind ?? variant}
                tone={tileTone}
                intensity="fill"
                plain
                backdrop={on ? on.src : undefined}
              />
              {/* The topic stands on the tile until the picture does; a graphic never carries words. */}
              {on ? null : (
                <Text as="span" font="heading" color="on-tile">
                  {title || chosen?.title || "Graphic"}
                </Text>
              )}
            </div>
          )}
          <Outcome studio={studio} />
        </VStack>

        <DisclosureGroup>
          {transparentOffered ? (
            <DisclosureSwitch label="Transparent" checked={transparent} onChange={setTransparent} />
          ) : null}
          <DisclosureSwitch label="Draw with Canva" checked={canva} onChange={setCanva} />
          <VariantOption variants={variants} variant={variant} onChange={setVariant} />
          <ToneOption tones={tones} tone={tone} onChange={setTone} />
          <PromptOption prompts={promptsOf(prompts, variant)} tones={tones} tone={tone} />
        </DisclosureGroup>
      </Grid>

      <History
        runs={runs}
        more={more}
        kinds={kinds}
        studio={{
          ...studio,
          // A picture chosen from the history goes to the top, where the picture is shown.
          show: async (run) => {
            await studio.show(run);
            top.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
          },
        }}
      />
    </VStack>
  );
}
