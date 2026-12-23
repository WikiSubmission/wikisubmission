import { useEffect } from "react";
import { useFlow } from "../../_frame/flow";
import { failedOf, type Job, newsOf } from "./music";

/** What this page has said already, so reading the page again does not say it twice. */
const told = new Set<string>();

/** Says in a toast that the last thing asked of the studio was not made, and why. */
export function useFailure(jobs: ReadonlyArray<Job & { id: string }>) {
  const { say } = useFlow();
  const failed = failedOf(jobs) as (Job & { id: string }) | null;
  useEffect(() => {
    if (!failed || told.has(failed.id)) return;
    told.add(failed.id);
    const why = newsOf(failed, Date.now());
    if (why) say(why, "danger");
  }, [failed, say]);
}
