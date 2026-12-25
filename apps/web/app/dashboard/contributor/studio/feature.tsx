"use client";

import { GlyphButton, StarGlyph } from "@ws/ui";
import { useFlow } from "../../_frame/flow";
import { setFeatured } from "./actions";
import type { FeaturedAt } from "./filing";

/** Whether a live file or collection leads Studio's front, a star as a track's is. */
export function FeatureButton({
  id,
  title,
  featured,
  small = false,
}: {
  id: string;
  title: string;
  featured: FeaturedAt | null;
  /** At a row's end, among others. */
  small?: boolean;
}) {
  const { editable, run } = useFlow();
  if (!editable) return null;
  const words = featured ? `Remove ${title} from Featured` : `Feature ${title}`;
  return (
    <GlyphButton
      aria-label={small ? words : "Featured"}
      title={featured ? (small ? "Remove from Featured" : "Featured") : "Feature"}
      aria-pressed={!!featured}
      className={small ? undefined : "size-hit"}
      onClick={() =>
        void run(
          setFeatured(id, !featured),
          featured ? `${title} is no longer featured` : `${title} is featured`,
          () => setFeatured(id, !!featured, featured),
        )
      }
    >
      <StarGlyph aria-hidden filled={!!featured} {...(featured ? { color: "accent" } : {})} />
    </GlyphButton>
  );
}
