import { ButtonLink, ChevronGlyph } from "@ws/ui";
import { communityTrails } from "../../lib/communities/trail";

/**
 * The way back from a page under Communities, just above its title, as a small glass pill: the
 * nearest step above the page in the Communities bar's trail that has a page of its own (a
 * place's vicinity, else its area; an area's Communities), named as the bar names it.
 */
export async function TrailBack({ path }: { path: string }) {
  const trail = (await communityTrails())[path] ?? [];
  const back = trail.slice(0, -1).findLast((step) => step.href);
  if (!back?.href) return null;
  return (
    // The row is as tall as the controls a community's page sets at its far end, so the title
    // below stands at one height on every page under Communities.
    <span className="flex min-h-hit-sm items-center">
      <ButtonLink variant="glass" size="small" href={back.href}>
        <ChevronGlyph direction="back" aria-hidden />
        {back.label}
      </ButtonLink>
    </span>
  );
}
