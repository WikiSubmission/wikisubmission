"use client";

import { verseCount } from "@ws/quran";
import { site } from "@ws/site";
import { ButtonLink, HistoryGlyph, NavLink } from "@ws/ui";
import { useEffect, useState } from "react";
import { HISTORY } from "../../content/history";
import { finished } from "../../lib/history";
import { plainState, verseHref } from "../../lib/reader/href";
import { latestReadings } from "../history/facts";
import { useHistory } from "../history/history";
import { visitRow } from "../history/visit-row";
import { lastVerseRead } from "./verse-in-view";

const unnamed = () => undefined;
const names = { sura: unnamed, appendix: unnamed, verse: unnamed, work: unnamed };

/** Use History's destination, including the last paragraph of an unfinished document. */
export function ContinueReading() {
  const history = useHistory();
  const refresh = history?.refresh;
  const [kept, setKept] = useState<ReturnType<typeof lastVerseRead>>(null);
  useEffect(() => {
    refresh?.();
    setKept(lastVerseRead());
  }, [refresh]);
  if (!history?.visits || history.paused) return null;
  const [visit] = latestReadings(history.visits, 1);
  if (visit) {
    const count = visit.kind === "chapter" ? verseCount(Number(visit.ref)) : undefined;
    if (visit.kind !== "verse" && finished(visit, count)) return null;
    const row = visitRow(visit, plainState, names);
    const at = Number(visit.reached);
    const label = count
      ? at > 0 && at <= count
        ? `${visit.ref}:${at}`
        : `Sura ${visit.ref}`
      : row.title;
    return (
      <NavLink className="self-start" href={row.href}>
        Continue reading · {label}
      </NavLink>
    );
  }
  if (!kept || kept.verse < 1 || kept.verse > verseCount(kept.chapter)) return null;
  return (
    <NavLink className="self-start" href={verseHref(plainState, kept.chapter, kept.verse)}>
      Continue reading · {kept.chapter}:{kept.verse}
    </NavLink>
  );
}

export function ReadingHistory() {
  const history = useHistory();
  if (!history || history.paused || !latestReadings(history.visits ?? [], 1).length) return null;
  return (
    <ButtonLink href={site.history} size="small">
      <HistoryGlyph aria-hidden />
      {HISTORY}
    </ButtonLink>
  );
}
