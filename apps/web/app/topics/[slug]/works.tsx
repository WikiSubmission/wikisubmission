import { ResultExcerpt, ResultItem, type ResultKind, ResultList } from "@ws/reader";
import { RecordingGlyph } from "@ws/ui";
import type { TopicFiled } from "../../../lib/quran/topics";

/**
 * The card each kind of work takes, for its glyph. Its line is always our words about the work, so
 * none takes scripture's face (`verse`) or a transcript's slant (`recording`).
 */
const CARDS: Record<string, ResultKind> = {
  book: "book",
  scripture: "book",
  document: "document",
  newsletter: "issue",
};

/**
 * The works filed under a topic, the ones most about it first, each the card a search result is
 * (`ResultItem`): its title, and under it what it has to do with the topic, in a sentence
 * (`about`). Who made it and when are on the work's own page.
 */
export function Works({ works }: { works: TopicFiled[] }) {
  return (
    <ResultList>
      {works.map((w) => (
        <ResultItem
          key={w.id}
          kind={CARDS[w.format] ?? "post"}
          {...(w.format === "recording" ? { glyph: <RecordingGlyph /> } : {})}
          head={w.title}
          href={`/library/work/${w.slug}`}
          label={w.title}
        >
          {w.about ? <ResultExcerpt>{w.about}</ResultExcerpt> : null}
        </ResultItem>
      ))}
    </ResultList>
  );
}
