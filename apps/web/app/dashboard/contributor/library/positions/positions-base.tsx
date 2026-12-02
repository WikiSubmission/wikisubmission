"use client";

import { EmptyState, TextButton } from "@ws/ui";
import { useEffect, useState } from "react";
import { TRY_AGAIN } from "../../../../../content/errors";
import { browserAuth } from "../../../../../lib/auth/client";
import { type PositionsFilters, type PositionsPage, positionsPage } from "./filters";
import { PositionsList } from "./positions-list";

/**
 * The board beneath a position's sheet, read once in the browser as the viewer, as it was left:
 * the state, the topic and the words they had chosen, so lowering the sheet returns to the list
 * they opened it from, as the Works list does.
 */
export function PositionsBase({ filters }: { filters: PositionsFilters }) {
  const key = JSON.stringify(filters);
  const [page, setPage] = useState<{ key: string; page: PositionsPage } | null>(null);
  const [failed, setFailed] = useState(false);
  // Bumped by Try again, so the same board is asked for once more.
  const [attempt, setAttempt] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt is a trigger of its own
  useEffect(() => {
    let live = true;
    setFailed(false);
    positionsPage(browserAuth(), JSON.parse(key))
      .then((p) => live && setPage({ key, page: p }))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [key, attempt]);
  return page?.key === key ? (
    <PositionsList filters={filters} page={page.page} />
  ) : failed ? (
    <EmptyState>
      The list could not be read.{" "}
      <TextButton font="subhead" onClick={() => setAttempt((a) => a + 1)}>
        {TRY_AGAIN}
      </TextButton>
    </EmptyState>
  ) : null;
}
