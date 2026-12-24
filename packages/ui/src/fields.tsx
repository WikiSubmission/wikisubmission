"use client";

import {
  type ComponentProps,
  type InputHTMLAttributes,
  type ReactNode,
  useRef,
  useState,
} from "react";
import { cn, focusRing } from "./cn.ts";
import { UI_COPY } from "./copy.ts";
import { CheckGlyph, CloseGlyph, SearchGlyph, UpDownGlyph } from "./icons.tsx";
import { LiquidGlass } from "./liquid-glass.tsx";
import type { ControlSize } from "./size.ts";
import { SliderGlass } from "./slider-glass.tsx";
import { SwitchGlass } from "./switch-glass.tsx";

/** What an empty field of each kind says a press adds. */
const ADDS: Record<string, string> = {
  date: UI_COPY.pickDate,
  time: UI_COPY.pickTime,
  month: UI_COPY.pickMonth,
  "datetime-local": UI_COPY.pickDateTime,
};

/* 44 tall, a capsule, a control's glass. Same height in every state. */
const BOX =
  "search-field hover-tint flex h-hit cursor-text items-center gap-xs rounded-pill border border-hairline-1 bg-panel ps-control-x-sm pe-xs";
const FIELD_BASE =
  "h-hit w-full min-w-0 glass-rest rounded-pill border border-hairline-1 px-control-x text-body text-ink-1 caret-accent outline-none placeholder:text-ink-3 focus:border-accent disabled:opacity-disabled";

