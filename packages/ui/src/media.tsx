"use client";

import {
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  useState,
} from "react";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { SelectionMark, Slider } from "./fields.tsx";
import { clock } from "./format.ts";
import { Geometry } from "./geometry.tsx";
import { type GeometryKind, type GeometryTone, geometryFor } from "./geometry-seed.ts";
import { useGlance } from "./glance.ts";
import {
  MusicGlyph,
  MuteGlyph,
  PauseGlyph,
  PlayGlyph,
  RepeatGlyph,
  VolumeGlyph,
} from "./icons.tsx";
import { LaidPicture } from "./laid-picture.tsx";
import { LinkElement } from "./link.tsx";
import { LiquidGlass } from "./liquid-glass.tsx";
import { Popover } from "./popover.tsx";
import { Seek } from "./seek.tsx";
import { ThinkingStar } from "./thinking.tsx";
import { TileField } from "./tile-field.tsx";
import { TrackWords } from "./track-words.tsx";

/*
 * Media: the pieces a player and a catalog of tracks are made of, as Apple Music sets them. A
 * track's artwork is square; a list of tracks is rows of artwork, title and credit; a shelf is
 * tiles of artwork with the words beneath; a track's place is a scrubber with the time gone and
 * the time left. The live track is the accent's, as anything that plays is.
 */

const ARTWORK_SIZE = {
  /** 32, in a mini player. */
  small: "size-hit-sm rounded-control",
  /** 44, at the head of a row. */
  regular: "size-hit rounded-control",
  /** The width it is given: a tile's. */
  fill: "w-full rounded-card",
  /** At a page's head: its column's width on a phone, a hero's square wherever there is more room. */
  head: "artwork-head rounded-card",
  /** The largest square its `MediaStage` holds, the full player's. */
  stage: "artwork-stage rounded-card",
} as const;

export interface ArtworkProps {
  /** The picture; without one a note on a tone the seed picks, over its drifting pixels, stands in. */
  src?: string | null | undefined;
  /** Picks the tone that stands in, so a track is always the same color: its id. */
  seed: string;
  size?: keyof typeof ARTWORK_SIZE;
  /** The note over the stand-in; off where the artwork stands behind words (a featured card). */
  glyph?: boolean;
  /**
   * The line drawing that stands in place of the note and its pixels, where the piece belongs to a
   * set known by one: a sound's, on the dashboard.
   */
  drawing?: { kind: GeometryKind; tone: GeometryTone } | undefined;
  /** The picture is of a person: black and white, so photographs from different places are one set. */
  portrait?: boolean;
  /**
   * It is being made: a light that breathes at its middle, over its plain tone where there is no
   * picture yet. Its owner says what is made, in words.
   */
  making?: boolean;
  className?: string;
  /** Its picture is asked for with the page: what a page opens on. */
  eager?: boolean;
}

/**
 * A track's artwork, square: its picture, the plain fill while that loads (`LaidPicture`), and
 * where it has none, or it failed, a stand-in, a note on a tile tone with the tile's sheen, so a
 * tone is only ever a track without a picture. Without a picture the tone takes the drifting
 * pixels the site's cards have (`TileField`), so a cover not yet made is a cover rather than a
 * swatch. It is always named beside it, so it carries nothing
 * for a screen reader.
 */
export function Artwork({
  src,
  seed,
  size = "regular",
  glyph = true,
  drawing,
  portrait = false,
  making = false,
  className,
  eager = false,
}: ArtworkProps) {
  const tone = drawing?.tone ?? geometryFor(seed).tone;
  return (
    <span
      aria-hidden
      className={cn(
        "artwork relative flex aspect-artwork shrink-0 items-center justify-center overflow-hidden text-accent-ink",
        ARTWORK_SIZE[size],
        className,
      )}
      style={{ "--artwork-tone": `var(--color-tile-${tone})` } as CSSProperties}
    >
      {src || drawing || making ? null : <TileField tone={tone} seed={seed} />}
      {drawing && !src && !making ? (
        <span className="absolute inset-0 isolate">
          <Geometry intensity="fill" seed={seed} kind={drawing.kind} tone={drawing.tone} />
        </span>
      ) : null}
      {glyph && !drawing && !making ? (
        <MusicGlyph
          className={cn(
            "relative",
            size === "fill" || size === "head" || size === "stage" ? "size-1/3" : undefined,
          )}
        />
      ) : null}
      {src ? (
        <LaidPicture
          src={src}
          eager={eager}
          className={cn("absolute inset-0 size-full object-cover", portrait && "grayscale")}
        />
      ) : null}
      {making ? <span className="artwork-breath" /> : null}
    </span>
  );
}

export interface ScrubberProps {
  /** Seconds in. */
  value: number;
  /** The track's length, in seconds. */
  max: number;
  onSeek: (seconds: number) => void;
  /** Names the slider: "Position in Open Road". */
  label: string;
  className?: string;
}

