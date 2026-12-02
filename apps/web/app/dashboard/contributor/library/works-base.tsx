"use client";

import { Text, TextButton } from "@ws/ui";
import { useEffect, useState } from "react";
import { TRY_AGAIN } from "../../../../content/errors";
import { browserAuth } from "../../../../lib/auth/client";
import { type WorksFilters, type WorksPage, worksPage } from "./filters";
import { WorksList } from "./works-list";

/** The list beneath a work's sheet, read once in the browser, as the viewer, as it was left. */
export function WorksBase({ filters }: { filters: WorksFilters }) {
  const key = JSON.stringify(filters);
  const [page, setPage] = useState<{ key: string; page: WorksPage } | null>(null);
  const [failed, setFailed] = useState(false);
  // Bumped by Try again, so the same list is asked for once more.
  const [attempt, setAttempt] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt is a trigger of its own
  useEffect(() => {
    let live = true;
    setFailed(false);
    worksPage(browserAuth(), JSON.parse(key))
      .then((p) => live && setPage({ key, page: p }))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [key, attempt]);
  return page?.key === key ? (
    <WorksList filters={filters} page={page.page} />
  ) : failed ? (
    <Text font="subhead" color="secondary">
      The list could not be read.{" "}
      <TextButton font="subhead" onClick={() => setAttempt((a) => a + 1)}>
        {TRY_AGAIN}
      </TextButton>
    </Text>
  ) : null;
}