export function Input({ className, ...props }: ComponentProps<"input">) {
  const input = <input className={cn(FIELD_BASE, className)} {...props} />;
  const asks = ADDS[props.type ?? ""];
  if (!asks) return input;
  // Safari on a phone draws an empty date or time field as a blank capsule, so it says what a
  // press adds (`date-empty`, shown there alone; other browsers print the field's own format).
  return (
    <span className="relative block w-full min-w-0">
      {input}
      {props.value === "" ? (
        <span
          aria-hidden
          className="date-empty pointer-events-none absolute inset-0 items-center px-control-x text-body text-ink-3"
        >
          {asks}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Text that runs to paragraphs: a prompt, a note. The field's glass, hairline and accent
 * focus, at the row corner rather than a capsule, since a capsule cannot hold lines. It starts
 * `rows` tall and the person can make it taller.
 */
export function TextArea({ className, rows = 4, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      rows={rows}
      className={cn(
        "w-full min-w-0 resize-y glass-rest rounded-control border border-hairline-1 px-control-x-sm py-rail-margin text-body text-ink-1 caret-accent outline-none placeholder:text-ink-3 focus:border-accent disabled:opacity-disabled",
        className,
      )}
      {...props}
    />
  );
}

const SELECT_SIZE = {
  large: "h-hit ps-control-x pe-hit-sm text-label",
  regular: "h-hit-sm ps-control-x-sm pe-hit-xs text-label-sm",
} as const satisfies Partial<Record<ControlSize, string>>;

/* The native `size` attribute is the number of rows a select shows open; the design system's
   `size` is a control height, as it is on Button, so the attribute gives way to it. */
export interface SelectProps extends Omit<ComponentProps<"select">, "size"> {
  size?: keyof typeof SELECT_SIZE;
}

/**
 * The one choice among a closed set, as the system's pop-up button: a capsule in the fill with no
 * edge, the chosen value in the label face, and the up and down chevron at its trailing end
 * saying it opens a list. It is the platform's own select underneath, so the list that opens is
 * the system's; it sizes to its content so it can stand in a row beside a button. The ink is the
 * first ink, and the chevron the second; hover darkens the fill a step, and focus is the ring.
 */
export function Select({ size = "regular", className, disabled, ...props }: SelectProps) {
  return (
    <span
      className={cn(
        // Never narrower than its longest choice: a fitted table cell is drawn at no width, and the
        // select inside may shrink to nothing, so the capsule would fold to its chevron.
        "relative inline-flex min-w-max max-w-full shrink-0 items-center rounded-pill bg-fill text-ink-1",
        // The hover laid over its fill, as a button's is: the glass is painted from the fill alone,
        // and a wash in its place was read as a solid dark one.
        disabled ? "opacity-disabled" : "hover-tint",
        className,
      )}
    >
      <LiquidGlass />
      <select
        className={cn(
          // The whole capsule is the control, so the ring draws round all of it, however wide.
          "w-full min-w-0 appearance-none truncate rounded-pill bg-transparent",
          SELECT_SIZE[size],
          focusRing,
        )}
        disabled={disabled}
        {...props}
      />
      <UpDownGlyph
        color="secondary"
        aria-hidden
        className={cn(
          "pointer-events-none absolute",
          size === "large" ? "end-control-x-sm" : "end-xs",
        )}
      />
    </span>
  );
}

export interface SearchFieldProps
  extends Omit<ComponentProps<"input">, "onChange" | "value" | "size"> {
  value: string;
  onChange: (value: string) => void;
  /**
   * `small` is a field in a bar beside a segmented control: 32 tall as the segments are, as wide as
   * its room up to the status width, its words and prompt in the subhead, the segments' size.
   */
  size?: "regular" | "small";
}

/*
 * The words of a search inside its capsule: the body face, the caret in the accent, and no x of
 * the browser's, since the capsule draws its own. The reader's dock field takes it too.
 */
export const searchInputClasses =
  "text-body min-w-0 flex-1 bg-transparent text-ink-1 caret-accent outline-none placeholder:text-ink-3 [&::-webkit-search-cancel-button]:hidden";

const CLEAR = "flex size-icon-md items-center justify-center rounded-full bg-fill text-ink-2"; // tokens-allow: a 20 pixel dot is a circle, not a capsule control

/*
 * The clear button is a 32 target drawn as a 20 dot: the button overhangs its reserved 20 slot by
 * six on every side, so the target grows without the field's layout moving.
 */
const CLEAR_HIT =
  "press -m-xs flex size-hit-sm items-center justify-center rounded-pill transition-[opacity,transform] duration-snap";

export interface ClearButtonProps extends Omit<ComponentProps<"button">, "type" | "children"> {
  /**
   * Whether there is anything to clear. False shrinks it out of sight and out of the tab order in
   * its slot, so nothing beside it moves. Shown by default, as the x on a card always is.
   */
  shown?: boolean;
}

/**
 * The one clear control: an x on a 20 dot in the fill, a 32 target, in a 20 slot that is always
 * there. It scales in as there comes to be something to clear. Its label is Clear unless the
 * caller names what it removes; `className` places the slot.
 */
export function ClearButton({
  shown = true,
  className,
  "aria-label": label = UI_COPY.clear,
  ...rest
}: ClearButtonProps) {
  return (
    <span className={cn("flex size-icon-md shrink-0 items-center justify-center", className)}>
      <button
        type="button"
        aria-label={label}
        tabIndex={shown ? undefined : -1}
        aria-hidden={shown ? undefined : true}
        className={cn(
          CLEAR_HIT,
          focusRing,
          shown ? "scale-100 opacity-100" : "pointer-events-none scale-50 opacity-0",
        )}
        {...rest}
      >
        <span className={CLEAR}>
          <CloseGlyph />
        </span>
      </button>
    </span>
  );
}

/**
 * A delete badge over a surface's top trailing corner, as the system's: a 26 target drawn as a
 * flat 16 dot of the third ink with the x in the page's tone, a step darker under the pointer,
 * with no lift or glow of its own. Its surface is `relative` and does not clip it: the dock's mini
 * player, a Recent card. `aria-label` says what it ends or forgets.
 */
export function DismissBadge({
  className,
  ...rest
}: Omit<ComponentProps<"button">, "children" | "type">) {
  return (
    <button
      type="button"
      className={cn(
        "group/badge press absolute -end-sm -top-sm flex size-hit-xs items-center justify-center rounded-pill",
        focusRing,
        className,
      )}
      {...rest}
    >
      <span className="flex size-icon-sm items-center justify-center rounded-pill bg-ink-3 text-page transition-colors group-hover/badge:bg-ink-2 [&>svg]:size-sm">
        <CloseGlyph />
      </span>
    </button>
  );
}

/**
 * A capsule: leading search glyph, the field, and a 20 clear slot that is always reserved so nothing
 * reflows. The clear control scales in as text arrives. It is a control's glass, so it swells under
 * the pointer and gives under a press wherever it is pressed. In use it is lit a step, with the glyph and the caret
 * in the accent, and no ring is drawn round it.
 */
export function SearchField({
  value,
  onChange,
  size = "regular",
  className,
  disabled,
  ...props
}: SearchFieldProps) {
  const field = useRef<HTMLDivElement>(null);
  // The glass is painted in the field's color, which its focus changes.
  const repaint = () => field.current?.dispatchEvent(new Event("glass-measure"));
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the press is the field's own, met on the glass round it
    <div
      ref={field}
      onFocus={repaint}
      onBlur={repaint}
      className={cn(
        "group/field",
        BOX,
        size === "small" && "h-hit-sm w-full md:max-w-status",
        disabled && "opacity-disabled",
        className,
      )}
      // A press on the glass beside the words is a press on the field, which keeps the caret there.
      onPointerDown={(e) => {
        const input = e.currentTarget.querySelector("input");
        if (e.target === input || (e.target as Element).closest("button")) return;
        e.preventDefault();
        input?.focus();
      }}
    >
      <LiquidGlass />
      <SearchGlyph className="shrink-0 text-ink-3 transition-colors group-focus-within/field:text-accent" />
      <input
        type="search"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={cn(searchInputClasses, size === "small" && "text-subhead")}
        {...props}
      />
      <ClearButton
        shown={value !== ""}
        onClick={() => {
          field.current?.querySelector("input")?.focus();
          onChange("");
        }}
      />
    </div>
  );
}

export interface SwitchProps extends Omit<ComponentProps<"button">, "onChange" | "children"> {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** What it turns on and off, read aloud; the words beside it on screen say the same. */
  "aria-label": string;
  /**
   * A switch whose on state stops something (Pause all notifications): its track takes the danger
   * fill while on, so turning it on reads as a loss, as the system draws such a switch.
   */
  destructive?: boolean | undefined;
}

/**
 * A setting that is on or off, as the system's switch draws it: a 52 by 24 capsule, the accent
 * control fill while on (the accent in light, a deeper violet in dark, so the white knob stands
 * off it) and the stronger fill while off, so an off track still reads on a white panel, its white
 * capsule knob at the end of the state. Held, the knob
 * grows and turns to clear glass over the track, as Liquid Glass does, and settles back on a
 * spring. It acts at once, as a switch does; a setting that needs a Save is a field, not a switch.
 */
export function Switch({
  checked,
  onChange,
  disabled,
  destructive = false,
  className,
  ...rest
}: SwitchProps) {
  // The knob springs only when a hand turns it. A change from anywhere else (a page arriving, the
  // server's value replacing the first one drawn) puts it in place at once, so the knob never
  // lags the track: before, it took the spring's near second to follow, and read as off on an on
  // track.
  const [moving, setMoving] = useState(false);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      data-moving={moving || undefined}
      onClick={() => {
        setMoving(true);
        onChange(!checked);
      }}
      className={cn(
        "switch inline-flex h-icon-lg w-hit-lg shrink-0 items-center rounded-pill transition-colors disabled:opacity-disabled",
        checked ? (destructive ? "bg-danger" : "bg-tinted") : "bg-fill-2",
        focusRing,
        className,
      )}
      {...rest}
    >
      <SwitchGlass checked={checked} destructive={destructive} moving={moving} />
      <span
        aria-hidden
        className={cn(
          "switch-knob glass-edge h-icon-md w-hit-sm rounded-pill bg-accent-ink",
          checked && "translate-x-icon-sm rtl:-translate-x-icon-sm",
        )}
        onTransitionEnd={(e) => {
          if (e.propertyName === "translate") setMoving(false);
        }}
      />
    </button>
  );
}

export interface CheckboxProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "type" | "checked" | "onChange" | "children"
  > {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** What ticking it says: the sentence the person agrees to. */
  children: ReactNode;
}

/**
 * Whether a thing is among those chosen, where several can be: a round box, a capsule as every
 * control is, filled in the first ink with a check in the page's tone once chosen, as a choice
 * made is, and a ring in the third ink before (over 3:1 on the panel in both appearances, where a
 * hairline is not). The one drawing for a Checkbox and for an Option among several
 * (`multiple`), as the app's `SelectionMark` is its one. A mark only: the control around it says
 * whether it is chosen.
 */
export function SelectionMark({ chosen, className }: { chosen: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-icon-md shrink-0 items-center justify-center rounded-pill border transition-colors",
        chosen ? "border-transparent bg-ink-1 text-page" : "border-ink-3 text-transparent",
        className,
      )}
    >
      {chosen ? <LiquidGlass kind="still" /> : null}
      <CheckGlyph className="size-icon-sm" />
    </span>
  );
}

