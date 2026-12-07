"use client";

import {
  Button,
  Chip,
  ChipGroup,
  HStack,
  Pill,
  SearchField,
  Spacer,
  Table,
  TableRow,
  TextButton,
  ThinkingStar,
  VStack,
} from "@ws/ui";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Failure } from "../../../../../components/failure";
import { TRY_AGAIN } from "../../../../../content/errors";
import { count } from "../../../../../lib/format";
import { LiveSwitch } from "../../../_frame/live-switch";
import { When } from "../../../_frame/local-time";
import { findDocuments, setDocumentEnabled } from "../actions";
import { documentHref } from "../links";
import type { DocumentPage } from "../reads";
import { DOCUMENT_PAGE, DOCUMENT_SHOWS, type DocumentShow } from "../state";
import { MarkedName } from "./marked-name";

/** How long typing rests before the search goes to the server. */
const SETTLE_MS = 250;

type Row = DocumentPage["documents"][number];

/**
 * `page` with each row passed through `next`. The Off view's total follows a document going on
 * (out of the narrowing) or back off (into it), so it stays the server's count for it.
 */
function updated(
  page: DocumentPage,
  show: DocumentShow | null,
  next: (d: Row) => Row,
): DocumentPage {
  const documents = page.documents.map(next);
  if (show !== "off") return { ...page, documents };
  const off = (rows: Row[]) => rows.filter((d) => !d.enabled).length;
  return { documents, total: page.total - (off(page.documents) - off(documents)) };
}

/**
 * A source's documents, a page at a time from the server: found by title or key and, where some
 * are off or could not be indexed, narrowed to those. Each row has its switch, which turns the
 * document off or on at once, and beside its title a danger Not indexed pill, the indexer's error
 * on hover, where it could not read the document. A row opens
 * the document's page in the sheet, with every passage it holds. `first` is the unsearched,
 * unnarrowed first page; a fresh one, after a switch here or on a document's page, updates the
 * rows it holds in place, so the pages drawn below it stay and the table does not jump. In the Off
 * view a document turned on stays drawn, to be turned back off, but no longer counts: the total
 * and the next page's start are the rows the narrowing still holds.
 */
