import { isUuid } from "@ws/db";
import { Fact, Facts, Pill, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { running, stopped } from "../../../../../../../lib/dashboard/index-runs";
import { count } from "../../../../../../../lib/format";
import { pageMeta } from "../../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../../_frame/access";
import { When } from "../../../../../_frame/local-time";
import { SheetTitle } from "../../../../../_frame/sheet-frame";
import { Group } from "../../../../../_frame/tab-page";
import { lasted } from "../../../../../_frame/when";
import { runHref } from "../../../links";
import { indexRun } from "../../../reads";

type Params = { params: Promise<{ id: string }> };

const documents = (total: number) => `${count(total)} ${total === 1 ? "document" : "documents"}`;

export async function generateMetadata({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  return pageMeta({
    kind: "page",
    title: "Index run",
    description:
      "One run of the AI library indexer: whether it finished clean, how long it took, what it changed, and why it stopped.",
    path: runHref(id),
    index: false,
  });
}

/**
 * One index run, in the sheet over Internal: how it ended in one line, when and for how long,
 * what it read and changed, then, for a run that did not go clean, its error and the reasons it
 * gave. A run whose only failures were documents finished: it reads as indexed and says how many
 * failed.
 */
export default async function IndexRun({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  if (!isUuid(id)) notFound();
  await requireTool("submissionai", runHref(id));
  const run = await indexRun(id);
  if (!run) notFound();
  const reasons = Array.isArray(run.detail)
    ? run.detail.filter((v): v is string => typeof v === "string")
    : [];
  const stop = stopped(run);
  const going = running(run);
  const said = going
    ? "The run is still going."
    : stop
      ? "The run stopped with an error."
      : [
          run.documents_changed
            ? `${documents(run.documents_changed)} changed, ${count(run.passages_embedded)} passages embedded.`
            : "Nothing changed.",
          run.documents_failed ? `${documents(run.documents_failed)} failed.` : "",
        ]
          .filter(Boolean)
          .join(" ");
  return (
    <>
      <SheetTitle title="Index run" />
      <VStack spacing="lg">
        <Text>{said}</Text>
        <Facts label="Index run">
          <Fact name="Result">
            {going ? (
              <Pill size="small" tone="live">
                Running
              </Pill>
            ) : stop ? (
              <Pill size="small" tone="danger">
                Failed
              </Pill>
            ) : (
              <Pill size="small">Indexed</Pill>
            )}
          </Fact>
          <Fact name="Started">
            <When iso={run.started_at} />
          </Fact>
          <Fact name="Finished">
            {run.finished_at ? <When iso={run.finished_at} /> : "Not yet"}
          </Fact>
          <Fact name="Took">
            {run.finished_at
              ? (lasted(run.started_at, run.finished_at) ?? "An unknown time")
              : "Still going"}
          </Fact>
          <Fact name="Sources">{run.sources.join(", ") || "none"}</Fact>
          <Fact name="Documents read">{count(run.documents_seen)}</Fact>
          <Fact name="Changed">{count(run.documents_changed)}</Fact>
          <Fact name="Removed">{count(run.documents_removed)}</Fact>
          {run.documents_failed ? <Fact name="Failed">{count(run.documents_failed)}</Fact> : null}
          <Fact name="Passages embedded">{count(run.passages_embedded)}</Fact>
          <Fact name="Positions embedded">{count(run.positions_embedded)}</Fact>
        </Facts>
        {run.error ? (
          <Group id="error" title="Error">
            <Text className="break-words">{run.error}</Text>
          </Group>
        ) : null}
        {reasons.length ? (
          <Group id="reasons" title="What it said">
            <VStack as="ul" spacing="xs" className="list-inside list-disc">
              {reasons.map((reason) => (
                <li key={reason}>
                  <Text as="span" font="subhead" className="break-words">
                    {reason}
                  </Text>
                </li>
              ))}
            </VStack>
          </Group>
        ) : null}
      </VStack>
    </>
  );
}
