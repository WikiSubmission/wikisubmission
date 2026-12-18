import {
  Children,
  type ComponentProps,
  type ElementType,
  isValidElement,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn, focusRing } from "./cn.ts";
import { LinkElement } from "./link.tsx";
import { SegmentedLens } from "./segmented-lens.tsx";
import type { ControlSize } from "./size.ts";

export interface SegmentedProps extends ComponentProps<"fieldset"> {
  /** Names the set: "Reading mode". */
  "aria-label": string;
  /** 32 tall by default; `large`, 44 with wider segments, for a page's own choice between views. */
  size?: Exclude<ControlSize, "small">;
  children: ReactNode;
}

/**
 * A choice among a few views of one thing, as the system's segmented control draws it: a capsule
 * track of the floating glass, with its rim and depth, the chosen segment a lens of the card
 * surface inside it with its hairline, the others in the second ink. The chosen segment carries no
 * accent, since choosing a view is not an action; the track is the one control's width, 32 tall
 * (44 at `large`), and never wider than what holds it: a set too
 * long for a phone scrolls inside its capsule rather than running past the edge. Each segment is
 * a SegmentedItem. It is a named group of controls, not a landmark: a screen reader's list of a
 * page's regions never offers it. A fieldset keeps its content's width unless told otherwise, so
 * it takes `min-w-0` to scroll rather than overflow. Disabled, the whole set dims and stops taking
 * the pointer, so no segment changes on hover.
 *
 * Segments that are buttons make it a radio group, as the system's control reads to VoiceOver:
 * the chosen segment is the one stop for Tab, so one is always chosen, and the arrow keys, Home
 * and End move the choice (the arrows follow the reading direction). Segments that are links stay a set of links, each a
 * stop for Tab, the page they are on marked as current.
 */
export function Segmented({ size = "regular", className, children, ...rest }: SegmentedProps) {
  // Buttons are always placed by a client component, which holds the choice, so the keys live on
  // the segments and this set stays renderable on the server for a set of links.
  const segments = Children.toArray(children).filter(isValidElement) as ReactElement<{
    as?: unknown;
    selected?: boolean;
  }>[];
  const radios = segments.some((c) => c.props.as === "button");
  return (
    <fieldset
      {...(radios ? { role: "radiogroup" } : {})}
      data-size={size}
      className={cn(
        "segmented bar-float scroll-quiet inline-flex min-w-0 max-w-full overflow-x-auto rounded-pill disabled:pointer-events-none disabled:opacity-disabled",
        size === "large" ? "h-hit" : "h-hit-sm",
        className,
      )}
      {...rest}
    >
      <SegmentedLens chosen={segments.findIndex((c) => c.props.selected)} />
      {children}
    </fieldset>
  );
}

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** An arrow key, Home or End on a radio segment: the next segment takes the focus and the choice. */
function moveChoice(event: KeyboardEvent<HTMLElement>) {
  const set = event.currentTarget.parentElement;
  if (!set) return;
  const segments = Array.from(
    set.querySelectorAll<HTMLButtonElement>(':scope > [role="radio"]:not(:disabled)'),
  );
  const at = segments.indexOf(event.currentTarget as HTMLButtonElement);
  if (at < 0) return;
  let next: number;
  if (event.key === "Home") next = 0;
  else if (event.key === "End") next = segments.length - 1;
  else {
    const step = STEP[event.key];
    if (!step) return;
    const sideways = event.key === "ArrowLeft" || event.key === "ArrowRight";
    const rtl = sideways && getComputedStyle(set).direction === "rtl";
    next = (at + (rtl ? -step : step) + segments.length) % segments.length;
  }
  event.preventDefault();
  const segment = segments[next];
  if (!segment || next === at) return;
  segment.focus();
  segment.click();
}

export type SegmentedItemProps<T extends ElementType = typeof LinkElement> = {
  /** The segment element: the router's link for an address, or a button. */
  as?: T;
  /** The view on screen now. A link says so as the current page, a button as the checked radio. */
  selected: boolean;
  children: ReactNode;
  /** A glyph before the label, in the label's ink: Library's, Overview's. */
  icon?: ReactNode;
  /** A count after the label, a step quieter than it: the tertiary ink, the secondary when chosen
   * ("Contacts 4"), so the name and its number read apart. */
  count?: ReactNode;
  /** On a phone, the name alone, its glyph and count left for wider screens. */
  brief?: boolean;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "children" | "className">;

/**
 * One segment: its name in `label-sm`, the chosen one on the card surface, the rest ink on the
 * track that darkens on hover. Nothing moves when the choice changes; only the fill does.
 */
export function SegmentedItem<T extends ElementType = typeof LinkElement>({
  as,
  selected,
  icon,
  count,
  brief = false,
  className,
  children,
  ...rest
}: SegmentedItemProps<T>) {
  const Tag = (as ?? LinkElement) as ElementType;
  const button = as === "button";
  const words = (
    <>
      {icon !== undefined ? (
        <span aria-hidden className={cn("inline-flex shrink-0", brief && "max-md:hidden")}>
          {icon}
        </span>
      ) : null}
      {children}
      {count !== undefined ? (
        <span
          className={cn(
            "tabular-nums",
            selected ? "text-ink-2" : "text-ink-3",
            brief && "max-md:hidden",
          )}
        >
          {count}
        </span>
      ) : null}
    </>
  );
  const { onKeyDown } = rest as { onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void };
  return (
    <Tag
      {...rest}
      data-segment=""
      {...(button
        ? {
            type: "button",
            role: "radio",
            "aria-checked": selected,
            tabIndex: selected ? 0 : -1,
            onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
              onKeyDown?.(event);
              if (!event.defaultPrevented) moveChoice(event);
            },
          }
        : {})}
      {...(!button && selected ? { "aria-current": "page" } : {})}
      className={cn(
        "text-label-sm inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-pill border border-transparent min-w-hit px-control-x-sm [[data-size=large]>&]:px-control-x",
        selected ? "text-ink-1" : "text-ink-2/80 hover:text-ink-1",
        (icon !== undefined || count !== undefined) && "gap-xs",
        focusRing,
        className,
      )}
    >
      {/* The chosen fill is a layer of its own, which the lens lifts away and sets down again. */}
      {selected ? (
        <span aria-hidden data-glass-highlight="" className="segment-chosen card-surface" />
      ) : null}
      <span className="segment-words">{words}</span>
    </Tag>
  );
}
