import "server-only";

import { EmptyState, Table, TableRow, Text, TextLink, VStack } from "@ws/ui";
import { running, stopped } from "../../../../../lib/dashboard/index-runs";
import { count } from "../../../../../lib/format";
import { When } from "../../../_frame/local-time";
import { Group } from "../../../_frame/tab-page";
import { agoWords } from "../../../_frame/when";
import { ActivityBars } from "../charts";
import { documentHref, runHref } from "../links";
import { failedDocuments, indexRuns, librarySources } from "../reads";
import { SourceList } from "./source-list";

/** Runs the activity shows, the hourly indexer's last day and a little more. */
const RUNS_SHOWN = 30;
/** Failed documents listed; a source's sheet has the rest. */
const FAILURES_LISTED = 8;

/**
 * How the library is kept: the hourly runs as one line and a bar each, with a link to the last
 * that stopped; the readers, the connectors the indexer reads, each with its switch; and, only
 * when there is something, the documents it could not read, each opening in its reader's sheet.
 */
export async function IndexingView({ editable }: { editable: boolean }) {
  const [sources, runs, failures] = await Promise.all([
    librarySources(),
    indexRuns(RUNS_SHOWN),
    failedDocuments(FAILURES_LISTED),
  ]);
  const failed = sources.reduce((sum, s) => sum + (s.documents_failed ?? 0), 0);
  const stoppedRuns = runs.filter((r) => stopped(r));
  const latestStop = stoppedRuns[0];
  const going = runs.find((r) => running(r));
  return (
    <VStack spacing="xl">
      <Group id="runs" title="Runs">
        {runs.length ? (
          <VStack spacing="sm">
            <Text>
              Hourly, at half past.{going ? " One is going now." : ""} Of the last{" "}
              {count(runs.length)} runs,{" "}
              {stoppedRuns.length ? (
                <>
                  {count(stoppedRuns.length)} stopped, the last{" "}
                  <TextLink href={runHref(latestStop?.id ?? "")}>
                    {agoWords(latestStop?.finished_at)}
                  </TextLink>
                  .
                </>
              ) : (
                "none stopped."
              )}
            </Text>
            <ActivityBars runs={[...runs].reverse()} />
          </VStack>
        ) : (
          <EmptyState>No runs yet. The indexer runs hourly, at half past.</EmptyState>
        )}
      </Group>
      <Group
        id="readers"
        title="Readers"
        note="Each reads one kind of source into the library. A reader turned off reads nothing new; what it has read stays, and answers as its shelf says."
      >
        <SourceList sources={sources} editable={editable} />
      </Group>
      {failures.length ? (
        <Group id="attention" title="Could not be read">
          <Table
            label="Documents that could not be indexed"
            columns={[
              { key: "title", header: "Document", name: true },
              { key: "source", header: "Reader", size: "fit", wide: true },
              { key: "why", header: "Why", size: "flex", wrap: true },
              { key: "at", header: "Failed", kind: "mono", wide: true },
            ]}
            footer={
              failed > failures.length
                ? `${count(failures.length)} of ${count(failed)} that could not be indexed. Each reader's sheet lists its own.`
                : "A row opens the document, where it is turned off or read."
            }
          >
            {failures.map((d) => (
              <TableRow
                key={d.id}
                href={documentHref(d.source_id, d.id)}
                cells={{
                  title: d.title,
                  source: d.source?.title ?? d.source_id,
                  why: d.last_error ?? "",
                  at: <When iso={d.last_error_at} empty="" />,
                }}
              />
            ))}
          </Table>
        </Group>
      ) : null}
    </VStack>
  );
}
