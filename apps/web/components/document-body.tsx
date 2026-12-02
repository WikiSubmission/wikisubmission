import type { Block, ListItem, Run } from "@ws/quran";
import {
  Document,
  DocumentBlock,
  DocumentCaption,
  DocumentDisplay,
  DocumentDivider,
  DocumentHeading,
  DocumentItem,
  DocumentList,
  DocumentNote,
  DocumentParagraph,
  DocumentQuote,
  type DocumentShape,
  DocumentSignature,
  DocumentTable,
  DocumentTotal,
  splitInitial,
} from "@ws/reader";
import { ArabicInline, Text, type TextProps } from "@ws/ui";
import type { ReactNode } from "react";

const figureSrc = (id: string) => `/quran/figures/${id}`;
const textOf = (runs: Run[] = []) => runs.map((r) => ("t" in r ? r.t : "")).join("");

/** The font and color of the line a run sits in, so a bold run is that font's bold and nothing else. */
interface Line {
  font: NonNullable<TextProps["font"]>;
  color: NonNullable<TextProps["color"]>;
}
const READING: Line = { font: "reading", color: "primary" };
const ENTRY: Line = { font: "label", color: "primary" };
const SMALL: Line = { font: "subhead", color: "secondary" };

/** Runs as inline text: emphasis kept, verse line breaks kept, Arabic in its own face. */
function inline(runs: Run[], line: Line = READING): ReactNode[] {
  // Runs are fixed and in order; their place is their identity.
  return runs.map((r, k) => {
    // biome-ignore lint/suspicious/noArrayIndexKey: a run's place is its identity
    if ("br" in r) return <br key={k} />;
    if ("tab" in r) return null;
    if ("img" in r)
      return (
        // biome-ignore lint/performance/noImgElement: a figure from the database, sized by the line
        <img
          // biome-ignore lint/suspicious/noArrayIndexKey: a run's place is its identity
          key={k}
          src={figureSrc(r.img.id)}
          alt=""
          className="inline-block align-middle dark:invert"
          style={{ height: "1.2em", width: "auto" }}
        />
      );
    let node: ReactNode = r.t;
    if (r.ar) node = <ArabicInline>{node}</ArabicInline>;
    if (r.sup) node = <sup>{node}</sup>;
    if (r.u) node = <u className="underline-offset-2">{node}</u>;
    if (r.i) node = <em>{node}</em>;
    if (r.b)
      node = (
        <Text as="strong" font={line.font} color={line.color} weight="semibold">
          {node}
        </Text>
      );
    // biome-ignore lint/suspicious/noArrayIndexKey: a run's place is its identity
    return <span key={k}>{node}</span>;
  });
}

/** A line's text and what is set right after its tab: a citation, a value. */
function split(runs: Run[]): { main: Run[]; aside: Run[] } {
  const at = runs.findIndex((r) => "tab" in r);
  return at < 0
    ? { main: runs, aside: [] }
    : { main: runs.slice(0, at), aside: runs.slice(at + 1) };
}

/**
 * The letter a document opens on, dropped two lines as the book drops its first verse's, by the
 * book's own rule (`splitInitial`). Only a plain run drops one: a bold or Arabic opening stays
 * whole.
 */
function dropInitial(runs: Run[]): { initial: string; rest: Run[] } | undefined {
  const first = runs[0];
  if (!first || !("t" in first) || first.b || first.ar) return undefined;
  const split = splitInitial(first.t);
  if (!split) return undefined;
  const [initial, after] = split;
  return { initial, rest: after ? [{ ...first, t: after }, ...runs.slice(1)] : runs.slice(1) };
}

/**
 * Prose, justified and hyphenated. A citation it closes with sits beneath it on the trailing
 * side. The document's opening paragraph drops its first letter; a section's opening paragraph
 * sets its first line in small caps.
 */
function Paragraph({
  runs,
  opens,
  initial,
}: {
  runs: Run[];
  opens?: boolean | undefined;
  initial?: boolean | undefined;
}) {
  const { main, aside } = split(runs);
  const dropped = initial ? dropInitial(main) : undefined;
  return (
    <DocumentParagraph
      opens={opens}
      initial={dropped?.initial}
      cite={aside.length ? inline(aside, SMALL) : undefined}
    >
      {inline(dropped ? dropped.rest : main)}
    </DocumentParagraph>
  );
}

