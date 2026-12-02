import { cn } from "@ws/ui";
import archiveKeeper from "@ws/ui/assets/figures/figure-archive-keeper.png";
import builderWithNotes from "@ws/ui/assets/figures/figure-builder-with-notes.png";
import communityTable from "@ws/ui/assets/figures/figure-community-table.png";
import heartOnHand from "@ws/ui/assets/figures/figure-heart-on-hand.png";
import listeningStudy from "@ws/ui/assets/figures/figure-listening-study.png";
import prayerRhythm from "@ws/ui/assets/figures/figure-prayer-rhythm.png";
import prayingSeated from "@ws/ui/assets/figures/figure-praying-seated.png";
import prostrating from "@ws/ui/assets/figures/figure-prostrating.png";
import readerAtThreshold from "@ws/ui/assets/figures/figure-reader-at-threshold.png";
import relaxedHeadphones from "@ws/ui/assets/figures/figure-relaxed-headphones.png";
import translatorsDesk from "@ws/ui/assets/figures/figure-translators-desk.png";
import underMoon from "@ws/ui/assets/figures/figure-under-moon.png";
import usingComputer from "@ws/ui/assets/figures/figure-using-computer.png";
import wavingHello from "@ws/ui/assets/figures/figure-waving-hello.png";
import writingNotes from "@ws/ui/assets/figures/figure-writing-notes.png";
import Image, { type StaticImageData } from "next/image";

/**
 * The figure set: warm monochrome artwork on transparent ground. Each entry names the surface
 * it is meant for, so a page picks the figure by meaning, never by taste.
 */
export const FIGURES = {
  "under-moon": {
    src: underMoon,
    alt: "A seated figure looking up at a crescent moon",
    use: "Home hero. The mark's companion.",
  },
  "reader-at-threshold": {
    src: readerAtThreshold,
    alt: "A seated figure reading an open book",
    use: "Reader onboarding and empty states.",
  },
  "translators-desk": {
    src: translatorsDesk,
    alt: "A figure at a desk with papers",
    use: "Appendices and translation notes.",
  },
  "writing-notes": {
    src: writingNotes,
    alt: "A figure writing in a notebook",
    use: "Newsletters.",
  },
  "listening-study": {
    src: listeningStudy,
    alt: "A figure listening while studying",
    use: "Media archive and recitations.",
  },
  "relaxed-headphones": {
    src: relaxedHeadphones,
    alt: "A reclining figure wearing headphones",
    use: "Music.",
  },
  "prayer-rhythm": {
    src: prayerRhythm,
    alt: "A figure in the rhythm of prayer",
    use: "Prayer times.",
  },
  "praying-seated": {
    src: prayingSeated,
    alt: "A figure seated in prayer",
    use: "Contact Prayer pages.",
  },
  prostrating: {
    src: prostrating,
    alt: "A figure prostrating",
    use: "Worship and submission pages.",
  },
  "community-table": {
    src: communityTable,
    alt: "Three figures reading together at a table",
    use: "Community, About, and the closing statement.",
  },
  "heart-on-hand": {
    src: heartOnHand,
    alt: "A figure holding a heart in an open hand",
    use: "The nonprofit statement and giving, if it ever exists.",
  },
  "archive-keeper": {
    src: archiveKeeper,
    alt: "A figure tending an archive",
    use: "Archive and history pages.",
  },
  "using-computer": {
    src: usingComputer,
    alt: "A figure working at a computer",
    use: "Search and tools.",
  },
  "builder-with-notes": {
    src: builderWithNotes,
    alt: "A figure building with notes in hand",
    use: "Source code and contributing.",
  },
  "waving-hello": {
    src: wavingHello,
    alt: "A figure waving hello",
    use: "Greeting, onboarding, and the not-found page.",
  },
} as const satisfies Record<string, { src: StaticImageData; alt: string; use: string }>;

export type FigureName = keyof typeof FIGURES;

const SIZE = { hero: "w-figure-hero", section: "w-figure-section", card: "w-figure-card" } as const;

/** One figure on a surface, at a manifest size. It sits on the page and is never cropped or used as a backdrop. */
export function Figure({
  name,
  size = "section",
  className,
  priority,
}: {
  name: FigureName;
  size?: keyof typeof SIZE;
  className?: string;
  priority?: boolean;
}) {
  const f = FIGURES[name];
  return (
    <Image
      src={f.src}
      alt={f.alt}
      className={cn("h-auto select-none", SIZE[size], className)}
      {...(priority ? { priority: true } : {})}
      sizes="(min-width: 768px) 320px, 60vw" // tokens-allow: a responsive image hint for the browser, not a visual value
    />
  );
}
