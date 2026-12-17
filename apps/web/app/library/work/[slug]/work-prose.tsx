import type { Row } from "@ws/db";
import { DocumentTable, tableWraps } from "@ws/reader";
import { Text, VStack } from "@ws/ui";
import { Fragment } from "react";
import { scriptureOf, spansOf } from "../../../../components/reader-sheets/ai-markup";
import { inline } from "../../../../components/reader-sheets/ai-text";
import { plainState } from "../../../../lib/reader/href";

type Part = Row<"library_text_parts">;

/**
 * What a part was on its page, as the import kept it (`htmlBlocks`, and an issue's `continued`
 * lines); prose when it says nothing.
 */
function shapeOf(part: Part): {
  shape: string;
  level: number;
  ordered: boolean;
  rows: string[][];
  head: number;
} {
  const meta =
    part.meta && typeof part.meta === "object" && !Array.isArray(part.meta)
      ? (part.meta as Record<string, unknown>)
      : {};
  return {
    shape: typeof meta.shape === "string" ? meta.shape : "paragraph",
    level: typeof meta.level === "number" ? meta.level : 2,
    ordered: meta.ordered === true,
    rows: Array.isArray(meta.rows)
      ? meta.rows.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "")) : []))
      : [],
    head: typeof meta.head === "number" ? meta.head : 0,
  };
}

/**
 * A part's words as they read. Text imported before inline marks were taken out cleanly keeps a
 * gap where one stood ("the contempt ."): it is closed before punctuation and before a dash run
 * into the next word.
 */
export function tidy(body: string): string {
  return body.replace(/[ \t]+([.,;:!?)\]”’])/g, "$1").replace(/[ \t]+\u2014(?=\S)/g, "\u2014");
}

/** A page's hard-wrapped lines as one paragraph; a blank line stays a break. */
const joined = (body: string) => body.replace(/[ \t]*\n(?!\n)[ \t]*/g, " ").replace(/\n\n+/g, "\n");

type Group = { kind: "list"; ordered: boolean; items: Part[] } | { kind: "one"; part: Part };

/** A figure, a count or a sum ("19 x 3", "9899 (19x521)"): such a column sits to the right. */
const FIGURE = /^[\d.,\s()x×+=-]+$/i;

/** A table part's rows under its head, its columns of figures marked as print sets them. */
function TablePart({ part, scripture }: { part: Part; scripture: "quran" | "bible" }) {
  const { rows, head } = shapeOf(part);
  const body = rows.slice(head);
  const columns = Math.max(0, ...rows.map((r) => r.length));
  const figures = Array.from({ length: columns }, (_, k) => {
    const cells = body.map((r) => r[k] ?? "").filter(Boolean);
    return cells.length > 0 && cells.every((c) => FIGURE.test(c));
  });
  const cell = (c: string) => inline(spansOf(tidy(c), scripture, true), plainState);
  return (
    <div id={`part-${part.position}`}>
      <DocumentTable
        head={rows.slice(0, head).map((r) => r.map(cell))}
        body={body.map((r) => Array.from({ length: columns }, (_, k) => cell(r[k] ?? "")))}
        figures={figures}
        wraps={tableWraps(rows)}
      />
    </div>
  );
}

/** Consecutive items of one list gathered, so they render as the list they were. */
function grouped(parts: readonly Part[]): Group[] {
  const groups: Group[] = [];
  for (const part of parts) {
    const { shape, ordered } = shapeOf(part);
    const last = groups.at(-1);
    if (shape === "item") {
      if (last?.kind === "list" && last.ordered === ordered) last.items.push(part);
      else groups.push({ kind: "list", ordered, items: [part] });
    } else {
      groups.push({ kind: "one", part });
    }
  }
  return groups;
}

/**
 * A long read's lines run to the column's edge. The roles wrap `pretty`, which Safari works out
 * over a whole paragraph, shortening lines to even them and leaving a ragged gap at the trailing
 * edge of a long article; ordinary wrapping fills each line.
 */
const EVEN = "text-wrap";