/** A section head in the voice, centered; a subhead in small caps, as the book sets a subtitle. */
function Heading({ block }: { block: Extract<Block, { kind: "heading" }> }) {
  return block.level === 1 ? (
    <DocumentHeading>{inline(block.runs, { font: "heading", color: "primary" })}</DocumentHeading>
  ) : (
    <DocumentHeading level="subheading" as="h3">
      {inline(block.runs, SMALL)}
    </DocumentHeading>
  );
}

/** A value short enough to stand at the end of a leader; a longer one runs on as text. */
const LEADER_VALUE = 24;

/**
 * Numbered items, the number hanging before each. An item that carries a value (the book's dot
 * leaders) sets it at the end of a dotted leader on its last line; prose items, and a value too
 * long for a leader, run on in the reading measure.
 */
function List({ items }: { items: ListItem[] }) {
  const valued = items.filter((it) => it.value?.length).length * 2 >= items.length;
  const line = valued ? ENTRY : READING;
  const leads = (it: ListItem) =>
    valued && !!it.value?.length && textOf(it.value).trim().length <= LEADER_VALUE;
  return (
    <DocumentList>
      {items.map((it, i) => (
        <DocumentItem
          // biome-ignore lint/suspicious/noArrayIndexKey: items have no identity beyond their place
          key={i}
          marker={it.marker}
          font={valued ? "label" : "reading"}
          value={leads(it) && it.value ? inline(it.value, line) : undefined}
        >
          {inline(it.runs, line)}
          {!leads(it) && it.value?.length ? <> {inline(it.value, line)}</> : null}
        </DocumentItem>
      ))}
    </DocumentList>
  );
}

const cellText = (c: Run[]) => textOf(c).trim();
const FIGURES = /^[\d.,:;()[\]+=x×\-/%#*⋮\s]+$/;
const isFormula = (runs: Run[]) => {
  const t = cellText(runs);
  return (
    FIGURES.test(t.replace(/[A-Za-z]/g, "")) &&
    /\d/.test(t) &&
    t.replace(/[^A-Za-z]/g, "").length < 12
  );
};

/** A two-column table of figures at least this long is long enough to stand in several runs. */
const RUN_FROM = 24;

/**
 * How many rows each run of a long table holds: the order of revelation's 114 pairs make six of
 * 19, set side by side as the measure allows, each a plain table with the column names over it.
 */
const RUN_ROWS = 19;

/**
 * A table as print rules one: its name above, a rule above and below the table and a heavier one
 * under the column names, its notes (a total, a formula) beneath. Leading rows name the columns;
 * a column of figures sits to the right. A long two-column table of figures stands in runs.
 */
function Table({ block }: { block: Extract<Block, { kind: "table" }> }) {
  const header = block.header ?? 0;
  const head = block.rows.slice(0, header);
  const body = block.rows.slice(header);
  const width = Math.max(...block.rows.map((r) => r.length));
  const figures = Array.from({ length: width }, (_, k) => {
    const cells = body.map((r) => cellText(r[k] ?? [])).filter(Boolean);
    return cells.length > 0 && cells.filter((t) => FIGURES.test(t)).length / cells.length >= 0.7;
  });
  const plainCell = (c: Run[]) =>
    c.map((r) => ("t" in r ? { t: r.t, ...(r.ar ? { ar: true as const } : {}) } : r));
  const caption = block.caption?.length ? (
    <DocumentCaption as="figcaption">{inline(plainCell(block.caption), SMALL)}</DocumentCaption>
  ) : null;
  const headCells = head.map((row) => row.map((c) => inline(plainCell(c), SMALL)));
  // A long two-column table of figures, such as the order of revelation, stands as plain tables
  // side by side, a run of rows each, rather than one column a page long.
  if (width === 2 && figures.every(Boolean) && body.length >= RUN_FROM && !block.notes?.length) {
    const runs = Array.from({ length: Math.ceil(body.length / RUN_ROWS) }, (_, i) =>
      body.slice(i * RUN_ROWS, (i + 1) * RUN_ROWS),
    );
    return (
      <figure className="flex flex-col gap-sm">
        {caption}
        <div className="document-runs">
          {runs.map((run, i) => (
            <DocumentTable
              // biome-ignore lint/suspicious/noArrayIndexKey: runs have no identity beyond their place
              key={i}
              head={headCells}
              body={run.map((row) => row.map((c) => inline(plainCell(c), ENTRY)))}
              figures={figures}
            />
          ))}
        </div>
      </figure>
    );
  }
  return (
    <figure className="flex flex-col gap-sm">
      {caption}
      <DocumentTable
        head={headCells}
        body={body.map((row) => row.map((c) => inline(plainCell(c), ENTRY)))}
        figures={figures}
      />
      {(block.notes ?? []).map((n, i) =>
        isFormula(n) ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: notes have no identity beyond their place
          <DocumentTotal key={i}>{inline(n, ENTRY)}</DocumentTotal>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: notes have no identity beyond their place
          <DocumentCaption key={i}>{inline(n, SMALL)}</DocumentCaption>
        ),
      )}
    </figure>
  );
}

