import type { ResultKind } from "@ws/reader";
import { Card, Lede, NavLink, Text, TextLink, VStack } from "@ws/ui";
import { spansOf } from "../../../components/reader-sheets/ai-markup";
import { inline } from "../../../components/reader-sheets/ai-text";
import { playAt, RESULT_ACTIONS } from "../../../content/search";
import type { TopicPosition } from "../../../lib/quran/topics";
import type { ReaderState } from "../../../lib/reader/href";

/** Each kind of work, as its chip names it and its cards are set (ResultKind). */
const SETS: Record<string, { title: string; kind: ResultKind }> = {
  book: { title: "Books", kind: "book" },
  document: { title: "Appendices", kind: "document" },
  recording: { title: "Recordings", kind: "recording" },
  newsletter: { title: "Newsletters", kind: "issue" },
  article: { title: "Articles", kind: "post" },
  scripture: { title: "Scripture", kind: "verse" },
};
const OTHER = { title: "Elsewhere", kind: "post" as ResultKind };

/** A quote's place on the work's page: a recording's moment, a page of a PDF, else the part. */
function placeOf(location: string, part: number): string {
  const time = location.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (time) {
    const [h, m, s] = time[3] ? [time[1], time[2], time[3]] : ["0", time[1], time[2]];
    return `?t=${Number(h) * 3600 + Number(m) * 60 + Number(s)}`;
  }
  const page = location.match(/^page (\d+)$/i);
  if (page) return `?page=${page[1]}`;
  return `?part=${part}#part-${part}`;
}

/**
 * Where a quote is, as its note names it: "Page 4", "Part 3", and a moment in a recording as a
 * time ("33m 51s", "1h 2m 3s"), which "33:51" is not taken for a verse.
 */
function whereOf(location: string, part: number): string {
  const time = location.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (time) {
    const [h, m, s] = time[3] ? [time[1], time[2], time[3]] : ["0", time[1], time[2]];
    return [Number(h) ? `${Number(h)}h` : "", `${Number(m)}m`, `${Number(s)}s`]
      .filter(Boolean)
      .join(" ");
  }
  const page = location.match(/^page (\d+)$/i);
  if (page) return `Page ${page[1]}`;
  return location || `Part ${part}`;
}

/** What a screen reader hears for the way to a quote: where it goes and what it does there. */
function actionOf(format: string, location: string): string {
  if (/^\d+:\d{2}/.test(location)) return playAt(location);
  if (format === "document") return RESULT_ACTIONS.appendix;
  if (format === "newsletter") return RESULT_ACTIONS.newsletter;
  return RESULT_ACTIONS.book;
}

/** A kind of work as its chip names it and its cards are set: Books, Appendices, ... */
export const setOf = (format: string) => SETS[format] ?? OTHER;

/** Statements beside one another drawn from one work, so the work heads them once. */
function byWork(positions: TopicPosition[]) {
  const runs: Array<{ work: TopicPosition["work"]; positions: TopicPosition[] }> = [];
  for (const p of positions) {
    const last = runs.at(-1);
    if (last?.work.id === p.work.id) last.positions.push(p);
    else runs.push({ work: p.work, positions: [p] });
  }
  return runs;
}

/**
 * A topic's statements, a card for each work they come from: its title (the way to it), with who
 * wrote a book beneath, then close under it each statement it makes on the topic, set apart
 * by hairlines. A statement is the line that matters, set as a page's lede is (`Lede`) in the
 * first ink, its
 * quotes marked after it by number and given beneath as notes, as an encyclopedia cites: each the
 * words that establish it, small, the verses and appendices it names linked as anywhere on the
 * site (`spansOf`, `inline`), and where they are in the work as the way there (a page, a minute,
 * a part). His own books
 * lead, then the appendices, his recorded talks and the community's newsletters. A quote that
 * opens on a quotation mark of its own (a verse it cites) is not wrapped in another.
 */
export function Positions({
  positions,
  state,
}: {
  positions: TopicPosition[];
  state: ReaderState;
}) {
  return (
    <VStack spacing="md">
      {byWork(positions).map(({ work, positions: made }) => {
        const kind = setOf(work.format).kind;
        return (
          <Card key={work.id} padding="none" className="overflow-hidden">
            <section aria-label={work.title}>
              <header className="bg-fill/50 px-md py-sm">
                <Text as="h3" font="label-sm">
                  <NavLink href={`/library/work/${work.slug}`} font="label-sm" color="secondary">
                    {kind === "issue" ? work.title.replace(", ", " · ") : work.title}
                  </NavLink>
                </Text>
                {kind === "book" && work.author ? (
                  <Text font="subhead" color="tertiary">
                    {work.author}
                  </Text>
                ) : null}
              </header>
              <ol className="divide-y divide-hairline-1">
                {made.map((p) => (
                  <li key={p.id} className="px-md py-md">
                    <VStack spacing="sm">
                      {/* The card's width, as its notes run beneath it, not a header's measure. */}
                      <Lede color="primary" width="wide">
                        {p.statement}
                        <Text
                          as="sup"
                          font="caption"
                          color="tertiary"
                          aria-hidden
                          className="ms-px tabular-nums"
                        >
                          {p.quotes.map((_, i) => i + 1).join(", ")}
                        </Text>
                      </Lede>
                      <ol aria-label="Where it says so" className="flex flex-col gap-xs">
                        {p.quotes.map((q, i) => (
                          <li key={`${q.part} ${q.quote}`} className="flex gap-xs">
                            <Text
                              as="span"
                              font="caption"
                              color="tertiary"
                              className="tabular-nums"
                            >
                              {i + 1}
                            </Text>
                            <Text as="span" font="caption" color="secondary">
                              {inline(
                                spansOf(/^["“]/.test(q.quote) ? q.quote : `“${q.quote}”`),
                                state,
                              )}{" "}
                              <TextLink
                                font="caption"
                                href={`/library/work/${work.slug}${placeOf(q.location, q.part)}`}
                                aria-label={`${actionOf(work.format, q.location)}: ${work.title}, ${whereOf(q.location, q.part)}`}
                                className="whitespace-nowrap"
                              >
                                {whereOf(q.location, q.part)}
                              </TextLink>
                            </Text>
                          </li>
                        ))}
                      </ol>
                    </VStack>
                  </li>
                ))}
              </ol>
            </section>
          </Card>
        );
      })}
    </VStack>
  );
}
