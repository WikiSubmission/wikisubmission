"use client";

import type { ScopeId } from "@ws/db/contract";
import { Button, ChevronGlyph, HStack, SparkleGlyph, Text, VStack } from "@ws/ui";
import { useEffect, useId, useState } from "react";
import { FOLLOW_UP_PROMPT } from "../content/assistant";
import { type AiAnswer, askAi } from "../lib/ai";
import { seedConversation } from "../lib/ai/chat-session";
import type { ReaderState } from "../lib/reader/href";
import { openChat } from "../lib/reader/overlay";
import { AiSources, AiText } from "./reader-sheets/ai-text";

/** An overview being written: the answer once it is in, and whether asking is over (useful or not). */
export interface Overview {
  answer: AiAnswer | null;
  settled: boolean;
}

/**
 * The overviews this tab has been given, by scope and query, the useful answer or null for a poor
 * one, so going back to a search or making it again shows its overview at once without asking.
 * A failure is not kept. The newest few are held; the browser's own cache keeps what the service
 * lets it for a page loaded again.
 */
const given = new Map<string, AiAnswer | null>();
const GIVEN_MAX = 50;
const givenKey = (query: string, scope: ScopeId) => `${scope}\n${query}`;

function keep(key: string, answer: AiAnswer | null) {
  given.delete(key);
  given.set(key, answer);
  if (given.size > GIVEN_MAX) given.delete(given.keys().next().value as string);
}

/**
 * Asks for the overview of a search as soon as it is mounted, in the background: a useful answer
 * is kept; a poor one, or none, settles with nothing to show. One this tab was given already
 * settles at once. Turned off (`enabled` false, as when the search found nothing), it stops
 * asking and settles with nothing, whatever had come.
 */
export function useOverview(query: string, scope: ScopeId, enabled = true): Overview {
  const [overview, setOverview] = useState<Overview>({ answer: null, settled: !enabled });
  useEffect(() => {
    if (!enabled) {
      setOverview((o) => (o.settled && !o.answer ? o : { answer: null, settled: true }));
      return;
    }
    const key = givenKey(query, scope);
    const known = given.get(key);
    if (known !== undefined) {
      setOverview({ answer: known, settled: true });
      return;
    }
    const asking = new AbortController();
    setOverview({ answer: null, settled: false });
    askAi("overview", { q: query, scope }, asking.signal)
      .then((a) => {
        const answer = a.useful ? a : null;
        keep(key, answer);
        setOverview({ answer, settled: true });
      })
      // An overview that did not come is simply not there; the results are the page.
      .catch(() => {
        if (!asking.signal.aborted) setOverview({ answer: null, settled: true });
      });
    return () => asking.abort();
  }, [query, scope, enabled]);
  return overview;
}

/**
 * The overview of a search's results, as a card: a few lines with Show more beneath them for the
 * rest, its sources, Ask a follow-up, which raises the chat over this page on the search and its
 * answer, in the same scope. One the service judges not useful, or one that never came, shows
 * nothing at all.
 */
export function OverviewCard({
  answer,
  query,
  scope,
  state,
  unfold,
}: {
  answer: AiAnswer;
  query: string;
  scope: ScopeId;
  state: ReaderState;
  /** Arrived after the results: it opens from nothing rather than appearing at its height. */
  unfold: boolean;
}) {
  const [shown, setShown] = useState(!unfold);
  const [full, setFull] = useState(false);
  const id = useId();
  // Drawn closed first, then opened, so it unfolds rather than appearing at its full height.
  useEffect(() => {
    if (shown) return;
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, [shown]);

  return (
    <div className="unfold" data-open={shown}>
      <div>
        <section aria-labelledby={id} className="pb-md">
          {/* The card surface, glass like the results beneath it, so it reads as one with them. */}
          <VStack className="card-surface rounded-card p-md">
            <HStack spacing="xs">
              <SparkleGlyph color="tertiary" />
              <Text as="h2" id={id} font="label-sm" color="secondary">
                AI overview
              </Text>
            </HStack>
            {/* The text, and the way to the rest of it right beneath, before what it drew on. */}
            <VStack spacing="xs" alignment="leading">
              <div className={full ? undefined : "clamp-lines"}>
                <AiText text={answer.text} state={state} sources={answer.sources} />
              </div>
              <Button aria-expanded={full} onClick={() => setFull((f) => !f)}>
                {full ? "Show less" : "Show more"}
                <ChevronGlyph direction="down" className={full ? "rotate-180" : undefined} />
              </Button>
            </VStack>
            {/* What it drew on, in sight with the answer rather than folded behind a control. */}
            <AiSources sources={answer.sources} state={state} />
            <Button
              variant="glass"
              className="self-start"
              // The chat rises over this page, opening on this search and its answer, ready for
              // the next question; the page beneath stays where it was.
              onClick={() => {
                seedConversation(query, answer, scope);
                openChat();
              }}
            >
              <SparkleGlyph color="accent" />
              {FOLLOW_UP_PROMPT}
            </Button>
          </VStack>
        </section>
      </div>
    </div>
  );
}

/** The overview's card while it is being written beside the results: its name over its lines. */
export function OverviewWriting() {
  return (
    <VStack className="card-surface rounded-card p-md">
      <HStack spacing="xs">
        <SparkleGlyph color="tertiary" />
        <Text as="span" font="label-sm" color="secondary">
          AI overview
        </Text>
      </HStack>
      <VStack spacing="xs">
        {["w-full", "w-11/12", "w-full", "w-2/3"].map((width, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: four fixed lines
          <span key={i} className={`skeleton block h-icon-sm rounded-control ${width}`} />
        ))}
      </VStack>
    </VStack>
  );
}
