import { atLeast } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import { VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { authClient, getViewer } from "../../../../../../../lib/auth/server";
import { addressed } from "../../../../../../../lib/dashboard/codes";
import { toolById } from "../../../../../../../lib/dashboard/tools";
import { requireTool } from "../../../../../_frame/access";
import { RemoveRecord } from "../../../../../_frame/remove-record";
import { SheetTitle } from "../../../../../_frame/sheet-frame";
import { Group } from "../../../../../_frame/tab-page";
import { removeTopic } from "../../../actions/topics";
import { FiledWorks } from "../../filed-works";
import { TopicFacts } from "../../shelf-facts";
import { TopicEntry } from "./topic-entry";

/** One topic: its name, its entry (what the Library teaches on it), the works filed under it, and Remove, which unfiles them all. */
export default async function TopicPage({ params }: { params: Promise<{ id: string }> }) {
  await requireTool("library-shelves");
  const id = await addressed("library_topics", (await params).id);
  const db = await authClient();
  const viewer = await getViewer();
  const [topic, entry, works] = await Promise.all([
    db.from("library_topics").select("*").eq("id", id).maybeSingle(),
    db.from("ai_topic_entries").select("*").eq("topic_id", id).maybeSingle(),
    db
      .from("library_catalog")
      .select("id,code,title,author,section_title")
      .contains("topic_ids", [id])
      .order("title")
      .limit(200),
  ]);
  if (topic.error) throw topic.error;
  if (entry.error) throw entry.error;
  if (works.error) throw works.error;
  if (!topic.data) notFound();
  return (
    <>
      <SheetTitle title={topic.data.title} caption="A topic" />
      <PageSheetFooter>
        <div className="me-auto">
          <RemoveRecord
            label="Remove topic"
            note={`${topic.data.title} will be gone, and the works under it unfiled. The works stay.`}
            remove={removeTopic.bind(null, id)}
            back={toolById("library-shelves").href}
          />
        </div>
      </PageSheetFooter>
      <VStack spacing="lg">
        <TopicFacts topic={topic.data} />
        <Group id="entry" title="Entry">
          <TopicEntry
            topic={id}
            entry={entry.data}
            admin={Boolean(viewer && atLeast(viewer.role, "admin"))}
          />
        </Group>
        <Group id="works" title="Works">
          <FiledWorks works={works.data ?? []} empty="Nothing is filed under it yet." />
        </Group>
      </VStack>
    </>
  );
}