/**
 * Where a track is, and the way to another place in it: a track in the fill with the part played
 * in the first ink, the time gone at its leading end beneath and the time left at its trailing
 * end, as a player counts down. A range input lies over the track, so a press, a drag and the
 * arrow keys all move it, and a screen reader hears the time.
 */
export function Scrubber({ value, max, onSeek, label, className }: ScrubberProps) {
  const length = Math.max(0, max);
  const at = Math.min(Math.max(0, value), length);
  const share = length ? (at / length) * 100 : 0;
  return (
    <div className={cn("flex flex-col gap-xs", className)}>
      <div className="scrubber relative h-hit-sm">
        <div className="absolute inset-x-0 top-1/2 h-xs -translate-y-1/2 overflow-hidden rounded-pill bg-fill">
          <div className="h-full bg-ink-1" style={{ width: `${share}%` }} />
        </div>
        <Seek at={at} duration={length} onSeek={onSeek} label={label} />
      </div>
      <div className="text-caption flex justify-between text-ink-3 tabular-nums">
        <span>{clock(at)}</span>
        <span>{length ? `-${clock(length - at)}` : ""}</span>
      </div>
    </div>
  );
}

export interface TrackRowProps {
  artwork: ReactNode;
  title: ReactNode;
  /** Beneath the title: who it is by, or when it came out. */
  subtitle?: ReactNode;
  /** Beside the title, or beneath it where the title needs the line: a Pill for a state (New). */
  badge?: ReactNode;
  /** At the trailing end: its length. */
  trailing?: ReactNode;
  /** The track in the player: its words in the accent, on the accent's wash. */
  live?: boolean;
  /** A press on the row: play it. */
  onPlay?: () => void;
  /** Where the row goes instead, for a list whose sounds are played on pages of their own. */
  href?: string;
  /** Controls of its own after the row's press (a favorite), each a button apart from it. */
  actions?: ReactNode;
  className?: string;
}

/**
 * A track in a list: its artwork, its title on one line (and a badge by it, where it has one:
 * `TrackWords`) with who it is by beneath, and its length at the end, held a full step off the row's edge. The
 * row is one press, which plays it; any control of its own stands after it, apart. Hover is the
 * wash and nothing else.
 */
export function TrackRow({
  artwork,
  title,
  subtitle,
  badge,
  trailing,
  live = false,
  onPlay,
  href,
  actions,
  className,
}: TrackRowProps) {
  const press = cn("flex min-w-0 flex-1 items-center gap-sm py-xs ps-sm text-start", focusRing);
  const inner = (
    <>
      {artwork}
      <TrackWords title={title} subtitle={subtitle} badge={badge} live={live} />
      {trailing !== undefined ? (
        <span
          className={cn("text-subhead shrink-0 tabular-nums", live ? "text-accent" : "text-ink-3")}
        >
          {trailing}
        </span>
      ) : null}
    </>
  );
  return (
    <div
      className={cn(
        "flex min-h-hit items-center gap-xs pe-md",
        live ? "bg-accent-wash" : "hover-wash",
        className,
      )}
    >
      {href ? (
        <LinkElement href={href} aria-current={live ? "true" : undefined} className={press}>
          {inner}
        </LinkElement>
      ) : (
        <button
          type="button"
          onClick={onPlay}
          aria-current={live ? "true" : undefined}
          className={press}
        >
          {inner}
        </button>
      )}
      {actions}
    </div>
  );
}

