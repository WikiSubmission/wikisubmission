import type { ReactNode } from "react";
import { cn } from "./cn.ts";

/**
 * Rises its content in as it scrolls into view, on the scroll's own timeline (`.reveal`, in the
 * tokens' CSS), with no script: content is never hidden waiting for JavaScript, and a browser
 * without view timelines shows it as it is.
 */
export function Reveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string | undefined;
}) {
  return <div className={cn("reveal", className)}>{children}</div>;
}
