import type { ReactNode } from "react";
import { cn } from "./cn.ts";

/**
 * A thing shown beside what it is: the picture in one half and the words in the other, centered
 * on each other, the picture first on a phone. `picture="trailing"` sets it at the trailing side
 * from the narrow breakpoint, so pictures alternate sides down a page.
 */
export function Feature({
  figure,
  picture = "leading",
  className,
  children,
}: {
  figure: ReactNode;
  picture?: "leading" | "trailing";
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("grid items-center gap-lg md:grid-cols-2 md:gap-xl", className)}>
      <div className={cn("flex min-w-0 justify-center", picture === "trailing" && "md:order-last")}>
        {figure}
      </div>
      <div className="flex min-w-0 flex-col gap-sm">{children}</div>
    </div>
  );
}