export interface MediaTileProps {
  artwork: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** The tile plays (a button) or goes somewhere (the router's link). */
  onClick?: () => void;
  href?: string;
  /** The track in the player: its title in the accent. */
  live?: boolean;
  /**
   * It can be chosen with others, by the mark on its artwork's top trailing corner: there under the
   * pointer, and on every tile once `chosen` says whether this one is. From then on the whole tile
   * chooses, and goes nowhere, until none is.
   */
  onChoose?: (() => void) | undefined;
  chosen?: boolean | undefined;
  /**
   * One control over the artwork's top trailing corner, a glass GlyphButton: there under the pointer
   * or with the focus, and always on a touch screen. It is pressed apart from the tile.
   */
  action?: ReactNode;
  /**
   * What it is, as a glyph or two (each with its name for a screen reader), over the artwork's
   * bottom trailing corner: for a list of several kinds, whose pictures alone do not tell them apart.
   */
  mark?: ReactNode;
  className?: string;
}

/**
 * A track or a release on a shelf: its artwork at the tile's width, its title and who it is by
 * beneath, on the page with no card of its own, as a shelf in Apple Music sets them. It swells and
 * its artwork lights under the pointer as a card that opens does. Words too long for its width are
 * read whole in a glance beneath them (`useGlance`), which stays away where nothing is cut.
 */
export function MediaTile({
  artwork,
  title,
  subtitle,
  onClick,
  href,
  live = false,
  onChoose,
  chosen,
  action,
  mark,
  className,
}: MediaTileProps) {
  const choosing = onChoose && chosen !== undefined;
  const { anchor: words, open: glanced, on } = useGlance<HTMLSpanElement>();
  const [cut, setCut] = useState(false);
  const measure = () =>
    setCut(
      [...(words.current?.querySelectorAll(".truncate") ?? [])].some(
        (e) => e.scrollWidth > e.clientWidth,
      ),
    );
  // The whole tile listens, since the pointer rests on its picture, and its words say if they are cut.
  const glance = {
    ...on,
    onPointerEnter: (e: PointerEvent<HTMLElement>) => {
      measure();
      on.onPointerEnter(e as PointerEvent<HTMLSpanElement>);
    },
    onFocus: (e: FocusEvent<HTMLElement>) => {
      measure();
      on.onFocus(e as FocusEvent<HTMLSpanElement>);
    },
  };
  const inner = (
    <>
      {mark ? (
        <span className="marked-picture relative flex flex-col">
          {artwork}
          <span className="picture-mark on-media absolute end-xs bottom-xs flex">
            <span className="bar-float inline-flex h-hit-xs min-w-hit-xs items-center justify-center gap-xs rounded-pill px-xs">
              {mark}
            </span>
          </span>
        </span>
      ) : (
        artwork
      )}
      <span ref={words} className="flex min-w-0 flex-col">
        <span className={cn("text-label truncate", live ? "text-accent" : "text-ink-1")}>
          {title}
        </span>
        {subtitle ? <span className="text-subhead truncate text-ink-3">{subtitle}</span> : null}
      </span>
    </>
  );
  const cls = cn("swell flex w-full flex-col gap-sm rounded-card text-start", focusRing, className);
  const pressed = href ? (
    <LinkElement
      href={href}
      className={cls}
      {...glance}
      // The same link throughout, so its picture is not drawn again as the choosing starts.
      {...(choosing
        ? {
            role: "checkbox",
            "aria-checked": chosen,
            onClick: (e: MouseEvent) => {
              e.preventDefault();
              onChoose();
            },
          }
        : {})}
    >
      {inner}
    </LinkElement>
  ) : (
    <button type="button" onClick={onClick} className={cls} {...glance}>
      {inner}
    </button>
  );
  const tile = (
    <>
      {pressed}
      <Popover
        anchor={words}
        open={glanced && cut}
        side="below"
        className="glance rounded-control p-sm"
      >
        <span aria-hidden className="flex flex-col">
          <span className="text-label text-ink-1">{title}</span>
          {subtitle ? <span className="text-subhead text-ink-3">{subtitle}</span> : null}
        </span>
      </Popover>
    </>
  );
  if (onChoose)
    return (
      <div className="group relative">
        {tile}
        <button
          type="button"
          aria-label={UI_COPY.chooseOne(typeof title === "string" ? title : "")}
          aria-hidden={choosing}
          tabIndex={choosing ? -1 : undefined}
          onClick={onChoose}
          className={cn(
            "absolute end-0 top-0 flex size-hit items-center justify-center rounded-pill",
            !choosing && "hover-reveal",
            focusRing,
          )}
        >
          {/* On a plate of the page's own, so the empty ring is seen over any picture. */}
          <span className="rounded-pill bg-page">
            <SelectionMark chosen={!!chosen} />
          </span>
        </button>
      </div>
    );
  return action ? (
    <div className="group relative">
      {tile}
      <span className="hover-reveal absolute end-xs top-xs flex">{action}</span>
    </div>
  ) : (
    tile
  );
}

const PLAY_VARIANT = {
  accent: "glass-tinted glass-edge",
  ink: "glass-prominent glass-edge",
  quiet: "bg-fill text-ink-1 hover:bg-fill-2",
} as const;

/**
 * The player's one leading control: play or pause in a round of the tinted glass, the accent's
 * as the action that leads always is, its glyph a size up. `large` is the full player's. On a page
 * whose accent is another act's, where recordings are judged side by side, `ink` marks the one
 * chosen and `quiet` the rest.
 */
export function PlayButton({
  playing,
  loading,
  onClick,
  label,
  size = "regular",
  variant = "accent",
  className,
}: {
  playing: boolean;
  /** The file is still coming or seeking: the glyph turns into the tracing star, as the dock's. */
  loading?: boolean | undefined;
  onClick: () => void;
  /** What it plays, for its name: "Open Road". */
  label: string;
  size?: "regular" | "large";
  variant?: keyof typeof PLAY_VARIANT;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={playing ? UI_COPY.pauseOne(label) : UI_COPY.playOne(label)}
      title={playing ? UI_COPY.pause : UI_COPY.play}
      onClick={onClick}
      className={cn(
        "press inline-flex shrink-0 items-center justify-center rounded-pill",
        PLAY_VARIANT[variant],
        size === "large" ? "size-hit-lg [&>svg]:size-icon-lg" : "size-hit [&>svg]:size-icon-md",
        focusRing,
        className,
      )}
    >
      {variant === "quiet" ? null : <LiquidGlass />}
      {loading ? <ThinkingStar announce={false} /> : playing ? <PauseGlyph /> : <PlayGlyph />}
    </button>
  );
}

/**
 * A setting of the player that is on or off (shuffle, repeat, the lyrics, the queue): a glyph that,
 * while on, stands on the prominent glass of a choice made, as Apple Music fills a setting that
 * is on, and says so to a screen reader. One that opens something only some tracks have (their
 * lyrics) is orange where this one has it (`available`), until it is opened.
 */
export function PlayerToggle({
  label,
  pressed,
  available = false,
  onClick,
  disabled,
  children,
  className,
}: {
  label: string;
  /** On: the prominent glass, and `aria-pressed` for a screen reader. */
  pressed: boolean;
  /** Off, with something behind it worth knowing of: the glyph in the system's orange. */
  available?: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "relative inline-flex size-hit-sm shrink-0 items-center justify-center rounded-pill disabled:opacity-disabled",
        pressed
          ? "glass-prominent text-ink-1"
          : available
            ? "text-warning hover:opacity-80"
            : "text-ink-2 hover:text-ink-1",
        focusRing,
        className,
      )}
    >
      {pressed ? <LiquidGlass /> : null}
      {children}
    </button>
  );
}

