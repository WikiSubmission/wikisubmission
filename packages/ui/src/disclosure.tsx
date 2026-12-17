import type { ComponentProps, ReactNode } from "react";
import { cn, focusRing } from "./cn.ts";
import { Switch } from "./fields.tsx";
import { ChevronGlyph } from "./icons.tsx";
import { Text } from "./text.tsx";

export interface DisclosureProps {
  /** The row that is always visible. Arbitrary: a label, or a table row's worth of columns. */
  summary: ReactNode;
  /** What opens beneath it. Callers pad it, because a panel in a list and a panel in a footer
   *  sit against different edges. */
  children: ReactNode;
  /** Open on first render. */
  defaultOpen?: boolean;
  /** Classes for the summary row, for a caller laying its summary out as columns. */
  summaryClassName?: string;
  /**
   * A section's title that folds what is under it: the summary is its words, set as this heading
   * in the title's size, with the accent chevron right after them as the communities' area titles
   * have it (`heading-chevron`), pointing down while open and to the side when folded, as the
   * app's `FoldTitle` draws it; the summary is only as wide as its words. Otherwise the summary
   * is any row, its chevron at the trailing end in the third ink.
   */
  heading?: "h2" | "h3";
  /** A smaller heading for sections within a sheet. */
  headingFont?: "title" | "heading";
  /** Supporting text below a folding heading, visible even while folded. */
  subtitle?: ReactNode;
  className?: string;
}

/**
 * Expand in place: the answer opens under the question rather than on another page.
 *
 * It is the one disclosure, and it carries the parts that were being rewritten each time: the
 * details and summary plumbing, the browser's own marker hidden, a 44 row, the focus ring, and
 * the chevron that turns when it opens. No script, so it works before hydration and with none.
 */
export function Disclosure({
  summary,
  children,
  defaultOpen,
  summaryClassName,
  heading,
  headingFont = "title",
  subtitle,
  className,
}: DisclosureProps) {
  const marker = "cursor-pointer list-none [&::-webkit-details-marker]:hidden";
  return (
    <details className={cn("group", className)} {...(defaultOpen ? { open: true } : {})}>
      {heading ? (
        <summary
          className={cn("w-fit max-w-full rounded-control", marker, focusRing, summaryClassName)}
        >
          <Text as={heading} font={headingFont}>
            <span className="flex items-center gap-sm">
              {summary}
              <ChevronGlyph
                direction="down"
                color="accent"
                aria-hidden
                className="heading-chevron disclosure-fold shrink-0 transition-transform duration-fast motion-reduce:transition-none"
              />
            </span>
            {subtitle ? (
              <Text as="span" font="subhead" weight="light" className="mt-xs block text-pretty">
                {subtitle}
              </Text>
            ) : null}
          </Text>
        </summary>
      ) : (
        <summary
          className={cn("flex min-h-hit items-center gap-sm", marker, focusRing, summaryClassName)}
        >
          <span className="min-w-0 flex-1">{summary}</span>
          <ChevronGlyph
            direction="down"
            color="tertiary"
            className="disclosure-chevron shrink-0 transition-transform duration-fast motion-reduce:transition-none"
          />
        </summary>
      )}
      {children}
    </details>
  );
}

/**
 * Disclosures as a grouped list, as the system's settings are: one panel on the fill at the card
 * corner, each disclosure a 44 row with its label at the leading end and a chevron at the trailing end
 * that points on and turns down as the row opens, hairlines between rows. What opens is padded to
 * the row's text, and a table inside it drops its own panel, so it is never a panel in a panel.
 * For optional parts of a page, folded away until wanted.
 */
export function DisclosureGroup({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("disclosure-group", className)} {...rest} />;
}

/**
 * A setting that is on or off, as a row of a DisclosureGroup: its label at the leading end and the
 * switch at the trailing end, the height of a disclosure's summary, so a group can mix options that
 * open with settings that only turn. The switch acts at once; a setting that needs a Save opens a
 * Disclosure instead.
 */
export function DisclosureSwitch({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="disclosure-row flex min-h-hit items-center justify-between gap-sm">
      <Text as="span" font="label-sm" color="secondary">
        {label}
      </Text>
      <Switch
        aria-label={label}
        checked={checked}
        onChange={onChange}
        disabled={disabled ?? false}
      />
    </div>
  );
}