export function DocumentTable({
  source,
  first,
  total,
  off,
  notIndexed,
  editable,
}: {
  source: string;
  first: DocumentPage;
  /** How many documents the source holds, how many are off and how many could not be indexed, from the summary. */
  total: number;
  off: number;
  notIndexed: number;
  editable: boolean;
}) {
  const path = usePathname();
  const [query, setQuery] = useState("");
  const needle = query.trim();
  const held: Record<DocumentShow, number> = { off, failed: notIndexed };
  const [show, setShow] = useState<DocumentShow | null>(null);
  // A narrowing with nothing left to show (the last off document turned on) falls away with its
  // chip, and stays away if a document is turned off again.
  const emptied = show !== null && held[show] === 0;
  useEffect(() => {
    if (emptied) setShow(null);
  }, [emptied]);
  const [found, setFound] = useState(first);
  const [failed, setFailed] = useState(false);
  // Bumped by Try again, so the same search is asked for once more.
  const [attempt, setAttempt] = useState(0);
  const [loading, start] = useTransition();
  // Each request takes a ticket; an answer is shown only if no later request was made.
  const ticket = useRef(0);
  const ask = (offset: number) => findDocuments(source, needle, offset, show);

  // A new search, a new narrowing or Try again starts from its first page; the unsearched,
  // unnarrowed one is `first`.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the words, the narrowing and a new attempt are the triggers
  useEffect(() => {
    const mine = ++ticket.current;
    setFailed(false);
    if (!needle && !show) {
      setFound(first);
      return;
    }
    const timer = window.setTimeout(
      () =>
        start(async () => {
          try {
            const page = await ask(0);
            if (ticket.current === mine) setFound(page);
          } catch {
            if (ticket.current === mine) setFailed(true);
          }
        }),
      needle ? SETTLE_MS : 0,
    );
    return () => window.clearTimeout(timer);
  }, [needle, show, attempt]);

  // A fresh first page from the server: the unsearched, unnarrowed table with nothing drawn past
  // it takes it whole, and otherwise the rows it holds are brought up to date where they stand.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a fresh page is the trigger
  useEffect(() => {
    const fresh = new Map(first.documents.map((d) => [d.id, d]));
    setFound((prior) =>
      !needle && !show && prior.documents.length <= first.documents.length
        ? first
        : updated(prior, show, (d) => fresh.get(d.id) ?? d),
    );
  }, [first]);

  /** Saves a row's switch and, once saved, keeps the row's state, wherever it was drawn from. */
  const turn = async (id: string, enabled: boolean) => {
    const why = await setDocumentEnabled(id, enabled);
    if (!why)
      setFound((prior) => updated(prior, show, (d) => (d.id === id ? { ...d, enabled } : d)));
    return why;
  };

  // A document turned on in the Off view stays drawn but is no longer the server's: the next page
  // starts after the rows it still holds.
  const shown =
    show === "off" ? found.documents.filter((d) => !d.enabled).length : found.documents.length;

  const more = () => {
    const mine = ++ticket.current;
    start(async () => {
      try {
        const page = await ask(shown);
        if (ticket.current === mine)
          setFound((prior) => ({
            documents: [...prior.documents, ...page.documents],
            total: page.total,
          }));
      } catch {
        if (ticket.current === mine) setFailed(true);
      }
    });
  };

  const left = found.total - shown;
  const retry = <Button onClick={() => setAttempt((a) => a + 1)}>{TRY_AGAIN}</Button>;
  const narrowable = DOCUMENT_SHOWS.filter((s) => held[s.id] > 0);
  return (
    <>
      {/* A page past the first that did not come says so here; an empty table says it in place. */}
      <Failure why={failed && found.documents.length ? "The search did not run." : null} />
      <Table
        label="Documents"
        columns={[
          { key: "title", header: "Document" },
          { key: "passages", header: "Passages", kind: "mono", alignment: "trailing" },
          { key: "indexed", header: "Indexed", kind: "mono", wide: true },
          { key: "on", header: "On", kind: "control", alignment: "trailing" },
        ]}
        toolbar={
          total > 8 || narrowable.length ? (
            <VStack className="w-full">
              {total > 8 ? (
                <VStack width="sheet" className="w-full">
                  <SearchField
                    value={query}
                    onChange={setQuery}
                    placeholder="Find a document"
                    aria-label="Find a document by title or key"
                  />
                </VStack>
              ) : null}
              {narrowable.length ? (
                <ChipGroup label="Show" visibleLabel>
                  <Chip selected={!show} count={total} onClick={() => setShow(null)}>
                    All
                  </Chip>
                  {narrowable.map((s) => (
                    <Chip
                      key={s.id}
                      selected={show === s.id}
                      count={held[s.id]}
                      onClick={() => setShow(show === s.id ? null : s.id)}
                    >
                      {s.label}
                    </Chip>
                  ))}
                </ChipGroup>
              ) : null}
            </VStack>
          ) : null
        }
        footer={
          <HStack wrap>
            <span aria-live="polite">
              {left > 0
                ? `${count(shown)} of ${count(found.total)}`
                : `${count(found.total)} ${found.total === 1 ? "document" : "documents"}`}
            </span>
            <Spacer />
            {failed && found.documents.length ? (
              <TextButton font="caption" onClick={() => setAttempt((a) => a + 1)}>
                {TRY_AGAIN}
              </TextButton>
            ) : null}
            {left > 0 ? (
              <Button disabled={loading} onClick={more}>
                Show {count(Math.min(DOCUMENT_PAGE, left))} more
              </Button>
            ) : null}
          </HStack>
        }
        empty={
          failed ? (
            "The search did not run."
          ) : loading ? (
            <ThinkingStar />
          ) : total ? (
            "No documents match."
          ) : (
            "Nothing indexed yet."
          )
        }
        {...(failed ? { emptyAction: retry } : {})}
      >
        {found.documents.map((d) => (
          <TableRow
            key={d.id}
            href={documentHref(source, d.id)}
            selected={path === documentHref(source, d.id)}
            cells={{
              title: (
                <MarkedName name={d.title}>
                  {d.last_error ? (
                    <Pill
                      size="small"
                      tone="danger"
                      className="shrink-0"
                      fullText={`Not indexed: ${d.last_error}`}
                    >
                      Not indexed
                    </Pill>
                  ) : null}
                </MarkedName>
              ),
              passages: count(d.passage_count),
              indexed: <When iso={d.indexed_at} />,
              on: (
                <LiveSwitch
                  label={`${d.title} on`}
                  value={d.enabled}
                  editable={editable}
                  save={(v) => turn(d.id, v)}
                />
              ),
            }}
          />
        ))}
      </Table>
    </>
  );
}
