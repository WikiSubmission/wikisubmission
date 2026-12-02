import { type Block, blocksText, type Chapter } from "@ws/quran";
import { CoverHead } from "@ws/ui";
import { cover } from "@ws/ui/covers";
import Image from "next/image";
import { CHAPTER_TILE, chapterTone } from "../../lib/quran/chapter-tile";
import { suraFacts } from "../../lib/quran/sura-facts";

/**
 * A sura opening on its cover (`CoverHead`), as the app opens one: the painting fading into the
 * page, the name over its last stretch, the transliteration and the facts beneath. A sura without
 * a cover stands on its tile.
 */
export function SuraCover({ chapter, as = "h1" }: { chapter: Chapter; as?: "h1" | "h2" }) {
  const art = cover("sura", chapter.number);
  return (
    <CoverHead
      as={as}
      title={chapter.title}
      subtitle={chapter.transliterated}
      facts={suraFacts(chapter)}
      tone={chapterTone(chapter.number)}
      kind={CHAPTER_TILE.pattern}
      picture={
        art ? (
          <Image
            src={art}
            alt=""
            priority={as === "h1"}
            sizes="(min-width: 768px) 700px, 100vw" // tokens-allow: a responsive image hint for the browser, not a visual value
          />
        ) : undefined
      }
    />
  );
}

/**
 * The introduction or an appendix opening on its cover as a sura does (`CoverHead`), or on its
 * words alone until its painting is made: its name, then where it sits in the run and the time it
 * takes at a reader's pace, "Appendix 19 · 12 min read".
 */
export function DocumentCover({
  docKey,
  title,
  place,
  blocks,
  as = "h1",
}: {
  /** "introduction" or "appendix-19": the cover's visual and the tile's seed. */
  docKey: string;
  title: string;
  /** Where it sits in the run, when it is not the name itself: "Appendix 8". */
  place?: string | undefined;
  blocks: Block[];
  as?: "h1" | "h2";
}) {
  const art = cover(docKey);
  const minutes = Math.max(1, Math.round(blocksText(blocks).split(/\s+/).length / 230));
  return (
    <CoverHead
      as={as}
      seed={docKey}
      title={title}
      facts={[place, `${minutes} min read`].filter(Boolean).join(" · ")}
      width="reading"
      // No backdrop until the document's painting is made: it opens on its words.
      tile={false}
      picture={
        art ? (
          <Image
            src={art}
            alt=""
            priority={as === "h1"}
            sizes="(min-width: 768px) 700px, 100vw" // tokens-allow: a responsive image hint for the browser, not a visual value
          />
        ) : undefined
      }
    />
  );
}