/**
 * A work read from a page of prose (a post, an issue), set as the article it was and as the
 * app sets it: its paragraphs at the lead's size in the regular weight in the narrow column, as a
 * topic's account reads, its main headings at
 * the title's size with room above each and a step down beneath them, its quotations inset
 * behind a hairline, its lists, and every verse or appendix it names a link that opens in the
 * verse sheet, as SubmissionAI's answers are set; an address it writes out is a link too, opened
 * in a new tab. Each part keeps its `part-N` anchor, where a
 * citation lands.
 */
export function WorkProse({ parts }: { parts: readonly Part[] }) {
  const anchor = (part: Part) => `part-${part.position}`;
  // A study of the Bible (a page of Problems in Christianity) cites the Bible with its bare keys,
  // and the Quran only in brackets or by name.
  const scripture = scriptureOf(parts.map((p) => p.body));
  // An address the text writes out is a link, as the app's text makes it.
  const words = (part: Part) => inline(spansOf(tidy(part.body), scripture, true), plainState);
  // A page's text was read from a PDF with its lines broken where the page broke them: the
  // lines are joined back into their paragraph, and each new page is named where it begins.
  let page: string | null = null;
  const pageMark = (part: Part) => {
    if (part.location_kind !== "page" || part.page === null || part.page === page) return null;
    page = part.page;
    return (
      <Text
        as="span"
        id={`page-${part.page}`}
        font="caption"
        color="tertiary"
        className="block scroll-mt-bars pt-sm"
      >
        Page {part.page}
      </Text>
    );
  };
  const first = (group: Group) => (group.kind === "list" ? group.items[0] : group.part) as Part;
  const body = (group: Group) =>
    group.kind === "list" ? (
      <VStack
        as={group.ordered ? "ol" : "ul"}
        spacing="xs"
        key={anchor(group.items[0] as Part)}
        className={group.ordered ? "list-decimal ps-md" : "list-disc ps-md"}
      >
        {group.items.map((part) => (
          <Text
            as="li"
            key={part.id}
            id={anchor(part)}
            font="lead"
            weight="regular"
            color="primary"
            className={EVEN}
          >
            {words(part)}
          </Text>
        ))}
      </VStack>
    ) : shapeOf(group.part).shape === "heading" ? (
      <Text
        as={shapeOf(group.part).level <= 2 ? "h2" : shapeOf(group.part).level === 3 ? "h3" : "h4"}
        key={group.part.id}
        id={anchor(group.part)}
        dir="auto"
        font={
          shapeOf(group.part).level <= 2
            ? "title"
            : shapeOf(group.part).level === 3
              ? "heading"
              : "label"
        }
        color="primary"
        className="scroll-mt-bars pt-lg"
      >
        {words(group.part)}
      </Text>
    ) : shapeOf(group.part).shape === "table" && shapeOf(group.part).rows.length ? (
      <TablePart key={group.part.id} part={group.part} scripture={scripture} />
    ) : shapeOf(group.part).shape === "quote" ? (
      <Text
        as="blockquote"
        key={group.part.id}
        id={anchor(group.part)}
        dir="auto"
        font="lead"
        weight="regular"
        color="secondary"
        className={`whitespace-pre-line border-s border-hairline-1 ps-md ${EVEN}`}
      >
        {words(group.part)}
      </Text>
    ) : shapeOf(group.part).shape === "continued" ? (
      // "Cont'd on page 2" says nothing where the pages run on. Hidden, it takes no gap.
      <span id={anchor(group.part)} hidden />
    ) : group.part.location_kind === "page" ? (
      <Text
        id={anchor(group.part)}
        dir="auto"
        font="lead"
        weight="regular"
        color="primary"
        className={EVEN}
      >
        {inline(spansOf(tidy(joined(group.part.body)), scripture, true), plainState)}
      </Text>
    ) : (
      <Text
        key={group.part.id}
        id={anchor(group.part)}
        dir="auto"
        font="lead"
        weight="regular"
        color="primary"
        className={`whitespace-pre-line ${EVEN}`}
      >
        {words(group.part)}
      </Text>
    );
  return (
    // The narrow column rather than the reading measure: an article on a desk read too pinched at
    // the measure the Quran's verses keep.
    <VStack spacing="md" width="narrow">
      {grouped(parts).map((group) => (
        // Each page is named where it begins, whatever opens it: an issue's page opens on its title.
        <Fragment key={first(group).id}>
          {pageMark(first(group))}
          {body(group)}
        </Fragment>
      ))}
    </VStack>
  );
}
