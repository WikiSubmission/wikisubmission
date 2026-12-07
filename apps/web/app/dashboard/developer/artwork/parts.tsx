"use client";

import {
  Button,
  CardLink,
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
  useToast,
  VStack,
} from "@ws/ui";
import { useEffect, useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { MAX_CONTEXT } from "../../../../lib/dashboard/artwork";
import { tried } from "../../../../lib/dashboard/refusals";
import { Labeled } from "../../_frame/compose";
import { Group } from "../../_frame/tab-page";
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
  const { toast, show } = useToast();
  const on = shown && !drawing ? shown : null;
  return (
    <>
      {on ? <Text font="subhead">{on.topic}</Text> : null}
      {error ? <Failure why={error} /> : null}
      {toast}
      {on?.link ? (
        <HStack>
          <Input
            readOnly
            value={on.link}
            aria-label="Public link"
            className="min-w-0 flex-1"
            onFocus={(e) => e.target.select()}
          />
          <GlyphButton
            aria-label="Copy the link"
            onClick={async () => {
              if (await copyLink(on.link ?? "")) show("Link copied");
            }}
          >
            <CopyGlyph />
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
 * Copies the link and says whether it did, so the caller can say so in a toast. Where the
 * clipboard is refused, the selected field and the browser's own copy stand in. When neither
 * copies, the link stays selected in its field and nothing is said.
 */
async function copyLink(link: string) {
  try {
    await navigator.clipboard.writeText(link);
    return true;
  } catch {
    const field = document.querySelector<HTMLInputElement>('input[aria-label="Public link"]');
    field?.select();
    return Boolean(field) && document.execCommand("copy");
  }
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
          {"{topic}"} is the topic, {"{concept}"} the art direction's scene, {"{treatment}"} the
          prompt of that name. Lines that begin with a dash are choices; each run takes one.
        </Text>
      </VStack>
    </Disclosure>
  );
}

/**
 * One prompt's text, saved on its own. Its edits go to content_changes like any content. Save
 * stands beneath it always, closed until the text differs from what is saved, so nothing moves as
 * the text changes; Generate is the one action that leads. A refusal (a prompt over the length
 * kept) is a toast, and so is a save.
 */
function PromptEditor({ prompt }: { prompt: ArtworkPrompt }) {
  const [body, setBody] = useState(prompt.body);
  // What is saved: the prompt as read, then each body saved here until the page reads it anew.
  const [saved, setSaved] = useState(prompt.body);
  const [why, setWhy] = useState("");
  const [saving, start] = useTransition();
  const { toast, show } = useToast();
  const changed = body.trim() !== saved.trim();
  const id = `prompt-${prompt.id}`;
  return (
    <VStack spacing="xs">
      <Labeled id={id} label={prompt.title}>
        <TextArea id={id} rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
      </Labeled>
      <HStack>
        <Button
          disabled={!changed || saving}
          aria-busy={saving}
          onClick={() =>
            start(async () => {
              setWhy("");
              const refused = await tried(savePrompt(prompt.id, body, prompt.updated_at));
              if (refused) {
                setWhy(refused);
                return;
              }
              setSaved(body);
              show("Prompt saved");
            })
          }
        >
          Save
        </Button>
      </HStack>
      {why ? <Failure why={why} /> : null}
      {toast}
    </VStack>
  );
}

/**
 * The pictures made, newest first, as tiles (`tiles.tsx`), a page at
 * a time: Show more reads the runs older than the last one shown, and a page that does not come
 * says so in a toast. Pressing one puts it on show above, with its link; the badge at its corner
 * removes it, after asking. A fresh first page,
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
  const [failed, setFailed] = useState("");
  const [loading, start] = useTransition();
  useEffect(() => {
    const floor = runs.at(-1)?.id;
    setShown((prior) =>
      floor === undefined ? [] : [...runs, ...prior.filter((r) => r.id < floor)],
    );
  }, [runs]);
  const showMore = () =>
    start(async () => {
      setFailed("");
      try {
        const page = await olderGraphics(shown.at(-1)?.id);
        setShown((prior) => [
          ...prior,
          ...page.runs.filter((r) => !prior.some((p) => p.id === r.id)),
        ]);
        setOlder(page.more);
      } catch {
        setFailed("The older pictures did not load.");
      }
    });
  if (!shown.length) return null;
  const filtered = variant === "all" ? shown : shown.filter((r) => r.prompt_id === variant);
  return (
    <Group id="artwork-history" title="History">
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
              <CardLink
                as="button"
                type="button"
                disabled={!r.picture}
                title={what}
                aria-label={what}
                selected={studio.shown?.id === r.id}
                onClick={() => studio.show(r)}
                className={cn(tileClass(r), "disabled:cursor-default")}
              >
                <TileFace run={r} />
              </CardLink>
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
        <HStack>
          <Button disabled={loading} aria-busy={loading} onClick={showMore}>
            Show more
          </Button>
        </HStack>
      ) : null}
      {failed ? <Failure why={failed} /> : null}
    </Group>
  );
}

/**
 * The topic and the action, the one row the tool asks anything in, at the head of the panel so a
 * topic is typed before the picture it becomes. While a picture is drawn the fields stay where
 * they are, closed, and the button keeps its full width, so nothing on the panel moves.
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
      <Labeled id="artwork-name" label={label}>
        <Input
          id="artwork-name"
          value={topic}
          maxLength={160}
          disabled={drawing}
          onChange={(e) => setTopic(e.target.value)}
          placeholder={placeholder}
        />
      </Labeled>
      <Labeled id="artwork-direction" label="Creative direction">
        <TextArea
          id="artwork-direction"
          rows={7}
          maxLength={MAX_CONTEXT}
          value={direction}
          disabled={drawing}
          onChange={(e) => setDirection(e.target.value)}
          placeholder="Describe the subject, setting, mood, colors, light, point of view, and where the important details should sit."
        />
      </Labeled>
      <Button
        variant="primary"
        type="submit"
        size="large"
        // Busy, not disabled: the wait stays at full strength, and a press while drawing does
        // nothing, since draw() returns.
        disabled={!drawing && (!topic.trim() || !direction.trim())}
        aria-busy={drawing}
        className="w-full"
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