/** Repeat: off, the whole list again, or the one track again, a 1 beside the loop for the one. */
export function RepeatButton({
  mode,
  onClick,
}: {
  mode: "off" | "all" | "one";
  onClick: () => void;
}) {
  const said = { off: UI_COPY.repeatOff, all: UI_COPY.repeatAll, one: UI_COPY.repeatOne };
  return (
    <PlayerToggle label={said[mode]} pressed={mode !== "off"} onClick={onClick}>
      <RepeatGlyph />
      {mode === "one" ? (
        <span aria-hidden className="text-caption absolute end-0 top-0 font-semibold tabular-nums">
          1
        </span>
      ) : null}
    </PlayerToggle>
  );
}

/**
 * The full player's stage: the room its controls leave, which the artwork fills as the largest
 * square it holds (`Artwork size="stage"`), so the whole player stands in the sheet without a
 * scroll on any screen. The lyrics and the queue take its place and scroll within it
 * (`MediaScroll`). A toast of
 * the player's (`useToast({ inline: true })`) rendered inside stands at its foot.
 */
export function MediaStage({ children }: { children: ReactNode }) {
  return <div className="media-stage min-h-0 flex-1">{children}</div>;
}

/**
 * What takes the artwork's place on the stage and scrolls there: lyrics, a transcript, a sura's
 * verses, the queue. As the app sets them, with no bar, its edges faded where the words run out
 * from under the heading and into the controls, so no line is cut, and room at both ends for the
 * first and last to stand clear of the fades: at the head no more than the fade, so the first line
 * stands close under the heading. `label` names it for the keyboard, which scrolls it.
 */
export function MediaScroll({
  label,
  ref,
  children,
}: {
  label: string;
  ref?: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  return (
    <section
      ref={ref}
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: words with nothing to press in them are scrolled by the keyboard only while they hold the focus
      tabIndex={0}
      className={cn("media-scroll scroll-quiet", focusRing)}
    >
      {children}
    </section>
  );
}

/**
 * How loud: a Slider between a speaker crossed out and a speaker with its waves, each a press to
 * the end it shows.
 */
export function VolumeSlider({
  value,
  onChange,
  className,
}: {
  /** 0 to 1. */
  value: number;
  onChange: (volume: number) => void;
  className?: string;
}) {
  const v = Math.min(1, Math.max(0, value));
  const end = (label: string, to: number, glyph: ReactNode) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => onChange(to)}
      className={cn(
        "inline-flex size-hit-sm shrink-0 items-center justify-center rounded-pill text-ink-3 hover:text-ink-1",
        focusRing,
      )}
    >
      {glyph}
    </button>
  );
  return (
    <div className={cn("flex items-center gap-xs", className)}>
      {end(UI_COPY.mute, 0, <MuteGlyph />)}
      <Slider
        value={v}
        onChange={onChange}
        label={UI_COPY.volume}
        valueText={`${Math.round(v * 100)} percent`}
      />
      {end(UI_COPY.fullVolume, 1, <VolumeGlyph />)}
    </div>
  );
}
