import type { ReactNode } from "react";
import { cn, focusRing } from "./cn.ts";

/**
 * The one reserved italic: a quoted verse set apart, bracketed by hairlines, attributed by key.
 * With `href` the key opens the verse, in the caption's ink until hovered.
 */
export function PullQuote({
  children,
  cite,
  href,
}: {
  children: ReactNode;
  cite: string;
  href?: string;
}) {
  return (
    <figure className="my-lg border-y border-hairline-2 py-control-x">
      <blockquote className="text-quote text-ink-1">{children}</blockquote>
      <figcaption className="text-subhead mt-sm text-ink-3">
        {href ? (
          <a href={href} className={cn("rounded-control hover:text-ink-1", focusRing)}>
            {cite}
          </a>
        ) : (
          cite
        )}
      </figcaption>
    </figure>
  );
}
