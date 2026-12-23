import { useEffect } from "react";
import { useFlow } from "../../_frame/flow";
import { failedOf, type Job, newsOf, unchangedOf } from "./music";

/** What this page has said already, so reading the page again does not say it twice. */
const told = new Set<string>();

/**
 * Says in a toast that the last thing asked of the studio was not made, and why; or, where `same` says
 * what to do then, that a take came back written as it was, which leaves no draft to say so.
 */
export function useFailure(jobs: ReadonlyArray<Job & { id: string }>, same?: string | null) {
  const { say } = useFlow();
  const failed = failedOf(jobs) as (Job & { id: string }) | null;
  useEffect(() => {
    if (!failed || told.has(failed.id)) return;
    told.add(failed.id);
    const why = newsOf(failed, Date.now());
    if (why) say(why, "danger");
  }, [failed, say]);
  const unchanged = same ? unchangedOf(jobs) : null;
  useEffect(() => {
    if (!unchanged || told.has(unchanged.id)) return;
    told.add(unchanged.id);
    const why = newsOf(unchanged, Date.now());
    if (why) say(`${why} ${same}`);
  }, [unchanged, same, say]);
}
