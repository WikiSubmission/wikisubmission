import { type ComponentProps, type ElementType, type ReactNode, useId } from "react";
import { cn, focusRing } from "./cn.ts";
import { SelectionMark, Switch } from "./fields.tsx";
import { CheckGlyph, ChevronGlyph } from "./icons.tsx";
import { LinkElement } from "./link.tsx";

/**
 * A set of choices in a sheet, as the system lists them: rows on the fill panel at corners 20,
 * each row running its full width, parted by hairlines that start at the text. Each is an Option.
 */
export function OptionList({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      className={cn("options flex flex-col overflow-hidden rounded-card bg-fill", className)}
      {...rest}
    />
  );
}

/**
 * A heading over a run of options (a region, a role): a caption in the third ink, the hairline
 * above it parting the group from the last, the words centered on the row and nothing else on
 * it, the same in every sheet and menu whatever the text alignment around it. `leading` sets them
 * at the rows' inset instead, as an `OptionGroup` names its section.
 */
export function OptionHeading({
  alignment = "center",
  className,
  ...rest
}: ComponentProps<"h3"> & { alignment?: "center" | "leading" }) {
  return (
    <h3
      className={cn(
        "text-caption px-md pt-sm pb-xs text-ink-3",
        alignment === "leading" ? "text-start" : "text-center",
        className,
      )}
      {...rest}
    />
  );
}

/**
 * One section of a menu, as the system's menus group their items: its rows with no hairline
 * between them, parted from the section before by a hairline across the whole card and a breath
 * of space either side. In a Menu a row's wash and ring are rounded and held in from the card's
 * edge, its text still on the heading's line. A `heading` names the section with an OptionHeading
 * at the rows' inset and labels the group for assistive technology. A menu of one kind of choice
 * needs none.
 */
export function OptionGroup({
  heading,
  className,
  children,
  ...rest
}: Omit<ComponentProps<"div">, "role"> & { heading?: ReactNode }) {
  const id = useId();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a section of a menu's choices, not a form
    <div
      role="group"
      aria-labelledby={heading ? id : undefined}
      className={cn("option-group flex flex-col py-xs", className)}
      {...rest}
    >
      {heading ? (
        <OptionHeading id={id} alignment="leading" className="pt-xs">
          {heading}
        </OptionHeading>
      ) : null}
      {children}
    </div>
  );
}

export type OptionProps<T extends ElementType = "button"> = {
  /** A button to choose; with an `href` the choice is an address and renders the router's link. */
  as?: T;
  href?: string | undefined;
  title: ReactNode;
  /** A line beneath the title, never beside it: who made it, what it holds. */
  subtitle?: ReactNode | undefined;
  /**
   * A number, a glyph or a person's picture before the title, in the second ink. A glyph is drawn
   * at the medium icon, the title's own weight, whatever size it was given.
   */
  leading?: ReactNode | undefined;
  /** Chosen: the check in the first ink at the trailing end. Leave unset on a row that opens rather than chooses. */
  selected?: boolean;
  /**
   * The choice is what plays now (the voice reciting): the accent wash and the check in the
   * accent, as a Row's `live`. A choice that is only made keeps the first ink.
   */
  live?: boolean;
  /**
   * One of several that can be chosen together (the translations each verse carries): the
   * selection mark at the trailing end, a ring that fills once chosen, in place of the check, so
   * the list reads as more than one choice.
   */
  multiple?: boolean;
  /** What a setting is set to, at the trailing end in the third ink and the title's size, as Settings shows it. */
  value?: ReactNode | undefined;
  /** The row opens another screen: a chevron at the trailing end in place of the check. */
  opens?: boolean;
  /** The row opens its choices beneath it instead: the chevron points down, and turns up once they show. */
  expanded?: boolean | undefined;
  /** A choice that ends or removes something (signing out): its title and leading glyph in the danger ink. */
  destructive?: boolean;
  className?: string;
} & Omit<ComponentProps<T>, "as" | "title" | "className" | "children">;

