import { cn, ThinkingStar } from "@ws/ui";

/**
 * A page's reads are streaming in: the star where the page will be. The `loading.tsx` of every
 * dynamic section exports it, and the dashboard's draws it on a tab. On the site it holds a
 * screen's height, so the footer, taller than the star, stays below the fold until the page comes
 * rather than rising to meet the navbar; the dashboard has no footer and keeps its tab's height.
 */
export function PageLoading({ screen = true }: { screen?: boolean }) {
  return (
    <div
      className={cn(
        "flex flex-1 items-center justify-center",
        screen ? "min-h-dvh" : "min-h-hit-lg",
      )}
    >
      <ThinkingStar />
    </div>
  );
}
