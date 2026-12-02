"use client";

import {
  Button,
  CheckGlyph,
  Chip,
  ChipGroup,
  CopyGlyph,
  cn,
  Disclosure,
  GlyphButton,
  Grid,
  HStack,
  Input,
  Text,
  TextArea,
  ThinkingStar,
  VStack,
} from "@ws/ui";
import { useEffect, useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { MAX_CONTEXT } from "../../../../lib/dashboard/artwork";
import { tried } from "../../../../lib/dashboard/refusals";
import { olderGraphics, savePrompt } from "./actions";
import { DeleteImage } from "./delete-image";
import type { ArtworkPrompt, GraphicRun } from "./reads";
import { runLabel, TileFace, tileClass } from "./tiles";
import type { Studio } from "./use-studio";

/**
 * Said in the Generate button while an image is drawn, a new one each pass of the star, as the
 * assistant's are while it answers: the steps of an engraved plate, the look every graphic is
 * drawn in, none claiming more than a wait.
 */
const ARTWORK_PROGRESS = [
  "Reading your direction",
  "Choosing the scene",
  "Framing the composition",
  "Balancing the palette",
  "Building light and depth",
  "Finishing the details",
] as const;

/** A folded row with a label and, at its far side, what it is set to. */
function OptionSummary({ label, value }: { label: string; value: string }) {
  return (
    <HStack as="span" className="justify-between">
      <Text as="span" font="label-sm" color="secondary">
        {label}
      </Text>
      <Text as="span" font="subhead" color="tertiary">
        {value}
      </Text>
    </HStack>
  );
}

/**
 * What follows a picture: the prompt that was entered for it, exactly as typed and nothing more (not
 * the prompt the model was sent, nor the scene the art director made of it), a refusal, and its
 * public link with a button to copy it. The link is there from the moment the picture is drawn,
 * since the service stores it; a picture that could not be stored says so, and has none.
 */
export function Outcome({ studio }: { studio: Studio }) {
  const { shown, drawing, error } = studio;
  const [copied, setCopied] = useState(false);
  const on = shown && !drawing ? shown : null;
  return (
    <>
      {on ? <Text font="subhead">{on.topic}</Text> : null}
      {error ? <Failure why={error} /> : null}
      {on?.link ? (
        <HStack>
          <Input
            readOnly
            value={on.link}
            aria-label="Public link"
            className="h-hit-sm min-w-0 flex-1"
            onFocus={(e) => e.target.select()}
          />
          <GlyphButton
            aria-label={copied ? "Copied" : "Copy the link"}
            onClick={() => copyLink(on.link ?? "", setCopied)}
          >
            {copied ? <CheckGlyph /> : <CopyGlyph />}
          </GlyphButton>
        </HStack>
      ) : null}
      {on && !on.link ? (
        <Text font="subhead" color="tertiary">
          This picture could not be stored, so it has no link. Draw it again.
        </Text>
      ) : null}
    </>
  );
}

/**
 * Copies the link, and swaps the copy glyph for a check of the same size for a moment to say it
 * worked. Where the clipboard is refused, the selected field and the browser's own copy stand in.
 * When neither copies, the link stays selected in its field and no check is shown.
 */
async function copyLink(link: string, setCopied: (on: boolean) => void) {
  let copied = true;
  try {
    await navigator.clipboard.writeText(link);
  } catch {
    const field = document.querySelector<HTMLInputElement>('input[aria-label="Public link"]');
    field?.select();
    copied = Boolean(field) && document.execCommand("copy");
  }
  if (!copied) return;
  setCopied(true);
  setTimeout(() => setCopied(false), 1500);
}

/** The palette: a row of chips, indigo unless one is chosen. */
export function ToneOption({
  tones,
  tone,
  onChange,
}: {
  tones: ArtworkPrompt[];
  tone: string;
  onChange: (tone: string) => void;
}) {
  if (!tones.length) return null;
  const castOf = tones.find((t) => t.id === `tone-${tone}`);
  const title = (value: string) => value.replace(/ (cast|palette)$/, "");
  return (
    <Disclosure
      summary={<OptionSummary label="Palette" value={castOf ? title(castOf.title) : tone} />}
    >
      <ChipGroup label="Color palette" scroll>
        {tones.map((t) => {
          const name = t.id.slice("tone-".length);
          return (
            <Chip
              key={t.id}
              selected={name === tone}
              aria-pressed={name === tone}
              onClick={() => onChange(name)}
            >
              {title(t.title)}
            </Chip>
          );
        })}
      </ChipGroup>
    </Disclosure>
  );
}

/** The variants of a graphic: the default first, then the short list of narrower uses. */
export function VariantOption({
  variants,
  variant,
  onChange,
}: {
  variants: ArtworkPrompt[];
  variant: string;
  onChange: (variant: string) => void;
}) {
  if (variants.length < 2) return null;
  const chosen = variants.find((v) => v.id === variant);
  return (
    <Disclosure summary={<OptionSummary label="Variant" value={chosen?.title ?? variant} />}>
      <ChipGroup label="Variant" scroll>
        {variants.map((v) => (
          <Chip
            key={v.id}
            selected={v.id === variant}
            aria-pressed={v.id === variant}
            onClick={() => onChange(v.id)}
          >
            {v.title}
          </Chip>
        ))}
      </ChipGroup>
    </Disclosure>
  );
}

/**
 * The prompts the chosen variant is drawn from, each editable, with the chosen cast beside them.
 * The prompt a picture was drawn from is shown with the picture, not here. The house prompt and the parts it names are shared by every variant, so an
 * edit to one shows in all of them.
 */
export function PromptOption({
  prompts,
  tones,
  tone,
}: {
  prompts: ArtworkPrompt[];
  tones: ArtworkPrompt[];
  tone: string;
}) {
  const cast = tones.find((t) => t.id === `tone-${tone}`);
  const shown = cast ? [...prompts, cast] : prompts;
  return (
    <Disclosure
      summary={
        <Text as="span" font="label-sm" color="secondary">
          Prompt
        </Text>
      }
    >
      <VStack spacing="md">
        {shown.map((p) => (
          <PromptEditor key={`${p.id}:${p.updated_at}`} prompt={p} />
        ))}
        <Text font="caption">
          {"{topic}"} marks where the topic goes, {"{concept}"} the scene the art direction writes
          for it, and a prompt named in braces, such as {"{treatment}"}, puts that prompt in its
          place. A prompt written as lines that begin with a dash is a set of choices: each run
          takes one. Every edit is logged in Content changes.
        </Text>
      </VStack>
    </Disclosure>
  );
}

/**
 * One prompt's text, saved on its own. Its edits go to content_changes like any content. A save
 * that is refused says why, such as a prompt over the length kept.
 */
function PromptEditor({ prompt }: { prompt: ArtworkPrompt }) {
  const [body, setBody] = useState(prompt.body);
  const [state, setState] = useState<"" | "saved" | "failed">("");
  const [why, setWhy] = useState("");
  const [saving, start] = useTransition();
  const changed = body.trim() !== prompt.body.trim();
  return (
    <VStack spacing="xs">
      <Text as="span" font="label-sm" color="secondary">
        {prompt.title}
      </Text>
      <TextArea
        aria-label={prompt.title}
        rows={5}
        value={body}
        onChange={(e) => {
          setBody(e.target.value);
          setState("");
        }}
      />
      {changed || state ? (
        <HStack>
          {changed ? (
            <Button
              variant="primary"
              disabled={saving}
              onClick={() =>
                start(async () => {
                  const refused = await tried(savePrompt(prompt.id, body, prompt.updated_at));
                  setWhy(refused ?? "");
                  setState(refused ? "failed" : "saved");
                })
              }
            >
              {saving ? "Saving" : "Save"}
            </Button>
          ) : null}
          {state ? (
            <Text
              as="span"
              font="caption"
              color={state === "failed" ? "danger" : "secondary"}
              aria-live="polite"
            >
              {state === "failed" ? why : "Saved"}
            </Text>
          ) : null}
        </HStack>
      ) : null}
    </VStack>
  );
}

/**
 * The pictures made, newest first, as tiles (`tiles.tsx`), a page at
 * a time: Show more reads the runs older than the last one shown. Pressing one puts it on show
 * above, with its link; the badge at its corner removes it, after asking. A fresh first page,
 * after a picture is drawn or removed, joins the older pages already read rather than replacing
 * them, so nothing shown drops out between the two.
 */
export function History({
  runs,
  more,
  kinds,
  studio,
}: {
  /** The history's first page, as the server last read it. */
  runs: GraphicRun[];
  /** Whether older runs remain beyond that page. */
  more: boolean;
  /** The variants' titles, by id. */
  kinds: Map<string, string>;
  studio: Studio;
}) {
  const [shown, setShown] = useState(runs);
  // Whether older runs remain, once a page of them has been read; until then, the server's word.
  const [older, setOlder] = useState<boolean | null>(null);
  const [variant, setVariant] = useState("all");
  const [failed, setFailed] = useState(false);
  const [loading, start] = useTransition();
  useEffect(() => {
    const floor = runs.at(-1)?.id;
    setShown((prior) =>
      floor === undefined ? [] : [...runs, ...prior.filter((r) => r.id < floor)],
    );
  }, [runs]);
  const showMore = () =>
    start(async () => {
      setFailed(false);
      try {
        const page = await olderGraphics(shown.at(-1)?.id);
        setShown((prior) => [
          ...prior,
          ...page.runs.filter((r) => !prior.some((p) => p.id === r.id)),
        ]);
        setOlder(page.more);
      } catch {
        setFailed(true);
      }
    });
  if (!shown.length) return null;
  const filtered = variant === "all" ? shown : shown.filter((r) => r.prompt_id === variant);
  return (
    <VStack spacing="md">
      <Text as="h2" font="heading">
        History
      </Text>
      {kinds.size > 1 ? (
        <ChipGroup label="Filter history" scroll>
          <Chip
            selected={variant === "all"}
            aria-pressed={variant === "all"}
            onClick={() => setVariant("all")}
          >
            All
          </Chip>
          {[...kinds].map(([id, title]) => (
            <Chip
              key={id}
              selected={variant === id}
              aria-pressed={variant === id}
              onClick={() => setVariant(id)}
            >
              {title}
            </Chip>
          ))}
        </ChipGroup>
      ) : null}
      <Grid cols={2} lg={3}>
        {filtered.map((r) => {
          const what = runLabel(r, kinds);
          return (
            <div key={r.id} className="group relative min-w-0">
              <button
                type="button"
                disabled={!r.picture}
                title={what}
                aria-label={what}
                aria-pressed={studio.shown?.id === r.id}
                onClick={() => studio.show(r)}
                className={cn(tileClass(r), "disabled:cursor-default aria-pressed:border-ink-1")}
              >
                <TileFace run={r} />
              </button>
              <DeleteImage
                id={r.id}
                label={what}
                onSite={r.onSite}
                onRemoved={() => {
                  setShown((prior) => prior.filter((p) => p.id !== r.id));
                  if (studio.shown?.id === r.id) studio.clear();
                }}
              />
            </div>
          );
        })}
      </Grid>
      {(older ?? more) ? (
        <HStack wrap>
          <Button disabled={loading} aria-busy={loading} onClick={showMore}>
            {loading ? "Loading" : "Show more"}
          </Button>
          {failed ? (
            <Text as="span" font="caption" color="danger" aria-live="polite">
              The older pictures did not load.
            </Text>
          ) : null}
        </HStack>
      ) : null}
    </VStack>
  );
}

/**
 * The topic and the action, the one row the tool asks anything in, at the head of the panel so a
 * topic is typed before the picture it becomes.
 */
export function TopicBar({
  studio,
  placeholder,
  label = "Topic",
}: {
  studio: Studio;
  placeholder: string;
  label?: string;
}) {
  const { topic, setTopic, direction, setDirection, drawing, draw } = studio;
  return (
    <VStack
      as="form"
      spacing="sm"
      className="w-full"
      onSubmit={(e) => {
        e.preventDefault();
        draw();
      }}
    >
      {drawing ? null : (
        <>
          <VStack spacing="xs">
            <Text as="label" htmlFor="artwork-name" font="label-sm" color="secondary">
              {label}
            </Text>
            <Input
              id="artwork-name"
              value={topic}
              maxLength={160}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={placeholder}
            />
          </VStack>
          <VStack spacing="xs">
            <Text as="label" htmlFor="artwork-direction" font="label-sm" color="secondary">
              Creative direction
            </Text>
            <TextArea
              id="artwork-direction"
              rows={7}
              maxLength={MAX_CONTEXT}
              value={direction}
              onChange={(e) => setDirection(e.target.value)}
              placeholder="Describe the subject, setting, mood, colors, light, point of view, and where the important details should sit."
            />
            <Text font="caption">
              Be specific. These details guide both the art director and the image model; the shared
              prompts handle the house style and placement rules.
            </Text>
          </VStack>
        </>
      )}
      <Button
        variant="primary"
        type="submit"
        size="large"
        // Busy, not disabled: the wait stays at full strength, and a press while drawing does
        // nothing, since draw() returns.
        disabled={!drawing && (!topic.trim() || !direction.trim())}
        aria-busy={drawing}
        className={drawing ? "w-full" : undefined}
      >
        {drawing ? (
          <ThinkingStar
            label="Generating the image"
            messages={ARTWORK_PROGRESS}
            className="text-current"
          />
        ) : (
          "Generate"
        )}
      </Button>
    </VStack>
  );
}

/**
 * A transparent graphic must work on either appearance without changing its colors. This shows it
 * on the two grounds side by side. `invertDark` remains only for older neutral-ink runs.
 */
const GROUND = {
  light: "bg-[Canvas] [color-scheme:light]", // tokens-allow: the system Canvas color, forced per panel
  dark: "bg-[Canvas] [color-scheme:dark]", // tokens-allow: the system Canvas color, forced per panel
} as const;

export function GroundCheck({ src, invertDark = false }: { src: string; invertDark?: boolean }) {
  return (
    <Grid cols={2}>
      {(["light", "dark"] as const).map((ground) => (
        <div
          key={ground}
          className={cn(
            "flex aspect-gallery items-center justify-center overflow-hidden rounded-card",
            GROUND[ground],
          )}
        >
          {/* biome-ignore lint/performance/noImgElement: a picture held in the browser or in the public artwork bucket, not a site asset */}
          <img
            src={src}
            alt=""
            className={cn("size-full object-contain", ground === "dark" && invertDark && "invert")}
            decoding="async"
          />
        </div>
      ))}
    </Grid>
  );
}
