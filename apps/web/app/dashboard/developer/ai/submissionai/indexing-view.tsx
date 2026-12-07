import "server-only";

import { EmptyState, Fact, Facts, Table, TableRow, VStack } from "@ws/ui";
import { stopped } from "../../../../../lib/dashboard/index-runs";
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
 * How the library is kept: the hourly runs as facts and a bar each, with a link to the last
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
  return (
    <VStack spacing="lg">
      <Group id="runs" title="Runs">
        {runs.length ? (
          <VStack spacing="sm">
            <Facts label="Runs">
              <Fact name="Schedule">Hourly, at half past</Fact>
              {latestStop ? (
                <Fact name="Stopped" href={runHref(latestStop.id)}>
                  {count(stoppedRuns.length)} of the last {count(runs.length)}, latest{" "}
                  {agoWords(latestStop.finished_at)}
                </Fact>
              ) : (
                <Fact name="Stopped">None of the last {count(runs.length)}</Fact>
              )}
            </Facts>
            <ActivityBars runs={[...runs].reverse()} />
          </VStack>
        ) : (
          <EmptyState>No runs yet.</EmptyState>
        )}
      </Group>
      <Group id="readers" title="Readers">
        <SourceList sources={sources} editable={editable} />
      </Group>
      {failures.length ? (
        <Group id="attention" title="Not indexed">
          <Table
            label="Not indexed"
            columns={[
              { key: "title", header: "Document", name: true },
              { key: "source", header: "Reader", size: "fit", wide: true },
              { key: "why", header: "Why", size: "flex", wrap: true },
              { key: "at", header: "Failed", kind: "mono", wide: true },
            ]}
            {...(failed > failures.length
              ? { footer: `${count(failures.length)} of ${count(failed)}` }
              : {})}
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