/**
 * Agreeing to a sentence: the selection mark at the leading edge (`SelectionMark`), and the
 * sentence beside it in the first ink, the whole row its label. The box is the browser's own,
 * clear over the mark, so it is read and keyed as a checkbox and draws the focus ring. For a
 * statement a person makes before a Save (an affirmation, a term), where a switch, which acts at
 * once, would be wrong.
 */
export function Checkbox({ checked, onChange, className, children, ...rest }: CheckboxProps) {
  return (
    <label className={cn("flex w-full cursor-pointer items-start gap-sm text-start", className)}>
      <span className={cn("relative flex shrink-0", rest.disabled && "opacity-disabled")}>
        <SelectionMark chosen={checked} />
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className={cn(
            "absolute inset-0 size-full cursor-pointer appearance-none rounded-pill",
            focusRing,
          )}
          {...rest}
        />
      </span>
      <span className="text-subhead text-pretty text-ink-1">{children}</span>
    </label>
  );
}

export interface SliderProps {
  /** Where it stands, 0 to 1. */
  value: number;
  onChange: (value: number) => void;
  /** What it sets, read aloud: "Volume", "Zoom". */
  label: string;
  /** Its value as a screen reader says it: "40 percent". */
  valueText: string;
  disabled?: boolean;
  className?: string;
}

/**
 * A value along a track, as the scrubber's: the share in the first ink on the fill, and a range
 * input lying over the track for the press, the drag and the arrow keys, in hundredths. Its ends
 * are the caller's (a speaker crossed out and one with its waves, a minus and a plus).
 */
export function Slider({ value, onChange, label, valueText, disabled, className }: SliderProps) {
  const v = Math.min(1, Math.max(0, value));
  return (
    <div
      className={cn("slider relative h-hit-sm flex-1", disabled && "opacity-disabled", className)}
    >
      <SliderGlass value={v} />
      <div className="slider-bar absolute inset-x-0 top-1/2 h-xs -translate-y-1/2 overflow-hidden rounded-pill bg-fill">
        <div className="h-full bg-ink-1" style={{ width: `${v * 100}%` }} />
      </div>
      <input
        type="range"
        aria-label={label}
        min={0}
        max={100}
        step={1}
        value={Math.round(v * 100)}
        aria-valuetext={valueText}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className={cn("absolute inset-0 size-full cursor-pointer opacity-0", focusRing)}
      />
    </div>
  );
}
