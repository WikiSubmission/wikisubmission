import { ResultExcerpt, ResultItem, type ResultKind, ResultList } from "@ws/reader";
import { RecordingGlyph } from "@ws/ui";
import { libraryDate } from "../../../lib/library/labels";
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
 * (`ResultItem`): its title, who made it and when, and under them what it has to do with the
 * topic, in a sentence (`about`). An issue is its title alone, which says whose it is and when.
 */
export function Works({ works }: { works: TopicFiled[] }) {
  return (
    <ResultList>
      {works.map((w) => {
        const made =
          w.format === "newsletter" ? [] : [w.author, libraryDate(w.published_on, w.format)];
        return (
          <ResultItem
            key={w.id}
            kind={CARDS[w.format] ?? "post"}
            {...(w.format === "recording" ? { glyph: <RecordingGlyph /> } : {})}
            head={w.title}
            detail={made.filter(Boolean).join(", ") || undefined}
            href={`/library/work/${w.slug}`}
            label={w.title}
          >
            {w.about ? <ResultExcerpt>{w.about}</ResultExcerpt> : null}
          </ResultItem>
        );
      })}
    </ResultList>
  );
}