/** A figure from the book, centered at its own proportions; a scan turns light on dark in dark mode. */
function Figure({ block }: { block: Extract<Block, { kind: "figure" }> }) {
  return (
    <figure className="flex justify-center py-xs">
      {/* biome-ignore lint/performance/noImgElement: a figure from the database, at its own proportions */}
      <img
        src={figureSrc(block.figure)}
        alt={block.alt}
        loading="lazy"
        className="h-auto rounded-card dark:invert"
        style={{ width: `${Math.min(100, Math.max(40, Math.round(block.width * 100)))}%` }}
      />
    </figure>
  );
}

/** Blocks inside an extract or a box: prose set plain, a breath apart, never indented. */
function Inner({ blocks }: { blocks: Block[] }) {
  return blocks.map((b, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: a document's blocks are fixed and in order
    <BlockView key={i} block={b} />
  ));
}

/** How a block sits in the flow, for the spacing between neighbors. */
function shapeOf(b: Block): DocumentShape {
  if (b.kind === "paragraph")
    return b.caption ? "caption" : b.signature ? "signature" : "paragraph";
  if (b.kind === "heading") return b.level === 1 ? "heading" : "subheading";
  return b.kind;
}

function BlockView({
  block,
  opens,
  initial,
}: {
  block: Block;
  opens?: boolean | undefined;
  initial?: boolean | undefined;
}) {
  switch (block.kind) {
    case "heading":
      return <Heading block={block} />;
    case "paragraph":
      if (block.caption) return <DocumentCaption>{inline(block.runs, SMALL)}</DocumentCaption>;
      if (block.signature)
        return <DocumentSignature>{inline(block.runs, ENTRY)}</DocumentSignature>;
      return <Paragraph runs={block.runs} opens={opens} initial={initial} />;
    case "display":
      // A short formula in the voice, a long constructed number in lining figures.
      return <DocumentDisplay figures={block.numeric}>{inline(block.runs)}</DocumentDisplay>;
    case "list":
      return <List items={block.items} />;
    case "table":
      return <Table block={block} />;
    case "figure":
      return <Figure block={block} />;
    case "divider":
      return <DocumentDivider />;
    case "quote":
      // Scripture or an epigraph, set in from both sides, its citations beneath each passage.
      return (
        <DocumentQuote>
          <Inner blocks={block.blocks} />
        </DocumentQuote>
      );
    case "note":
      return (
        <DocumentNote>
          <Inner blocks={block.blocks} />
        </DocumentNote>
      );
  }
}

/**
 * The introduction or an appendix, rendered from its blocks as the book sets a page, in one
 * column: the blocks in the reading voice, under the cover that names it (`CoverHead`). The first paragraph of the
 * document opens on a drop initial, and the first after each section head on a line of small
 * caps.
 */
export function DocumentBody({ blocks }: { blocks: Array<Block & { position?: number }> }) {
  const shapes = blocks.map(shapeOf);
  const first = shapes.indexOf("paragraph");
  const opens = new Set<number>();
  if (first >= 0) opens.add(first);
  shapes.forEach((s, i) => {
    if (s === "heading") {
      const next = shapes.findIndex((t, j) => j > i && t === "paragraph");
      if (next >= 0 && shapes.slice(i + 1, next).every((t) => t === "subheading")) opens.add(next);
    }
  });
  return (
    <Document className="pb-lg">
      {blocks.map((b, i) => (
        <DocumentBlock
          // A search result links to the block it found, by its place in the document.
          key={b.position ?? i}
          id={b.position === undefined ? undefined : `block-${b.position}`}
          className={b.position === undefined ? undefined : "block-anchor"}
          shape={shapeOf(b)}
        >
          <BlockView block={b} opens={opens.has(i)} initial={i === first} />
        </DocumentBlock>
      ))}
    </Document>
  );
}
