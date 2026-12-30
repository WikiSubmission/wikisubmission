import { atLeast } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import { ButtonLink, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../../lib/auth/server";
import { addressed } from "../../../../../../lib/dashboard/codes";
import { toolById } from "../../../../../../lib/dashboard/tools";
import { requireTool } from "../../../../_frame/access";
import { RemoveRecord } from "../../../../_frame/remove-record";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { Group } from "../../../../_frame/tab-page";
import { removePosition } from "../../actions/positions";
import { AddLabel, WorkLabels } from "../../label-controls";
import { workHref } from "../../links";
import { isState, STATE_LABELS } from "../filters";
import { AddEvidence, EvidenceList, PositionFacts } from "../position-controls";

/**
 * One position, in the sheet over the board: its statement and whose words establish it, the
 * state an admin sets, the work it is drawn from, the topics it belongs to, and its evidence, each
 * quote beside where it sits in the work and whether the text still holds it. The work's sheet is
 * at the trailing end of the foot; Remove, a developer's, at the leading end.
 */
export default async function PositionPage({ params }: { params: Promise<{ id: string }> }) {
  const { viewer } = await requireTool("library-positions");
  const id = await addressed("ai_positions", (await params).id);
  const db = await authClient();
  const [position, evidence, filed] = await Promise.all([
    db
      .from("ai_positions")
      .select("*,library_works(id,code,title,slug,format,domain_ref)")
      .eq("id", id)
      .maybeSingle(),
    db.from("ai_position_evidence").select("*").eq("position_id", id).order("part").order("id"),
    db
      .from("ai_position_topics")
      .select("topic_id,library_topics(id,code,title)")
      .eq("position_id", id),
  ]);
  if (position.error) throw position.error;
  if (evidence.error) throw evidence.error;
  if (filed.error) throw filed.error;
  if (!position.data) notFound();
  const { library_works: work, ...record } = position.data;
  const topics = (filed.data ?? [])
    .flatMap((f) =>
      f.library_topics
        ? [
            {
              id: f.library_topics.id,
              code: f.library_topics.code,
              name: f.library_topics.title,
            },
          ]
        : [],
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const state = isState(record.state) ? STATE_LABELS[record.state] : record.state;
  return (
    <>
      <SheetTitle title={record.statement} caption={`${work?.title ?? "A work"} · ${state}`} />
      <PageSheetFooter>
        {atLeast(viewer.role, "developer") ? (
          <div className="me-auto">
            <RemoveRecord
              label="Remove position"
              note="The statement and its quotes will be gone. The work stays."
              remove={removePosition.bind(null, record.id)}
              back={toolById("library-positions").href}
            />
          </div>
        ) : null}
        {work ? <ButtonLink href={workHref(work)}>Open the work</ButtonLink> : null}
      </PageSheetFooter>
      <VStack spacing="lg">
        <PositionFacts
          position={record}
          workTitle={work?.title ?? ""}
          admin={atLeast(viewer.role, "admin")}
        />
        <Group
          id="topics"
          title="Topics"
          add={
            topics.length ? (
              <AddLabel
                kind="position-topic"
                work={record.id}
                taken={topics.map((t) => t.id)}
                glyph
              />
            ) : undefined
          }
        >
          <WorkLabels kind="position-topic" work={record.id} labels={topics} />
        </Group>
        <Group
          id="evidence"
          title="Evidence"
          add={evidence.data?.length ? <AddEvidence position={record.id} glyph /> : undefined}
        >
          <EvidenceList
            position={record.id}
            work={work ? { code: work.code, document: !!work.domain_ref } : null}
            evidence={evidence.data ?? []}
          />
        </Group>
      </VStack>
    </>
  );
}
