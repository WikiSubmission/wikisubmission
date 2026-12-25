"use client";

import { GlyphButton, StarGlyph } from "@ws/ui";
import { FlowFeatured, useFlow } from "../../_frame/flow";
import { setFeatured } from "./actions";
import type { FeaturedAt } from "./filing";

interface FeatureProps {
  id: string;
  title: string;
  featured: FeaturedAt | null;
}

function useFeature({ id, title, featured }: FeatureProps) {
  const { run } = useFlow();
  return () =>
    void run(
      setFeatured(id, !featured),
      featured ? `${title} is no longer featured` : `${title} is featured`,
      () => setFeatured(id, !!featured, featured),
    );
}

/** On its page, whether a live file or collection leads Studio's front, beside where it stands. */
export function FeatureStanding(props: FeatureProps) {
  const change = useFeature(props);
  return (
    <FlowFeatured featured={!!props.featured} says="It leads Studio's front" choose={change} />
  );
}

/** The same at a row's end, among others: a star alone. */
export function FeatureButton(props: FeatureProps) {
  const { editable } = useFlow();
  const change = useFeature(props);
  if (!editable) return null;
  const { title, featured } = props;
  return (
    <GlyphButton
      aria-label={featured ? `Remove ${title} from Featured` : `Feature ${title}`}
      title={featured ? "Remove from Featured" : "Feature"}
      aria-pressed={!!featured}
      onClick={change}
    >
      <StarGlyph aria-hidden filled={!!featured} {...(featured ? { color: "accent" } : {})} />
    </GlyphButton>
  );
}
