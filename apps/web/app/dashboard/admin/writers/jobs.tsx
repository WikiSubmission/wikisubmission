"use client";

import { Button, Fact, Facts, Table, TableRow, TextLink, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { tried } from "../../../../lib/dashboard/refusals";
import { dayOf } from "../../../../lib/format";
import { When } from "../../_frame/local-time";
import { cancelWriterJob } from "./actions";
import { JobPill } from "./day-list";
import { targetHref } from "./links";
import { REASON_LABELS, usd, type WriterJob } from "./writers";

/** A job opened beneath its row: the note whole, and what came of it in the writer's words. */
function JobDetail({ writer, job }: { writer: string; job: WriterJob }) {
  const live = job.status === "queued" || job.status === "running";
  return (
    <VStack spacing="sm" className="py-xs">
      <Facts label="Job">
        {job.note ? (
          <Fact name="Note" long>
            <span className="whitespace-pre-wrap">{job.note}</span>
          </Fact>
        ) : null}
        <Fact name="Result" long>
          <span className="whitespace-pre-wrap">
            {job.detail || (live ? "Not finished yet." : "Nothing said.")}
          </span>
        </Fact>
      </Facts>
      <TextLink href={targetHref(writer, job.target)} font="subhead">
        Open the day
      </TextLink>
    </VStack>
  );
}

/**
 * A writer's latest jobs, newest first: the day, its state, why it ran (Scheduled or Requested)
 * and who asked, the note, what it cost, and when it started and finished. A row opens beneath
 * itself to what was written, what was dropped or why it failed. A queued job has Cancel.
 */
export function Jobs({
  writer,
  jobs,
  names,
}: {
  writer: string;
  jobs: WriterJob[];
  names: Record<string, string>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [, start] = useTransition();
  const cancel = (id: string) => {
    setBusy(id);
    setWhy(null);
    start(async () => {
      const refused = await tried(cancelWriterJob(id));
      setBusy(null);
      if (refused) setWhy(refused);
      else router.refresh();
    });
  };
  return (
    <>
      <Table
        label="Jobs"
        expandable
        columns={[
          { key: "target", header: "Day", kind: "mono", size: "fit" },
          { key: "status", header: "Status", kind: "control", size: "fit" },
          { key: "reason", header: "Reason", size: "fit", wide: true },
          { key: "by", header: "Asked by", size: "fit", wide: true },
          { key: "note", header: "Note", size: "flex", wide: true },
          { key: "cost", header: "Cost", kind: "mono", size: "fit", alignment: "trailing" },
          { key: "started", header: "Started", kind: "mono", size: "fit", wide: true },
          { key: "finished", header: "Finished", kind: "mono", size: "fit", wide: true },
          { key: "cancel", header: "", kind: "control", size: "fit" },
        ]}
        empty="No jobs yet."
      >
        {jobs.map((j) => (
          <TableRow
            key={j.id}
            detail={<JobDetail writer={writer} job={j} />}
            cells={{
              target: dayOf(j.target),
              status: <JobPill status={j.status} />,
              reason: REASON_LABELS[j.reason],
              by: j.requestedBy ? (names[j.requestedBy] ?? "An account") : "",
              note: j.note,
              cost: j.startedAt ? usd(j.costUsd) : "",
              started: j.startedAt ? <When iso={j.startedAt} /> : "",
              finished: j.finishedAt ? <When iso={j.finishedAt} /> : "",
              cancel:
                j.status === "queued" ? (
                  <Button size="small" disabled={busy !== null} onClick={() => cancel(j.id)}>
                    {busy === j.id ? "Cancelling" : "Cancel"}
                  </Button>
                ) : null,
            }}
          />
        ))}
      </Table>
      {why ? <Failure why={why} /> : null}
    </>
  );
}
