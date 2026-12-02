"use client";

import { useEffect, useState } from "react";
import { CHAT_EXAMPLES } from "../../content/assistant";

/** Asked once a visit, by the first chat sheet raised outside the reader. */
let asked: Promise<string[]> | null = null;

const ask = () =>
  fetch("/api/chat-openings")
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { openings?: unknown } | null) =>
      Array.isArray(d?.openings) && d.openings.length ? (d.openings as string[]) : CHAT_EXAMPLES,
    )
    .catch(() => [...CHAT_EXAMPLES]);

/**
 * The questions the chat offers where nothing has been said: those its page handed it (the
 * reader's layout reads them), else the daily run's, read once a visit from the site; null while
 * they are on their way, so the standing set never flashes in before them.
 */
export function useChatOpenings(given: string[] | undefined): readonly string[] | null {
  const [read, setRead] = useState<readonly string[] | null>(null);
  const has = Boolean(given?.length);
  useEffect(() => {
    if (has) return;
    asked ??= ask();
    let live = true;
    asked.then((o) => live && setRead(o));
    return () => {
      live = false;
    };
  }, [has]);
  return has && given ? given : read;
}
