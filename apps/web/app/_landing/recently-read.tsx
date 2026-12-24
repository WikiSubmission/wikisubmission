"use client";

import { site } from "@ws/site";
import { ButtonLink, HistoryGlyph } from "@ws/ui";
import { useEffect } from "react";
import { latestReadings } from "../../components/history/facts";
import { useHistory } from "../../components/history/history";
import { HISTORY } from "../../content/history";

/** The home shelf links to History only when the reader has a Quran visit to return to. */
export function RecentlyRead() {
  const history = useHistory();
  const refresh = history?.refresh;
  // The account's history read again, at most as often as History allows, so a reading in the app
  // or another tab is here.
  useEffect(() => {
    refresh?.();
  }, [refresh]);
  const any =
    history && !history.paused ? latestReadings(history.visits ?? [], 1).length > 0 : false;
  if (!any) return null;
  return (
    <ButtonLink href={site.history} variant="glass" className="shrink-0">
      <HistoryGlyph aria-hidden />
      {HISTORY}
    </ButtonLink>
  );
}
