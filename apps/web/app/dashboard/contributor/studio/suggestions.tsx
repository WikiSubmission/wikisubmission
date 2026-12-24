"use client";

import type { StudioQuote, StudioSuggestion } from "@ws/db/contract";
import {
  Button,
  Chip,
  FieldDialog,
  HStack,
  SparkleGlyph,
  Text,
  ThinkingStar,
  Tooltip,
} from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import type { TeamFile } from "../../../../lib/studio";
import { tags } from "../../../../lib/studio";
import { useFlow } from "../../_frame/flow";
import { useUnsaved } from "../../_frame/unsaved";
import { useFiling } from "./filed";
import { type FileChange, keeping, newTo, readable, visual } from "./filing";
import { getQuote, suggest } from "./suggest";

/** Room between two files under the service's own limit on how often it is asked. */
const APART = 2100;

/** A price a person reads: rounded up, since it is the most it can be. */
const atMost = (microdollars: number) => `$${(Math.ceil(microdollars / 10_000) / 100).toFixed(2)}`;

/**
 * Tags suggested for the files of a page, one file at a time, and nothing kept until a person
 * keeps it. What it costs and what is sent is said before the first file goes.
 */
export function useSuggestions(all: readonly TeamFile[]) {
  const { say } = useFlow();
  const file = useFiling(all);
  const [quote, setQuote] = useState<StudioQuote | null>(null);
  const [asking, setAsking] = useState(false);
  /** The file being read; "" while the price is asked. */
  const [reading, setReading] = useState<string | null>(null);
  const [at, setAt] = useState({ now: 0, total: 0 });
  const [found, setFound] = useState<Record<string, StudioSuggestion[]>>({});
  const [keepingNow, setKeepingNow] = useState(false);
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);

  const left = all.filter((a) => readable(a) && !found[a.id]);
  const of = (a: TeamFile) => newTo(a, found[a.id] ?? []);
  const count = all.reduce((n, a) => n + of(a).length, 0);
  useUnsaved(count > 0 || !!reading);

  const cost = quote ? left.reduce((n, a) => n + (visual(a) ? quote.visual : quote.text), 0) : 0;

  const price = async () => {
    control.current = new AbortController();
    setReading("");
    try {
      const next = await getQuote(control.current.signal);
      const most = left.reduce((n, a) => n + (visual(a) ? next.visual : next.text), 0);
      if (most > next.remaining || left.length > next.available)
        say("That is more than today's AI allowance. Choose fewer files, or try tomorrow.");
      else {
        setQuote(next);
        setAsking(true);
      }
    } catch (error) {
      say(error instanceof Error ? error.message : "AI tagging is unavailable.", "danger");
    }
    setReading(null);
  };

  const begin = async () => {
    if (!quote) return;
    setAsking(false);
    control.current = new AbortController();
    const { signal } = control.current;
    let failed = 0;
    let inRow = 0;
    let made = 0;
    let why = "";
    for (const [i, a] of left.entries()) {
      const began = Date.now();
      setReading(a.id);
      setAt({ now: i + 1, total: left.length });
      try {
        const tagsFound = await suggest(a, quote, signal);
        made += newTo(a, tagsFound).length;
        setFound((f) => ({ ...f, [a.id]: tagsFound }));
        inRow = 0;
      } catch (error) {
        if (signal.aborted) break;
        why = error instanceof Error ? error.message : "";
        failed += 1;
        inRow += 1;
        // One file may be unreadable; two in a row is the service, which would refuse the rest too.
        if (inRow === 2) break;
      }
      if (i + 1 < left.length)
        await new Promise((go) => setTimeout(go, Math.max(0, APART - (Date.now() - began))));
      if (signal.aborted) break;
    }
    setReading(null);
    if (failed) say(failed === 1 ? why : `${failed} files could not be read. ${why}`, "danger");
    else if (!made && !signal.aborted) say("Nothing to suggest.");
  };

  const keep = async () => {
    const changes: FileChange[] = all.flatMap((a) => {
      const kept = of(a);
      return kept.length ? [keeping(a, kept)] : [];
    });
    setKeepingNow(true);
    const why = await file(changes, count === 1 ? "1 tag kept" : `${count} tags kept`);
    setKeepingNow(false);
    if (why) say(why, "danger");
    else setFound({});
  };

  return {
    left,
    of,
    count,
    cost,
    reading,
    at,
    asking,
    keepingNow,
    price,
    begin,
    keep,
    stop: () => control.current?.abort(),
    cancel: () => setAsking(false),
    letGo: () => setFound({}),
    drop: (id: string, s: StudioSuggestion) =>
      setFound((f) => ({ ...f, [id]: (f[id] ?? []).filter((x) => x !== s) })),
  };
}
export type Suggestions = ReturnType<typeof useSuggestions>;

/** Asks for tags, stops, and keeps what came: one place, whichever is the act now. */
export function SuggestActs({ from }: { from: Suggestions }) {
  const n = from.left.length;
  const pictures = from.left.some(visual);
  const sends = pictures
    ? "A small picture, the name and the description"
    : "The name and the description";
  return (
    <>
      {from.reading !== null ? (
        <>
          <ThinkingStar announce={false} />
          {from.reading ? (
            <>
              <Text as="span" font="subhead" color="secondary" role="status">
                {from.at.now} of {from.at.total}
              </Text>
              <Button onClick={from.stop}>Stop</Button>
            </>
          ) : null}
        </>
      ) : from.count ? (
        <>
          <Button variant="primary" disabled={from.keepingNow} onClick={() => void from.keep()}>
            Keep {from.count} {from.count === 1 ? "tag" : "tags"}
          </Button>
          <Button disabled={from.keepingNow} onClick={from.letGo}>
            Let go
          </Button>
        </>
      ) : n ? (
        <Button onClick={() => void from.price()}>
          <SparkleGlyph aria-hidden />
          Suggest tags
        </Button>
      ) : null}
      <FieldDialog
        open={from.asking}
        onClose={from.cancel}
        title={n === 1 ? "Suggest tags" : `Suggest tags for ${n} files`}
        note={`${sends} of ${n === 1 ? "this file" : "each"} go to an AI provider, for at most ${atMost(from.cost)}. You choose which tags to keep.`}
        saveLabel="Suggest"
        onSave={() => void from.begin()}
      />
    </>
  );
}

/** A file's suggested tags, each let go by its mark, with what it rests on under the pointer. */
export function SuggestedTags({ file, from }: { file: TeamFile; from: Suggestions }) {
  if (from.reading === file.id) return <ThinkingStar label={`Reading ${file.title}`} />;
  const list = from.of(file);
  if (!list.length) return null;
  return (
    <HStack
      role="group"
      aria-label={`Suggested for ${file.title}`}
      spacing="xs"
      wrap
      className="enter"
    >
      {list.map((s) => (
        <Tooltip key={s.field + s.label} label={`${tags[s.field][0]}. ${s.reason}`}>
          <Chip onDismiss={() => from.drop(file.id, s)} dismissLabel={`Let go of ${s.label}`}>
            {s.label}
          </Chip>
        </Tooltip>
      ))}
    </HStack>
  );
}