/**
 * One choice: the title in the interface face, its subtitle stacked beneath in the smaller second
 * ink, a leading number where the set is numbered, and the check in the first ink at the trailing
 * end once chosen, or where several can be chosen the selection mark, ringed until chosen. At least 44 tall; the slot for the check is kept so nothing moves as the choice
 * changes. Hover darkens the whole row a step, edge to edge; it never scales. The one that plays
 * now is `live`, in the accent wash with its check in the accent. The voice face stays for
 * reading, not for choices.
 */
export function Option<T extends ElementType = "button">({
  as,
  title,
  subtitle,
  leading,
  selected,
  live = false,
  multiple = false,
  value,
  opens = false,
  expanded,
  destructive = false,
  href,
  className,
  ...rest
}: OptionProps<T>) {
  const Tag = (as ?? (href !== undefined ? LinkElement : "button")) as ElementType;
  return (
    <Tag
      {...(href !== undefined ? { href } : {})}
      {...(Tag === "button" ? { type: "button", "aria-pressed": selected } : {})}
      {...(expanded !== undefined ? { "aria-expanded": expanded } : {})}
      {...(Tag !== "button" && selected ? { "aria-current": "page" } : {})}
      className={cn(
        "option flex min-h-hit items-center gap-sm py-rail-margin text-start disabled:opacity-disabled",
        live && "bg-accent-wash",
        focusRing,
        className,
      )}
      {...rest}
    >
      {leading !== undefined ? (
        // Over a subtitle, the glyph centers on the title's line, one line of body tall; a person's
        // picture, as tall as the two lines, takes the room it needs.
        <span
          className={cn(
            "flex min-w-icon-md shrink-0 items-center",
            subtitle ? "text-body min-h-lh self-start" : "self-center",
          )}
        >
          <span
            className={cn(
              "text-subhead flex items-center tabular-nums [&>svg]:size-icon-md",
              destructive ? "text-danger" : "text-ink-2",
            )}
          >
            {leading}
          </span>
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("text-body text-pretty", destructive ? "text-danger" : "text-ink-1")}>
          {title}
        </span>
        {subtitle ? <span className="text-subhead text-pretty text-ink-2">{subtitle}</span> : null}
      </span>
      {value !== undefined ? (
        // At the title's size, as Settings sets a value, so the two share a line.
        <span className="text-body min-w-0 truncate text-ink-3">{value}</span>
      ) : null}
      {opens ? (
        <ChevronGlyph
          {...(expanded !== undefined ? { direction: "down" as const } : {})}
          className={cn("shrink-0 text-ink-3", expanded && "rotate-180")}
          aria-hidden
        />
      ) : selected !== undefined && multiple ? (
        <SelectionMark chosen={selected} />
      ) : selected !== undefined ? (
        <span
          className={cn(
            "flex size-icon-md shrink-0 items-center justify-center",
            selected ? (live ? "text-accent" : "text-ink-1") : "text-transparent",
          )}
          aria-hidden
        >
          <CheckGlyph />
        </span>
      ) : null}
    </Tag>
  );
}

/**
 * A setting that is on or off, as a row of options: its title (and a line beneath, where it needs
 * one) and the switch at the trailing end, as Settings sets a switch in its list, where the switch
 * alone turns it.
 */
export function OptionSwitch({
  title,
  subtitle,
  checked,
  onChange,
  disabled,
  className,
}: {
  title: string;
  subtitle?: ReactNode | undefined;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean | undefined;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "option flex min-h-hit items-center gap-sm py-rail-margin text-start",
        disabled && "pointer-events-none opacity-disabled",
        className,
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body text-pretty text-ink-1">{title}</span>
        {subtitle ? <span className="text-subhead text-pretty text-ink-2">{subtitle}</span> : null}
      </span>
      <Switch aria-label={title} checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}
