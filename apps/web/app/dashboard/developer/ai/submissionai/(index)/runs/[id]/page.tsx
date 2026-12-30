import { Fact, Facts, Pill, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { addressed } from "../../../../../../../../lib/dashboard/codes";
import { running, stopped } from "../../../../../../../../lib/dashboard/index-runs";
import { count } from "../../../../../../../../lib/format";
import { pageMeta } from "../../../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../../../_frame/access";
import { When } from "../../../../../../_frame/local-time";
import { SheetTitle } from "../../../../../../_frame/sheet-frame";
import { Group } from "../../../../../../_frame/tab-page";
import { lasted } from "../../../../../../_frame/when";
import { runHref } from "../../../../links";
import { indexRun } from "../../../../reads";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  const code = (await params).id;
  return pageMeta({
    kind: "page",
    title: "Index run",
    description:
      "One run of the AI library indexer: whether it finished clean, how long it took, what it changed, and why it stopped.",
    path: runHref({ code }),
    index: false,
  });
}

/**
 * One index run, in the sheet over Internal: how it ended, when and for how long, what it read
 * and changed, then, for a run that did not go clean, its error and the reasons it gave. A run whose only failures were documents finished: it reads as indexed and says how many
 * failed.
 */
export default async function IndexRun({ params }: Params) {
  const asked = (await params).id;
  await requireTool("submissionai", runHref({ code: asked }));
  const id = await addressed("ai_runs", asked);
  const run = await indexRun(id);
  if (!run) notFound();
  const reasons = Array.isArray(run.detail)
    ? run.detail.filter((v): v is string => typeof v === "string")
    : [];
  const stop = stopped(run);
  const going = running(run);
  return (
    <>
      <SheetTitle title="Index run" />
      <VStack spacing="lg">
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
          <Fact name="Sources">{run.sources.join(", ") || "None"}</Fact>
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
            <VStack spacing="xs">
              {reasons.map((reason) => (
                <Text key={reason} className="break-words">
                  {reason}
                </Text>
              ))}
            </VStack>
          </Group>
        ) : null}
      </VStack>
    </>
  );
}
